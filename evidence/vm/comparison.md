

## Startup and footprint (native vs docker)

| Measure | native | docker |
|---|---:|---:|
| cloud: startup to healthy, median ms (n=10) | 186 | 549 |
| cloud: VM memory used, idle MiB | 245 | 293 |
| cloud: service RSS, idle MiB | 54 | 58 |
| cloud: Docker daemon stack RSS, idle MiB | 0 | 155 |
| cloud: processes in VM, idle | 107 | 111 |
| cloud: VM memory used after load, MiB | 256 | 321 |
| cloud: image or runtime on disk, MiB | 201 (Node) | 58 (image) |
| edge: startup to healthy, median ms (n=10) | 179 | 495 |
| edge: VM memory used, idle MiB | 246 | 296 |
| edge: service RSS, idle MiB | 54 | 60 |
| edge: Docker daemon stack RSS, idle MiB | 0 | 154 |
| edge: processes in VM, idle | 104 | 115 |
| edge: VM memory used after load, MiB | 279 | 322 |
| edge: image or runtime on disk, MiB | 201 (Node) | 58 (image) |

## Load (12 and 12 rounds; latency and req/s are medians, CPU is pooled over rounds)

| Route | Load | Config | p50 ms | p95 ms | req/s | Cloud process CPU % | Cloud VM CPU % | Edge process CPU % | Edge VM CPU % |
|---|---:|---|---:|---:|---:|---:|---:|---:|---:|
| direct | 1 | native | 0.16 | 0.22 | 4923 | 31.8 | 27.4 | - | 12.8 |
| direct | 1 | docker | 0.16 | 0.22 | 5148 | 40.6 | 73.9 | - | 3.1 |
| direct | 8 | native | 0.49 | 1.21 | 12144 | 84.4 | 75.3 | - | 13.0 |
| direct | 8 | docker | 0.40 | 1.56 | 14190 | 89.5 | 118.2 | - | 7.7 |
| edge | 1 | native | 0.40 | 0.59 | 2162 | 14.5 | 12.5 | 58.8 | 65.6 |
| edge | 1 | docker | 0.45 | 0.69 | 1995 | 15.8 | 24.2 | 58.7 | 80.1 |
| edge | 8 | native | 1.67 | 3.45 | 4478 | 30.8 | 30.9 | 117.2 | 120.8 |
| edge | 8 | docker | 1.85 | 3.39 | 3785 | 28.5 | 37.4 | 113.1 | 123.4 |
| aiDirect | 1 | native | 0.17 | 0.22 | 4960 | 35.2 | 32.0 | - | 2.0 |
| aiDirect | 1 | docker | 0.17 | 0.24 | 5023 | 41.4 | 89.3 | - | 0.0 |
| aiDirect | 8 | native | 0.48 | 1.33 | 11378 | 102.0 | 103.3 | - | 12.3 |
| aiDirect | 8 | docker | 0.45 | 1.51 | 11566 | 100.0 | 146.6 | - | 8.9 |
| aiEdge | 1 | native | 0.42 | 0.60 | 2031 | 14.5 | 11.7 | 54.9 | 55.0 |
| aiEdge | 1 | docker | 0.46 | 0.76 | 1857 | 16.2 | 24.1 | 55.8 | 76.8 |
| aiEdge | 8 | native | 1.71 | 3.87 | 4323 | 31.1 | 30.5 | 112.8 | 119.6 |
| aiEdge | 8 | docker | 1.49 | 3.06 | 4696 | 38.3 | 57.4 | 114.0 | 131.6 |

Process CPU comes from the service /metrics (Node only). VM CPU is all busy time in the guest, from /proc/stat, minus the measured cost of the SSH sample. Both are total CPU time over total trial time (resolution 10 ms per trial). 100% is one full core.
