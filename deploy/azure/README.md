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

The script checks routes and scores, measures four rounds, downloads results to work/azure/results under the group name and deletes the tagged group in a finally block. Keep work/azure private. Both VMs are scheduled to shut down daily at the UTC time two hours after the script starts. Disks and IPs can still incur charges while stopped.

If interrupted, verify cleanup. Inspect the dedicated group before deleting it. Deletion removes everything in it.

```powershell
& $az group exists --subscription $sub -n $group
& $az resource list --subscription $sub -g $group -o table
& $az group delete --subscription $sub -n $group
```
