#!/bin/bash
# Run as lab on disposable guests only. No patient data or client keys here.
set -euo pipefail
cd "$HOME/app"
case "$1" in
build)
  sudo systemctl start docker
  mkdir -p image/app/{src,deploy}
  cp src/{http,inference,schema}.mjs image/app/src
  cp deploy/gateway.mjs image/app/deploy
  cp --parents -L /usr/local/bin/node $(ldd /usr/local/bin/node | awk '{for(i=1;i<=NF;i++) if ($i ~ /^\//) print $i}') image/
  printf 'FROM scratch\nCOPY . /\nWORKDIR /app\nUSER 1000:1000\nENTRYPOINT ["/usr/local/bin/node","deploy/gateway.mjs"]\n' > image/Dockerfile
  sudo docker build -t kidney-local:vm image
  sudo docker image inspect kidney-local:vm --format '{{.Size}}'
  ;;
reset)
  if systemctl is-active --quiet docker; then
    for role in edge cloud; do
      if sudo docker inspect "lab-$role" &>/dev/null; then sudo docker rm -f "lab-$role"; fi
    done
  fi
  for role in edge cloud; do
    if systemctl is-active --quiet "lab-$role"; then sudo systemctl stop "lab-$role"; fi
  done
  sudo systemctl stop docker.socket docker.service containerd.service
  if [ "$2" = docker ]; then sudo systemctl start docker; fi
  ;;
start)
  kind=$2 role=$3 host=$4 cloud=$5
  port=9443
  extra=()
  if [ "$role" = edge ]; then
    port=9444
    extra=(-e "LAB_CLOUD_HOST=$cloud:9443")
  fi
  if [ "$kind" = docker ]; then
    if [ "$role" = edge ]; then
      extra+=(-e NODE_EXTRA_CA_CERTS=/run/lab/cloud.pem)
    else
      extra+=(-v "$PWD/models:/app/models:ro")
    fi
    sudo docker run -d --name "lab-$role" --cpus=1 --memory=192m --memory-swap=192m --pids-limit=64 \
      --cap-drop ALL --security-opt no-new-privileges --read-only -v "$PWD/$role:/run/lab:ro" \
      -p "$host:$port:8443" -e "ROLE=$role" "${extra[@]}" kidney-local:vm
  else
    if [ "$role" = edge ]; then
      extra=(--setenv="NODE_EXTRA_CA_CERTS=$PWD/edge/cloud.pem" --setenv="LAB_CLOUD_HOST=$cloud:9443")
    fi
    sudo systemd-run --collect --unit="lab-$role" --uid=lab --working-directory="$PWD" \
      -p CPUQuota=100% -p MemoryMax=192M -p MemorySwapMax=0 -p TasksMax=64 \
      --setenv="ROLE=$role" --setenv="LAB_CONFIG_DIR=$PWD/$role" --setenv="LAB_BIND=$host" --setenv="LAB_PORT=$port" \
      "${extra[@]}" /usr/local/bin/node deploy/gateway.mjs
  fi
  ;;
*) exit 2 ;;
esac
