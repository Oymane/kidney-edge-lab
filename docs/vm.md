# VirtualBox experiment: native services vs containers

**Question.** What does the container layer cost when the edge and cloud already run in virtual machines?

Both configurations use the same two VirtualBox VMs, the same Node release (v22.24.0), the same code and the same limits. Only the run mode changes.

| | Config A: VM, no containers | Config B: VM + Docker |
|---|---|---|
| How the service runs | `node deploy/gateway.mjs` under systemd (`kidney-lab.service`) | The repository's Dockerfile image under Docker Compose (`vm/compose.yaml`) |
| Limits | `CPUQuota=100%`, `MemoryMax=192M`, `TasksMax=64` | `cpus: 1`, `mem_limit: 192m`, `pids_limit: 64` |
| Hardening | uid 1500, `ProtectSystem=strict`, `NoNewPrivileges`, no capabilities | uid 1500, `read_only`, `no-new-privileges`, `cap_drop: ALL` |
| Credentials | `/etc/kidney-lab` bound read-only at `/run/lab` | `/etc/kidney-lab` mounted read-only at `/run/lab` |
| Docker daemon | stopped | running |

```mermaid
flowchart LR
  H["Host · JSON client and benchmark"] -->|"TLS · 192.168.56.10:8443"| C
  H -->|"TLS · 192.168.56.11:8443"| E
  subgraph VE["VirtualBox VM: edge · 2 vCPU · 1.5 GB"]
    E["Edge service<br/>A: systemd · B: Docker"]
  end
  subgraph VC["VirtualBox VM: cloud · 2 vCPU · 1.5 GB"]
    C["Cloud service<br/>A: systemd · B: Docker"]
  end
  E -->|"6 flags or 6 values over TLS"| C
```

The host-only network replaces the loopback ports of the Docker Desktop lab. Each certificate also names its VM address. The VM lab keeps its own credentials in `.runtime-vm`, so it never touches `.runtime`.

## Prerequisites

- VirtualBox 7.1 or newer. It runs on Apple Silicon (arm64 guests) and on Windows/Linux (x64 guests).
- Vagrant 2.4 or newer. The `bento/ubuntu-24.04` box exists for both architectures.
- Node.js 22.14+, npm and OpenSSL 3 on the host, as for the main lab. An OpenSSH client (`ssh`) on PATH, which ships with Windows 10+.
- About 3 GB of free RAM and 6 GB of disk.
- On Windows, if Hyper-V, WSL 2 or Docker Desktop is active, VirtualBox falls back to a slower mode. Measure the VM configurations with Docker Desktop closed, and report the host settings.

## Run

```
npm ci
npm run vm -- init          # credentials in .runtime-vm (once)
vagrant up                  # creates and provisions both VMs (first run downloads the box)
npm run vm -- mode native   # or docker; prints startup times
npm run vm -- check         # the same deployed checks as lab:check, against the VMs
npm run vm -- run native 4  # 5 timed startups, footprint, checks, 4 benchmark rounds
npm run vm -- run docker 4
npm run vm -- compare results/vm-native-<time> results/vm-docker-<time>
npm run vm -- mode stop
vagrant halt                # or vagrant destroy -f to delete the VMs
```

Run the two sessions back to back on an otherwise idle host, and alternate the order if you repeat them.

## What is measured

- **Latency and throughput.** The paper's benchmark (`deploy/measure.mjs`) runs unchanged: four routes, loads of 1 and 8, 400 requests per trial, and 32 warm-up requests.
- **Process CPU and memory.** From the service's `/metrics`, as before. This covers the Node process only.
- **VM CPU and memory.** Each guest's `/proc/stat` and `/proc/meminfo` are read over SSH immediately before and after every trial. VM CPU covers everything in the guest, including `dockerd`, `containerd`, the shim and `docker-proxy` in config B. The CPU cost of one SSH sample is measured at the start and subtracted.
- **Startup.** The time from `systemctl start` or `docker compose up -d` to a healthy `/health`, with a cold page cache. The image is already built and, in config B, the daemon is already running.
- **Footprint.** VM memory in use, service RSS, Docker stack RSS, process count, and on-disk size of the Node install vs the image.

## Results

Measured results, environment and interpretation are in [evidence/vm/README.md](../evidence/vm/README.md).

## Troubleshooting

- **`curl: (6) Could not resolve host` during `vagrant up`.** DNS in the guest was briefly unavailable. The script retries downloads and stops `needrestart` from restarting the resolver. Run `vagrant provision <vm>` to resume.
- **`EHOSTUNREACH 192.168.56.x` on the first check.** The host-only network was not ready yet. Wait a few seconds and run `npm run vm -- check` again. If it persists, confirm `ping 192.168.56.10` works. On macOS, also check System Settings → Privacy & Security → Local Network for your terminal.
- **`buildx isn't installed` warning.** Ubuntu's `docker.io` package uses the classic builder. The image still builds.
- **The Docker image changed.** After you edit `Dockerfile`, `src/` or `deploy/gateway.mjs`, run `vagrant provision` to copy the files and rebuild.

## Limits

The host and both guests share one physical machine, so the "network" is a virtual host-only switch. Results depend on the host's hypervisor backend (Apple Hypervisor.framework on Apple Silicon, VT-x/AMD-V on x64) and are not comparable across machines. Report the host CPU, OS and VirtualBox version with every result.
