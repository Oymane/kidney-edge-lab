# VirtualBox: native services vs containers (measured 2026-12-18)

The same edge and cloud services ran in two VirtualBox VMs, first in Docker and then natively under systemd. Method and commands: [docs/vm.md](../../docs/vm.md). The full tables are in [comparison.md](comparison.md), the raw data in `native/` and `docker/`, and the console output in [session.txt](session.txt).

## Environment

| | |
|---|---|
| Host | Apple M3 MacBook Air, macOS 27.2.1, 16 GB. Docker Desktop was **open but idle** during both sessions |
| Hypervisor | VirtualBox 7.2.24, Vagrant 2.4.9, host-only network 192.168.56.0/24 |
| Guests | 2 VMs, each with 2 vCPU and 1.5 GB RAM. Ubuntu 24.04.3, kernel 6.8.0-86, arm64 |
| Service | Node v22.24.0 in both modes. 1 CPU, 192 MiB and 64 tasks per service in both modes |
| Docker in guest | Docker 29.1.3 (Ubuntu `docker.io`), image built from the repository Dockerfile |
| Protocol | 12 rounds × 2 loads × 4 routes × 400 requests per configuration. Docker session first (11:22 UTC), native second (11:27 UTC). 10 timed startups per VM per configuration |

The deployed checks passed 5/5 before each session, and all 76,800 measured requests returned the expected result. An earlier 4-round pilot of each configuration (11:18 to 11:21 UTC) was used to fix the CPU method below and is not reported.

## Results

| Measure | Native (VM only) | Docker (VM + container) | Difference |
|---|---:|---:|---|
| Startup to healthy, median of 10, cloud / edge | 186 / 179 ms | 549 / 495 ms | about 2.8–3× slower with Docker |
| VM memory in use at idle, cloud / edge | 245 / 246 MiB | 293 / 296 MiB | +48 / +50 MiB with Docker |
| VM memory in use after load, cloud / edge | 256 / 279 MiB | 321 / 322 MiB | +65 / +43 MiB |
| Service process RSS at idle | 54 MiB | 58–60 MiB | similar |
| Cloud VM CPU, direct routes, 1 request in flight | 27–32% | 74–89% | about 2.5× with Docker |
| Cloud VM CPU, edge routes, 1 request in flight | 12% | 24% | about 2× with Docker |
| Service process CPU, same routes | 32–35% / 15% | 41% / 16% | similar |
| Median latency (p50), any route and load | 0.16–1.71 ms | 0.16–1.85 ms | no consistent difference |
| Throughput, load 8 | 4,323–12,144 req/s | 3,785–14,190 req/s | no consistent direction |
| On-disk runtime | Node install 201 MiB | image 58 MiB + Docker engine binaries 228 MiB | |

## Interpretation

- **Latency and throughput.** The container layer added no consistent latency or throughput cost. Differences go both ways between routes and stay within run-to-run variation on this host.
- **Startup and memory.** The container layer cost startup time (about 0.3–0.35 s more per service) and about 50 MiB of guest memory, mostly the Docker daemon stack.
- **Where Docker's CPU cost goes.** With one request in flight, the cloud VM did about twice the CPU work in Docker mode while the Node process itself used about the same CPU. The extra work happens outside the service process, so a per-process metric such as `/metrics` or `docker stats` misses it. The likely sources are the container's bridge and NAT networking for the published port and Docker's helper processes. This attribution was not verified per process. At load 8 the gap narrows (cloud VM 75–103% native vs 118–147% Docker on direct routes).

## Limits

- One host, one session per configuration, with Docker Desktop open in the background. Order effects are possible (Docker ran first).
- A trial lasts about 0.1–0.3 s, and Linux counts guest CPU in 10 ms steps. CPU is therefore pooled over all 12 rounds (total CPU time over total trial time). Each VM CPU figure is still uncertain by roughly ±10 percentage points. The edge VM shows 0–13% on direct routes, where it does no work, which indicates that noise level. Only differences well above it are interpreted.
- Per-process CPU can exceed 100% despite the 1-CPU limit, because the kernel enforces the quota per 100 ms period and a trial covers only one to three periods.
- "Memory in use" is MemTotal − MemAvailable in the guest. The daemon RSS (about 155 MiB) counts shared pages and overstates its share.
- Results on x86 Windows hosts with VT-x/AMD-V (or with Hyper-V active) are not comparable with these and should be measured separately.
