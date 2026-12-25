#Requires -Version 7.3
[CmdletBinding()]
param(
  [Parameter(Mandatory)][guid]$Subscription,
  [Parameter(Mandatory)][ValidatePattern('^kidney-[a-z0-9-]+$')][string]$Group,
  [string]$Location='switzerlandnorth', [string]$Size='Standard_B2ats_v2',
  [string]$Az='az'
)
$ErrorActionPreference='Stop'
function Invoke-LabCli {
  & $Az @args --subscription $Subscription --only-show-errors
  if ($LASTEXITCODE) { throw "Azure command failed: $($args[0..1])" }
}
function Get-TransferUrl($blob,$perm) {
  $expiry=[DateTime]::UtcNow.AddMinutes(45).ToString('yyyy-MM-ddTHH:mmZ')
  $token=Invoke-LabCli storage blob generate-sas --account-name $store --auth-mode key -c lab -n $blob --permissions $perm --https-only --expiry $expiry -o tsv
  "https://$store.blob.core.windows.net/lab/${blob}?$token"
}
function Invoke-Guest($role,$script) {
  $file="run-$Group-$role.sh"
  [IO.File]::WriteAllText((Join-Path $PWD $file),($script -replace "\r",""))
  try {
    $msg=Invoke-LabCli vm run-command invoke -g $Group -n $role --command-id RunShellScript --scripts "@$file" --query 'value[0].message' -o tsv
    $safe=($msg -join "`n") -replace 'https://\S+\?\S+','[private blob URL]'
    Write-Host $safe
    if ($safe -match "LAB_SUCCESS" -and $safe -match "ssh-ed25519 [A-Za-z0-9+/=]+") {return $Matches[0]}
    if ($safe -notmatch 'LAB_SUCCESS') {throw "Guest failed: $role"}
  } finally {Remove-Item -LiteralPath $file -ErrorAction SilentlyContinue}
}
Push-Location "$PSScriptRoot/../../work/azure"
$created=$false
$runId=[guid]::NewGuid().ToString('N')
$store='kidney'+$runId.Substring(0,16)
$shutdown=[DateTime]::UtcNow.AddHours(2).ToString('HHmm')
try {
  $key="id-$Group"
  if ((Invoke-LabCli group exists -n $Group -o tsv) -ne 'false' -or (Test-Path $key)) { throw 'Use a fresh group name' }
  foreach ($name in 'cloud','edge','client') {
    if (!(Test-Path "$name-public.tgz")) { throw 'Run node deploy/azure/stage.mjs first' }
  }
  ssh-keygen.exe -q -t ed25519 -N '' -f $key
  if ($LASTEXITCODE) { throw 'SSH key generation failed' }
  Invoke-LabCli group create -n $Group -l $Location --tags "kidneyRun=$runId" -o none
  $created=$true
  Invoke-LabCli network nsg create -g $Group -n lab-nsg -o none
  Invoke-LabCli network vnet create -g $Group -n lab-net --address-prefixes 10.42.0.0/16 --subnet-name services --subnet-prefixes 10.42.0.0/24 --network-security-group lab-nsg -o none
  Invoke-LabCli storage account create -g $Group -n $store -l $Location --sku Standard_LRS --kind StorageV2 --allow-blob-public-access false --https-only true --min-tls-version TLS1_2 -o none
  Invoke-LabCli storage container create --account-name $store --auth-mode key -n lab -o none
  foreach ($role in 'edge','cloud') {
    Write-Host "Provisioning $role"
    $private=if ($role -eq 'cloud') {'10.42.0.4'} else {'10.42.0.5'}
    Invoke-LabCli network public-ip create -g $Group -n "$role-ip" --sku Standard --allocation-method Static -o none
    Invoke-LabCli network nic create -g $Group -n "$role-nic" --vnet-name lab-net --subnet services --private-ip-address $private --public-ip-address "$role-ip" -o none
    Invoke-LabCli vm create -g $Group -n $role --nics "$role-nic" --image Canonical:ubuntu-24_04-lts:server:latest --size $Size --storage-sku StandardSSD_LRS --admin-username labuser --authentication-type ssh --ssh-key-values "$key.pub" -o none
    Invoke-LabCli vm auto-shutdown -g $Group -n $role --time $shutdown -o none
    Write-Host "Starting $role"
    $pkg=[Convert]::ToBase64String([IO.File]::ReadAllBytes((Join-Path $PWD "$role-public.tgz")))
    $base=@"
set -eu
umask 077
mkdir -p /opt/lab
cd /opt/lab
echo '$pkg' | base64 -d | tar xz
"@
    if ($role -eq 'edge') {
      $edgeKey=Invoke-Guest edge @"
$base
ssh-keygen -q -t ed25519 -N '' -f /root/transfer
cat /root/transfer.pub
echo LAB_SUCCESS
"@
      if (!$edgeKey) {throw 'Missing transfer public key'}
    } else {
      $hostKey=Invoke-Guest cloud @"
$base
bash deploy/azure/start.sh cloud > /tmp/setup.log 2>&1 || { tail -25 /tmp/setup.log; exit 1; }
tail -2 /tmp/setup.log
tar czf /home/labuser/credentials.tgz .runtime/edge .runtime/trust.pem .runtime/client.json
chown labuser:labuser /home/labuser/credentials.tgz
echo >> /home/labuser/.ssh/authorized_keys
echo 'from="10.42.0.5",restrict,command="cat /home/labuser/credentials.tgz" $edgeKey' >> /home/labuser/.ssh/authorized_keys
echo
cat /etc/ssh/ssh_host_ed25519_key.pub
echo LAB_SUCCESS
"@
      if (!$hostKey) {throw 'Missing cloud public key'}
    }
  }
  Write-Host 'Checking services and measuring 12800 requests'
  $client=[Convert]::ToBase64String([IO.File]::ReadAllBytes((Join-Path $PWD 'client-public.tgz')))
  $outputUrl=Get-TransferUrl metrics.tgz cw
  Invoke-Guest edge @"
set -eu
umask 077
cd /opt/lab
echo '10.42.0.4 $hostKey' > /root/lab_hosts
ssh -nT -o StrictHostKeyChecking=yes -o UserKnownHostsFile=/root/lab_hosts -o BatchMode=yes -i /root/transfer labuser@10.42.0.4 true > /root/credentials.tgz
tar xzf /root/credentials.tgz
unlink /root/transfer
unlink /root/credentials.tgz
bash deploy/azure/start.sh edge > /tmp/setup.log 2>&1 || { tail -25 /tmp/setup.log; exit 1; }
echo '$client' | base64 -d | tar xz
chmod -R a+rX deploy src evidence data; chmod 755 /opt/lab .runtime
chown -R 1000:1000 .runtime/client.json .runtime/trust.pem
mkdir -p results
chown 1000:1000 results
docker run --rm --network host --entrypoint sh -e LAB_CLOUD_IP=10.42.0.4 -v /opt/lab:/lab -w /lab kidney-edge -c 'node deploy/check.mjs && node deploy/measure.mjs 4'
tar czf /tmp/metrics.tgz results
curl --retry 3 -fsS -H 'x-ms-blob-type: BlockBlob' -T /tmp/metrics.tgz '$outputUrl'
echo LAB_SUCCESS
"@
  $folder=New-Item -ItemType Directory -Path "results/$Group" -Force
  Invoke-LabCli storage blob download --account-name $store --auth-mode key -c lab -n metrics.tgz -f "$Group.tgz" --no-progress -o none
  tar.exe -xzf "$Group.tgz" -C $folder.FullName
  if ($LASTEXITCODE) {throw 'Could not unpack results'}
  $latest=Get-ChildItem "$folder/results/docker-*" -Directory | Select-Object -First 1
  node ../../deploy/azure/report.mjs $latest.FullName "Azure $Location, two $Size VMs. Benchmark client shares the edge VM."
  if ($LASTEXITCODE) {throw 'Report failed'}
  node ../../deploy/azure/chart.mjs $latest.FullName
  if ($LASTEXITCODE) {throw 'Chart failed'}
} catch {
  if ($created -and $hostKey) {
    Write-Warning "Benchmark interrupted. Allowing five minutes for diagnostics before cleanup."
    Write-Warning $_.Exception.Message
    Start-Sleep -Seconds 300
  }
  throw
} finally {
  Pop-Location
  if ($created) {
    $tag=Invoke-LabCli group show -n $Group --query tags.kidneyRun -o tsv
    if ($tag -ne $runId) { throw "Group tag mismatch. Inspect $Group manually." }
    Write-Host "Removing temporary experiment group $Group"
    Invoke-LabCli group delete -n $Group --yes
    if ((Invoke-LabCli group exists -n $Group -o tsv) -ne 'false') { throw "Check cleanup of $Group" }
  }
}
