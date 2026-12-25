# Repeat the local VM experiment

Use a disposable x86-64 Linux host with KVM, at least four spare virtual CPUs, 6 GiB of free RAM and 10 GiB of free disk. The measured host was Ubuntu in WSL2 with nested virtualization available. Reserve 10.204.38.0/24 for this lab, the interface names klab0, ktap1 and ktap2, and loopback ports 22501 and 22502. The guest scripts manage Docker and systemd on **fresh lab guests only**.

Start a root Bash shell in the project root on that host. Ubuntu package names are shown below. The provisioning step downloads the pinned Debian 12 image and Node.js 22.14.0, checks their hashes and installs Docker from Debian's package repositories. Package revisions can change. Both VMs use the same Node binary and shared libraries for direct execution and for a minimal Docker image.

```bash
apt-get update
apt-get install --no-install-recommends qemu-system-x86 qemu-utils cloud-image-utils genisoimage openssh-client curl openssl iproute2 python3 xz-utils
repo="$PWD"
lab=$(mktemp -d /var/tmp/kidney-vm.XXXXXXXX)
cd "$lab"
bash "$repo/deploy/vm/provision.sh"
python3 "$repo/deploy/vm/run.py" evidence/forward
python3 "$repo/deploy/vm/run.py" evidence/reverse --cases 2-native 2-docker 1-docker 1-native
python3 "$repo/deploy/vm/compare.py" evidence
```

Use a new output directory for each run. Only copy the generated `evidence/` directory to a new location in the project. The surrounding work directory contains private SSH keys, server credentials and VM disks. Do not publish it.

Each active guest exposes the lab services on its private lab interface. QEMU forwards SSH over a second interface bound to loopback. Each VM has a 10 GiB virtual disk, two vCPUs and 2 GiB of RAM. VM 1 runs the edge. The cloud runs on VM 1 or VM 2. The unused guest stays idle in single-VM tests and is excluded from the resource totals. The load generator runs on the host. The TLS certificates include the private service IPs. The original Compose setup retains its loopback defaults.

The runner checks service responses before sampling, flushes outstanding writes, lets the guests settle for three seconds and samples a five-second idle interval. It then runs the unchanged [load generator](../measure.mjs). A separate SSH process samples CPU, memory, virtual disk and lab NIC counters on each guest approximately every 250 ms. The [comparison script](compare.py) checks each request log, recomputes the summary tables and renders the SVG. Run it against archived results on any machine with Python 3, without VMs.

## Shut down the lab

From the same private work directory, power off both temporary guests and wait for QEMU to exit before removing the lab interfaces.

```bash
for vm in vm1 vm2; do ssh -F ssh.conf "$vm" 'sudo systemctl poweroff'; done
while [ -e vm1.pid ] || [ -e vm2.pid ]; do sleep 1; done
ip tuntap del dev ktap1 mode tap
ip tuntap del dev ktap2 mode tap
ip link del klab0 type bridge
```

After verifying the exported measurements, discard the private work directory with its test credentials and disk images.
