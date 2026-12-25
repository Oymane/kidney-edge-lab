#!/bin/bash
# Run in a fresh private directory outside the repository on a local Linux KVM host.
set -euo pipefail
umask 077
base=debian-12-genericcloud-amd64.qcow2
repo=$(realpath "$(dirname "${BASH_SOURCE[0]}")/../..")
[[ $EUID -eq 0 && $PWD != *" "* && -z $(ls -A) && -c /dev/kvm ]] || {
    echo "Use root in an empty Linux directory with no spaces and /dev/kvm available." >&2
    exit 1
}
for dev in klab0 ktap1 ktap2; do
    if ip link show "$dev" &>/dev/null; then echo "$dev already exists" >&2; exit 1; fi
done
if ip route show | grep -q '^10\.204\.38\.'; then echo 'Lab subnet is in use' >&2; exit 1; fi
release=20261217-2695
curl -fLsS --retry 3 "https://cloud.debian.org/images/cloud/bookworm/$release/debian-12-genericcloud-amd64-$release.qcow2" -o "$base"
echo "13fdbdd402156a8ba32e985c5fdf25288d6be4e0adb24a99ae3201335d0ccc960cdb484dcb9378ed7706cf56f3294bba74a4e81e2def278f3e7881abbd16d368  $base" | sha512sum -c -
ssh-keygen -q -t ed25519 -N '' -f id
ip link add klab0 type bridge
ip addr add 10.204.38.1/24 dev klab0
ip link set klab0 up
for i in 1 2; do
    ip tuntap add dev ktap$i mode tap
    ip link set ktap$i master klab0
    ip link set ktap$i up
    echo "instance-id: kidney-$i" > meta$i
    cat >user$i <<EOF
#cloud-config
hostname: kidney-$i
ssh_pwauth: false
users:
  - name: lab
    shell: /bin/bash
    sudo: ALL=(ALL) NOPASSWD:ALL
    ssh_authorized_keys:
      - $(cat id.pub)
EOF
    cat >net$i <<EOF
version: 2
ethernets:
  mgmt0:
    match:
      macaddress: "52:54:00:ae:10:0$i"
    set-name: mgmt0
    dhcp4: true
  lab0:
    match:
      macaddress: "52:54:00:ae:20:0$i"
    set-name: lab0
    addresses: [10.204.38.$((i+1))/24]
EOF
    cloud-localds -N net$i seed$i.iso user$i meta$i
    qemu-img create -f qcow2 -F qcow2 -b "$PWD/$base" vm$i.qcow2 10G
    qemu-system-x86_64 -name kidney-$i -accel kvm -cpu host -smp 2 -m 2048 -display none -no-reboot -daemonize -pidfile vm$i.pid -serial file:vm$i.log \
      -drive file=vm$i.qcow2,if=virtio,format=qcow2 -drive file=seed$i.iso,if=virtio,format=raw,readonly=on \
      -netdev user,id=nat,hostfwd=tcp:127.0.0.1:2250$i-:22 -device virtio-net-pci,netdev=nat,mac=52:54:00:ae:10:0$i \
      -netdev tap,id=test,ifname=ktap$i,script=no,downscript=no -device virtio-net-pci,netdev=test,mac=52:54:00:ae:20:0$i
done
cat > ssh.conf <<EOF
Host vm1 vm2
  HostName 127.0.0.1
  User lab
  IdentityFile $PWD/id
  UserKnownHostsFile $PWD/known_hosts
  IdentitiesOnly yes
  BatchMode yes
  ConnectTimeout 5
  StrictHostKeyChecking accept-new
Host vm1
  Port 22501
Host vm2
  Port 22502
EOF
curl -fsSL --retry 3 https://nodejs.org/dist/v22.14.0/node-v22.14.0-linux-x64.tar.xz -o node.tar.xz
echo '69b09dba5c8dcb05c4e4273a4340db1005abeafe3927efda2bc5b249e80437ec  node.tar.xz' | sha256sum -c -
tar -xJf node.tar.xz --strip-components=2 node-v22.14.0-linux-x64/bin/node
./node -v

prep() {
  local vm=$1
  for n in $(seq 1 45); do if ssh -F ssh.conf "$vm" 'id; ip -br addr; sudo -n true' ; then break; fi; sleep 3; done
  ssh -F ssh.conf "$vm" 'set -e; sudo ip link set mgmt0 mtu 1250; sudo apt-get -o Acquire::Retries=2 update && sudo DEBIAN_FRONTEND=noninteractive apt-get -y --no-install-recommends install docker.io iptables ca-certificates && sudo docker --version'
  scp -F ssh.conf node "$vm:node"
  ssh -F ssh.conf "$vm" 'set -e; sudo install -m 755 node /usr/local/bin/node; node -v; lsblk; sudo docker info --format "{{.ServerVersion}}"; ip -br addr'
}
prep vm1 >setup1.log 2>&1 & p1=$!
prep vm2 >setup2.log 2>&1 & p2=$!
wait $p1 || { tail -15 setup1.log; exit 1; }
wait $p2 || { tail -15 setup2.log; exit 1; }
tail -12 setup1.log; tail -12 setup2.log

for n in 1 2; do
  tar -C "$repo" -cf - src/{http,schema,inference}.mjs deploy/gateway.mjs \
    deploy/vm/{guest.sh,sample.py} models/{six,full}.json |
    ssh -F ssh.conf "vm$n" 'mkdir -p app && cd app && tar xf - && bash deploy/vm/guest.sh build'
done
