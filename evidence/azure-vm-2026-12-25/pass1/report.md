# Kidney Edge Lab measurements

Azure switzerlandnorth, two Standard_B2ats_v2 VMs. Benchmark client shares the edge VM.

2026-12-25T11:51:11.070Z

4 rounds, 12800 timed requests, 32 warm-ups excluded per trial.
Each entry is the median across trials of 400 calls. Latency includes the client connection.
Bytes cover cloud request bodies only. CPU time and final resident memory are per Node process.

| Clients | Route | Cloud bytes | p50 ms | p95 ms | Calls/s | Cloud CPU ms | Edge CPU ms | Cloud MiB | Edge MiB |
|---:|:---|---:|---:|---:|---:|---:|---:|---:|---:|
| 1 | direct | 116729.00 | 0.80 | 1.91 | 969.70 | 76.79 | — | 74.32 | — |
| 1 | edge | 25504.00 | 1.52 | 3.50 | 516.34 | 77.17 | 481.40 | 74.26 | 86.59 |
| 1 | aiDirect | 116850.00 | 0.84 | 1.84 | 966.55 | 91.87 | — | 74.26 | — |
| 1 | aiEdge | 26000.00 | 1.58 | 3.64 | 518.72 | 85.17 | 448.37 | 74.38 | 86.66 |
| 8 | direct | 116729.00 | 2.28 | 5.65 | 2715.90 | 80.11 | — | 74.81 | — |
| 8 | edge | 25504.00 | 7.29 | 17.24 | 923.62 | 97.16 | 437.90 | 74.66 | 87.21 |
| 8 | aiDirect | 116850.00 | 2.31 | 7.32 | 2725.77 | 91.87 | — | 74.35 | — |
| 8 | aiEdge | 26000.00 | 7.47 | 19.68 | 834.96 | 97.06 | 460.77 | 74.56 | 86.80 |
