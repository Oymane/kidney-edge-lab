# Short Azure experiment

Run from the repository root with PowerShell 7.3+, Azure CLI, Windows OpenSSH, Node 22.14+ and tar. Check student credits, allowed regions, VM availability, shutdown schedule support and four available Basv2 vCPUs. Register Microsoft.Compute, Microsoft.Network, Microsoft.DevTestLab and Microsoft.Storage. Use a new group for each experiment.

The default is two Standard_B2ats_v2 Ubuntu VMs in Switzerland North. A subnet security group blocks public inbound traffic. Standard public IPs provide outbound connectivity. Azure Run Command delivers application code and public UCI examples. The VMs generate service credentials and transfer the client and edge credentials over private SSH with a pinned host key. Only results use temporary private Blob storage.

The benchmark client shares the edge VM and uses host networking. Direct requests cross the virtual network. Filtered requests first hit loopback and then cross the network to 10.42.0.4. This placement differs from the Docker Desktop pilot and excludes Android upload and internet latency. CPU and memory refer to service processes, not whole VMs.

```powershell
$az = 'az' # Or "$env:TEMP\kidney-az-portable\bin\az.cmd"
& $az login
& $az account list -o table
$sub = Read-Host 'Student subscription ID'
$group = 'kidney-experiment01'
node deploy/azure/stage.mjs
./deploy/azure/lab.ps1 -Subscription $sub -Group $group -Az $az
```

The script checks routes and scores before each of two four-round passes. It samples each guest at 250 ms intervals, first at idle for five seconds, then from benchmark launch to completion. The cloud sampler runs over a restricted SSH session on the private network. The edge client runs in a separate Docker container. Results download to `work/azure/results/<group>/results/pass1` and `pass2`. Keep work/azure private.

The default cleanup starts immediately after the reports are written. To inspect the live services, add `-ScreenshotMinutes 5` to the invocation. Creating the empty file `work/azure/<group>.done` ends the wait early. The script deletes only its tagged group in a finally block. Both VMs also have shutdown scheduled daily at the UTC time two hours after the script starts. Disks and IPs can still incur charges while stopped.

The [five-configuration comparison](../../evidence/azure-vm-2026-12-25/README.md) uses the two monitored passes. The earlier [single-pass experiment](../../evidence/azure-2026-12-25/report.md) recorded service metrics only.

If interrupted, verify cleanup. Inspect the dedicated group before deleting it. Deletion removes everything in it.

```powershell
& $az group exists --subscription $sub -n $group
& $az resource list --subscription $sub -g $group -o table
& $az group delete --subscription $sub -n $group
```
