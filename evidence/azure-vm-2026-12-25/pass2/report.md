# Kidney Edge Lab measurements

Azure switzerlandnorth, two Standard_B2ats_v2 VMs. Benchmark client shares the edge VM.

2026-12-25T11:51:38.340Z

4 rounds, 12800 timed requests, 32 warm-ups excluded per trial.
Each entry is the median across trials of 400 calls. Latency includes the client connection.
Bytes cover cloud request bodies only. CPU time and final resident memory are per Node process.

| Clients | Route | Cloud bytes | p50 ms | p95 ms | Calls/s | Cloud CPU ms | Edge CPU ms | Cloud MiB | Edge MiB |
|---:|:---|---:|---:|---:|---:|---:|---:|---:|---:|
| 1 | direct | 116729.00 | 0.82 | 1.68 | 1013.27 | 75.25 | — | 75.95 | — |
| 1 | edge | 25504.00 | 1.51 | 3.08 | 550.76 | 71.36 | 336.59 | 75.95 | 87.71 |
| 1 | aiDirect | 116850.00 | 0.85 | 1.94 | 958.30 | 85.50 | — | 76.03 | — |
| 1 | aiEdge | 26000.00 | 1.52 | 3.06 | 561.93 | 82.78 | 324.29 | 75.95 | 87.86 |
| 8 | direct | 116729.00 | 2.36 | 6.68 | 2535.56 | 76.67 | — | 76.39 | — |
| 8 | edge | 25504.00 | 6.32 | 13.90 | 1084.24 | 72.16 | 329.24 | 76.33 | 88.09 |
| 8 | aiDirect | 116850.00 | 2.36 | 5.78 | 2621.72 | 89.61 | — | 76.14 | — |
| 8 | aiEdge | 26000.00 | 6.53 | 16.29 | 925.89 | 84.34 | 394.68 | 76.39 | 88.29 |
