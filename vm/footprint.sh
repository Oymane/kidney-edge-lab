#!/usr/bin/env bash
# Runs as root inside a VM. Prints the VM's memory, process and disk footprint as one JSON line.
set -euo pipefail
APP=/opt/kidney-lab
ROLE=$(sed -n 's/^ROLE=//p' "$APP/vm/role.env")
kb() { awk -v k="$1:" '$1 == k { print $2 }' /proc/meminfo; }
mib() { ps -C "$1" -o rss= 2>/dev/null | awk '{ s += $1 } END { printf "%d", s / 1024 }'; }
if systemctl is-active --quiet kidney-lab; then mode=native
elif systemctl is-active --quiet docker && [ -n "$(docker ps -q)" ]; then mode=docker
else mode=none; fi
image=0
if systemctl is-active --quiet docker; then
  image=$(docker image inspect "kidney-lab-$ROLE" --format '{{.Size}}' 2>/dev/null || echo 0)
fi
printf '{"role":"%s","mode":"%s","vmUsedMiB":%d,"vmTotalMiB":%d,"nodeRssMiB":%d,"dockerStackRssMiB":%d,"processes":%d,"nodeInstallMiB":%d,"imageMiB":%d}\n' \
  "$ROLE" "$mode" $(( ($(kb MemTotal) - $(kb MemAvailable)) / 1024 )) $(( $(kb MemTotal) / 1024 )) \
  "$(mib node)" $(( $(mib dockerd) + $(mib containerd) + $(mib containerd-shim-runc-v2) + $(mib docker-proxy) )) \
  "$(ps -e --no-headers | wc -l)" "$(du -sm /opt/node | cut -f1)" $(( image / 1048576 ))
