# Five deployments of Kidney Edge Lab

**Two Azure Docker VMs served 845 requests/s. A single local native VM used the least CPU time and memory.** The two local Docker VMs served 486 requests/s. The Azure pair used 127 MiB more memory, including a client that ran outside the guests in the local tests.

| Deployment | CPU core-s | CPU use | RAM MiB | Read / write KiB | RX / TX MiB | Calls/s |
|---|---:|---:|---:|---:|---:|---:|
| Local 1 VM, native | 18.60 | 40.0% | 304.4 | 0 / 418 | 9.41 / 5.05 | 615 |
| Local 1 VM, Docker | 21.15 | 42.6% | 386.0 | 0 / 416 | 9.41 / 5.05 | 575 |
| Local 2 VMs, native | 28.92 | 22.2% | 564.3 | 72 / 1,038 | 15.05 / 10.70 | 454 |
| Local 2 VMs, Docker | 26.32 | 22.1% | 672.8 | 0 / 878 | 15.04 / 10.69 | 486 |
| Azure 2 VMs, Docker | 22.26 | 32.7% | 800.1 | 7,086 / 46 | 12.97 / 12.98 | 845 |

![Guest CPU time, memory, disk writes and network traffic](comparison.svg)

## What the counters mean

Each row averages two passes. Each pass used four rounds, four routes, two concurrency levels (1 and 8) and 400 timed calls per trial. The total is 128,000 timed calls across ten passes. Throughput divides 12,800 by the sum of timed trial durations per pass. Each guest measurement window also includes 1,024 warm-ups, process launch and service metric calls. Checks and a five-second idle baseline precede each pass. See [per-pass results](passes.csv), [individual VMs](machines.csv) and [averages](comparison.csv).

Linux samples taken every 250 ms cover busy CPU ticks, total memory minus available memory, root disk sectors and interface byte counters. CPU time sums busy seconds across cores. CPU use averages the active guests' percentages. RAM is time-weighted. Disk and network counters are differences across each measurement window. Inter-VM traffic is counted at both ends. Network totals include protocol overhead and are unsuitable for estimating internet egress charges.

The [local experiment](../local-vm-2026-12-18/README.md) used Debian 12 and Node.js 22.14.0. The new Azure experiment used two Standard_B2ats_v2 VMs in Switzerland North with Ubuntu 24.04, two vCPUs each, 30 GiB OS disks and Node.js 22.24.0. Both studies limited each service to one CPU and 192 MiB. The Azure client ran inside a separate container on the edge VM. The local client ran outside the guests. The Azure interface carried management traffic as well as application requests. These factors and hardware differences limit causal comparisons.

## What ran in Azure

| Guest | CPU use | Loaded RAM MiB | Disk read / write KiB | RX / TX MiB |
|---|---:|---:|---:|---:|
| Edge plus benchmark client | 55.1% | 436.1 | 6,414 / 36 | 5.10 / 7.88 |
| Cloud service | 10.2% | 364.0 | 672 / 10 | 7.87 / 5.10 |

The cloud accepted full records or six-field projections over HTTPS. Both passes checked all 160 held-out scores. Azure served 825 and 865 calls/s in the two passes. Disk reads varied from 12,508 to 1,664 KiB. Cache state and background activity can affect short runs. The 734.5 MiB idle baseline explains most of the 800.1 MiB loaded memory.

Azure Boot Diagnostics captured the guest consoles following live status commands. The screenshots show instantaneous memory and cumulative network counters since boot. Use the CSV files for benchmark-window values. The screenshots are lossless PNG conversions of the original bitmaps.

| Cloud before measurement | Edge after both passes |
|---|---|
| ![Cloud container and health response](../../submission/latex/figures/azure-cloud.png) | ![Edge service, checks and request counts](../../submission/latex/figures/azure-edge.png) |

## Cost and deletion

Azure Cost Management returned **USD 0.0831 pre-tax** at 22:03 UTC on 25 December 2026 for the dedicated group `kidney-metrics05`. The [recorded query and response](cost.json) show USD 0.0410 for storage, USD 0.0421 for networking, negligible bandwidth and zero compute charges posted at query time. Billing can lag. This is a preliminary snapshot, not a final invoice.

The [activity log extract](activity.csv) records creation, use and cleanup. A connection interruption prevented immediate cleanup after the measurements. The shutdown schedules deallocated both VMs at 13:45 UTC, about two hours after provisioning. Disks and IPs remained allocated until deletion around 22:01 UTC. The resource group was subsequently confirmed absent.

For comparison, [Azure public retail rates](https://learn.microsoft.com/en-us/rest/api/cost-management/retail-prices/azure-retail-prices) for Switzerland North suggest about USD 0.23 before discounts for the three main meters. Using [the captured rates](rates.csv), approximately 3.92 VM-hours at USD 0.0119/h, 20.5 IP-hours at USD 0.005/h and 20.5 disk-hours at USD 2.88 per 730 hours yield USD 0.047, 0.103 and 0.081 respectively. This rough estimate excludes transactions, transfers, temporary storage and rounding. Do not add it to the posted amount.

## Verify the results

Run from the repository root with Python 3.10 or later.

```sh
python deploy/azure/five.py
python tools/audit.py evidence/azure-vm-2026-12-25/pass1
python tools/audit.py evidence/azure-vm-2026-12-25/pass2
```

[Pass 1](pass1/) and [pass 2](pass2/) contain raw requests, summaries, service checks and guest samples. The [earlier Azure experiment](../azure-2026-12-25/report.md) is separate and excluded from these averages. See the [deployment guide](../../deploy/azure/README.md) to repeat the experiment.
