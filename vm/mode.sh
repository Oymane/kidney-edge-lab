#!/usr/bin/env bash
# Runs as root inside a VM. Usage: mode.sh native|docker|stop
# Stops whichever mode is running, starts the requested one and prints its startup time as JSON.
# In native mode the Docker daemon is stopped too, so it does not count against the VM's memory.
set -euo pipefail
MODE="$1"
APP=/opt/kidney-lab
ROLE=$(sed -n 's/^ROLE=//p' "$APP/vm/role.env")
compose() { docker compose -f "$APP/vm/compose.yaml" --env-file "$APP/vm/role.env" "$@"; }
healthy() { curl -fsS --max-time 1 --cacert /etc/kidney-lab/cert.pem https://127.0.0.1:8443/health >/dev/null 2>&1; }

systemctl stop kidney-lab 2>/dev/null || true
if systemctl is-active --quiet docker; then compose down >/dev/null 2>&1 || true; fi
case "$MODE" in
  stop) exit 0 ;;
  native) systemctl stop docker.socket docker containerd 2>/dev/null || true ;;
  docker) systemctl start containerd docker ;;
  *) echo "Usage: mode.sh native|docker|stop" >&2; exit 2 ;;
esac

sync
echo 3 > /proc/sys/vm/drop_caches   # start each measurement with a cold page cache
start=$(date +%s%N)
if [ "$MODE" = native ]; then systemctl start kidney-lab; else compose up -d >/dev/null 2>&1; fi
for _ in $(seq 1 600); do healthy && break; sleep 0.02; done
end=$(date +%s%N)
healthy || { echo "{\"role\":\"$ROLE\",\"mode\":\"$MODE\",\"error\":\"not healthy after 12 s\"}"; exit 1; }
echo "{\"role\":\"$ROLE\",\"mode\":\"$MODE\",\"startupMs\":$(( (end - start) / 1000000 ))}"
