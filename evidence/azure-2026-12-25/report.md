# Azure results for Kidney Edge Lab

Filtering reduced the JSON request bodies received by the cloud by **78.2% for missing measurements** and **77.7% for classification**. With one request in flight, median latency increased from 0.67 to 1.40 ms for missing measurements and from 0.68 to 1.42 ms for classification. With eight in flight, the respective increases were 2.62 to 7.42 ms and 2.32 to 7.24 ms.

![Cloud payload and latency by route](comparison.svg)

## Method

The run began at 11:22 UTC on 25 December 2026 in Switzerland North. Two Standard_B2ats_v2 VMs ran Ubuntu 24.04. Each Docker service had a one-CPU limit and 192 MiB memory limit. Both services and the benchmark client used Node.js 22.24.0.

The client shared the edge VM. Direct requests crossed the private network to the cloud. Filtered requests first reached the local edge service over loopback, then crossed the private network to the cloud. Both paths used HTTPS. Timings exclude mobile form entry, Android upload and public internet latency.

The completeness task used all 400 public UCI records. Each classification trial cycled five times through 80 held-out examples. Before timing, the direct and filtered services reproduced all 160 reference scores within 0.00001. Each timed response passed the field-count and task-result checks.

## Results

4 rounds, 12800 timed requests, 32 warm-ups excluded per trial.
Each entry is the median across four trials of 400 calls. Clients indicates concurrent requests. The p50 and p95 columns summarize the corresponding percentile within each trial.
Bytes cover cloud request bodies only. CPU time and final resident memory are per Node process.

| Clients | Route | Cloud bytes | p50 ms | p95 ms | Calls/s | Cloud CPU ms | Edge CPU ms | Cloud MiB | Edge MiB |
|---:|:---|---:|---:|---:|---:|---:|---:|---:|---:|
| 1 | direct | 116729.00 | 0.67 | 1.66 | 1123.29 | 74.63 | — | 73.99 | — |
| 1 | edge | 25504.00 | 1.40 | 3.53 | 566.66 | 74.17 | 469.36 | 73.87 | 86.62 |
| 1 | aiDirect | 116850.00 | 0.68 | 1.44 | 1212.29 | 82.65 | — | 74.20 | — |
| 1 | aiEdge | 26000.00 | 1.42 | 3.29 | 560.27 | 87.81 | 429.17 | 73.93 | 86.63 |
| 8 | direct | 116729.00 | 2.62 | 7.23 | 2433.29 | 76.07 | — | 74.35 | — |
| 8 | edge | 25504.00 | 7.42 | 19.71 | 884.01 | 96.39 | 431.44 | 74.32 | 87.11 |
| 8 | aiDirect | 116850.00 | 2.32 | 6.29 | 2603.04 | 91.58 | — | 74.07 | — |
| 8 | aiEdge | 26000.00 | 7.24 | 22.17 | 822.41 | 95.56 | 462.03 | 74.36 | 87.34 |

## Interpretation

The edge received the full example and forwarded six flags or six predictor values. For classification, the cloud received 26,000 bytes per filtered trial. Counting both hops gives 142,850 bytes of JSON, including 116,850 bytes sent over loopback. The cloud payload reduction therefore measures how much data reached the cloud. It excludes TLS and HTTP overhead.

The first round was slower in all eight configurations and remains in the results. For example, with eight concurrent classification requests, the filtered p50 fell from 9.97 ms in round one to 6.14 ms in round four. Four rounds on a single VM pair cannot establish long-term performance. Sharing the edge VM with the client may also affect latency and throughput.

The two routes use different classification models. This benchmark measures serving performance. The [held-out evaluation](../../ml/README.md) separately reports the change in classification errors.

## Cloud VM and local VM comparison

The cloud VM ran the `kidney-cloud` Docker container. For completeness it received either 24 record fields on `/record` or six availability flags on `/flags`. For classification it used the full model on `/predict` or the reduced model on `/six`. The [Azure activity log extract](activity.csv) records the VM operations. Download the [offline demonstration](Azure-demo.html) to view those events beside the trial results. Both VMs were deleted after measurement.

The [comparison CSV](two-vm-comparison.csv) matches the Azure routes to the [two local Docker VMs](../local-vm-2026-12-18/README.md). It lists p50, p95, throughput, JSON bytes and separate CPU and memory readings for each active service. Empty edge cells indicate that the direct route bypassed the edge service.

| Classification route | Concurrent calls | Local p50 (ms) | Azure p50 (ms) | Local calls/s | Azure calls/s |
|---|---:|---:|---:|---:|---:|
| Direct | 1 | 1.437 | 0.681 | 569 | 1,212 |
| Filtered | 1 | 3.765 | 1.421 | 232 | 560 |
| Direct | 8 | 2.292 | 2.316 | 2,635 | 2,603 |
| Filtered | 8 | 9.216 | 7.237 | 605 | 822 |

With one request in flight, Azure filtering cut classification payloads by 77.7% while cloud CPU time rose from 82.65 to 87.81 ms per 400 calls. The edge service used another 429.17 ms of CPU time. Cloud process memory ended near 74 MiB on both routes. These measurements show a reduction in data exposure without evidence of a corresponding reduction in cloud CPU or memory.

The local figures summarize eight trials per configuration across two passes. Azure has four trials per configuration. The local client ran outside both VMs, while Azure's client shared the edge VM. Hardware, OS and Node.js versions also differed. These figures compare the two recorded setups and cannot isolate the effect of hosting on Azure. Whole-VM disk I/O, CPU, RAM and network totals were recorded only in the local experiment.

Run `python deploy/azure/compare.py` from the repository root to regenerate the comparison from the three saved summaries.

## Reproduction

The [request log](requests.csv) contains individual timings and body sizes. The [trial summary](summary.json) includes runtime versions, elapsed time, process CPU and memory. From the repository root, run `python tools/audit.py evidence/azure-2026-12-25` to verify the saved measurements. The [Azure guide](../../deploy/azure/README.md) covers a fresh deployment.
