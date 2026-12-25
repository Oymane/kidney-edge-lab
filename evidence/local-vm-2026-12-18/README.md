# One VM or two for Kidney Edge Lab?

**One local VM running Node.js directly used the least CPU and RAM and delivered the highest mean throughput.** It served 615 requests/s while using 304 MiB of guest memory. Splitting the services across two local VMs increased memory and network activity in both deployment modes.

These results cover 102,400 timed requests across eight runs on 18 December 2026. Each row is the mean of two passes in opposite orders. Resource counters include warm-ups and cover all active guests.

| Placement | Runtime | CPU time (core-s) | CPU use | RAM (MiB) | Disk read / write (KiB) | Network RX + TX (MiB) | Requests/s |
|---|---|---:|---:|---:|---:|---:|---:|
| One VM | Native | 18.60 | 40.0% | 304.4 | 0 / 418 | 14.45 | 615 |
| One VM | Docker | 21.15 | 42.6% | 386.0 | 0 / 416 | 14.45 | 575 |
| Two VMs | Native | 28.92 | 22.2% | 564.3 | 72 / 1,038 | 25.74 | 454 |
| Two VMs | Docker | 26.32 | 22.1% | 672.8 | 0 / 878 | 25.73 | 486 |

![CPU time, RAM, disk writes and network activity for all four deployments](comparison.svg)

## What changed

**Adding a VM.** The second VM raised total memory use by 260 MiB for native services and 287 MiB for Docker. Most of the difference was already visible at idle. Total CPU time rose even as CPU utilization fell, because the second VM doubled the number of available vCPUs. The services kept the same limits. Guest network totals grew by about 78% because the extra hop crossed two virtual network interfaces.

**Adding Docker.** On one VM, Docker used 82 MiB more RAM and 2.55 additional core-seconds on average. Its throughput varied from 532 to 618 requests/s, compared with 615 to 616 for native execution. On two VMs Docker used 109 MiB more RAM. The CPU ranking reversed between passes. Native used 24.59 versus Docker’s 25.68 core-seconds in the first pass and 33.25 versus 26.95 in the second. Neither runtime showed a consistent throughput lead on two VMs.

**Storage.** The guest filesystems occupied about 1.67 GiB on one VM and 3.33 GiB across two. Both runtime modes shared the same preinstalled files. The only measured reads occurred in one of the eight passes. The workload mostly exercised memory, CPU and networking, so it offers little evidence about disk-intensive applications.

**Deployment choice.** For this workload on this machine, use a single native VM when resource use is the priority. A single Docker VM keeps the packaging benefits with almost identical network activity. Choose separate VMs if the project needs a real network boundary between edge and cloud. This test did not evaluate resilience or failover.

## How to read the measurements

- **CPU** is the sum of busy core-seconds across active guests. The percentage is mean utilization of provisioned vCPUs, two on one VM or four on two VMs. A lower percentage can reflect more available cores. The guest counters include user, nice, system, IRQ and soft IRQ time. They exclude idle, I/O wait and steal time. The guests reported 100 clock ticks per second.
- **RAM** is the time-weighted mean of total memory minus available memory, summed across active guests. Idle memory includes the running services before load. Docker and containerd were stopped during native runs. [Per-guest counters](machines.csv) include CPU steal time and the idle values.
- **Disk** uses changes in Linux virtual disk counters for `vda`, with 512 bytes per sector. Root filesystem usage includes the OS, Docker installation, cached image and staged files in every case. It cannot isolate Docker installation size. The shared service image was 125,577,824 bytes uncompressed. The in-memory services do not save submissions. Background logging, caching and writeback can dominate these small measurements.
- **Network** sums received and transmitted bytes on each active guest’s `lab0` interface. The second NIC carries SSH and monitoring. A packet between two guests contributes at both endpoints. Traffic within one VM stays off that interface. These counters measure guest network activity, including protocol traffic and replies. They do not estimate billed internet egress.
- **Throughput** divides 12,800 timed requests by the sum of the 32 timed trial durations per pass. The guest counters cover the whole run, including 1,024 warm-ups, metrics calls and launcher overhead. Setup, image builds, service checks and the five-second idle window are separate.

## Experiment design

We used two Debian 12 guests with Linux 6.1.0-59-cloud-amd64 under QEMU 10.2.1 and KVM on one WSL2 host. Each had two vCPUs, 2 GiB RAM and a 10 GiB virtual disk. The load generator ran outside the guests. In the one-VM cases both services ran on VM 1. In the two-VM cases VM 1 ran the edge and VM 2 ran the cloud. Each service had a one-core quota and 192 MiB memory limit. Node.js 22.14.0 ran directly under systemd or inside Docker 20.10.24 with bridge networking. Both used the same service code, runtime binary, TLS settings, public inputs and model files.

Each pass used four rounds, four routes (direct and filtered completeness, direct and filtered classification) and concurrency levels 1 and 8. Each trial included 32 warm-ups and 400 measured requests. We rotated the route order and alternated the concurrency order. The service check verified both completeness routes and 160 model predictions before every run. The load generator validated each measured response and checked the request and failure counters.

The two test orders help expose variation from a shared host. Two repetitions per configuration do not establish statistical significance. These measurements apply to a local virtual network with no injected WAN latency. Public-cloud costs, external network latency, mobile upload time and cold-start performance remain unmeasured.

## Evidence and reproduction

- [Forward pass](forward/) ran one VM native, one VM Docker, two VMs Docker, then two VMs native. The [reverse pass](reverse/) inverted that sequence.
- Each run contains `checks.txt`, `requests.csv`, `summary.json` and `guests.json`. The raw guest timestamps use a monotonic clock local to that VM.
- [Comparison](comparison.csv), [individual passes](passes.csv), [per-VM metrics](machines.csv) and [per-route latency, throughput and service resources](routes.csv) are generated by [compare.py](../../deploy/vm/compare.py). Per-route values are medians of trial statistics across both passes.
- [Provisioning and reproduction instructions](../../deploy/vm/README.md) describe the local test network and isolated guests. To check the saved results from the repository root, run `python deploy/vm/compare.py evidence/local-vm-2026-12-18`.
