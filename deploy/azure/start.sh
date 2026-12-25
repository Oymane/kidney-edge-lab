#!/bin/bash
set -euo pipefail
role=$1
case "$role" in
  cloud) port=9443 ;;
  edge) port=9444 ;;
  *) exit 2 ;;
esac
cloud-init status --wait || test "$?" = 2
if ! command -v docker >/dev/null; then
  apt-get -o Acquire::Retries=3 update
  DEBIAN_FRONTEND=noninteractive apt-get install -y docker.io
fi
systemctl enable --now docker
chmod -R a+rX deploy src
if [[ $role == cloud ]]; then chmod -R a+rX models; fi
docker build --target "$role" -t "kidney-$role" .
if [[ $role == cloud ]]; then
  DEBIAN_FRONTEND=noninteractive apt-get install -y nodejs
  LAB_CLOUD_IP=10.42.0.4 node deploy/init.mjs
fi
chown -R 1000:1000 ".runtime/$role"
chmod 700 ".runtime/$role"
chmod 600 ".runtime/$role"/*
opts=(-p "127.0.0.1:$port:8443")
if [[ $role == cloud ]]; then
  opts+=(-p 10.42.0.4:9443:8443)
else
  opts+=(-e LAB_CLOUD_HOST=10.42.0.4:9443 -e NODE_EXTRA_CA_CERTS=/run/lab/cloud.pem)
fi
docker run -d --name "kidney-$role" --restart unless-stopped --read-only \
  --cap-drop ALL --security-opt no-new-privileges --memory 192m --cpus 1 --pids-limit 64 \
  -v "$PWD/.runtime/$role:/run/lab:ro" -e ROLE="$role" "${opts[@]}" "kidney-$role"
for attempt in {1..30}; do
  sleep 1
  if curl --max-time 3 -fsS --cacert ".runtime/$role/cert.pem" "https://127.0.0.1:$port/health"; then
    echo
    exit 0
  fi
done
docker logs --tail 20 "kidney-$role"
exit 1
