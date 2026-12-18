#!/usr/bin/env bash
# Runs as root inside each VM (Vagrant provisioner). Installs both run modes and starts neither:
# vm/mode.sh switches between them. Usage: provision.sh <cloud|edge> <cloud-ip>
set -euo pipefail
ROLE="$1"
CLOUD_IP="$2"
NODE_VERSION=v22.24.0   # same Node release as the node:22-alpine image used by the Dockerfile
SRC=/vagrant
APP=/opt/kidney-lab
CONF=/etc/kidney-lab

if [ ! -f "$SRC/.runtime-vm/$ROLE/config.json" ]; then
  echo "Missing $SRC/.runtime-vm/$ROLE. Run 'npm run vm -- init' on the host, then 'vagrant provision'." >&2
  exit 1
fi

export DEBIAN_FRONTEND=noninteractive
export NEEDRESTART_MODE=l   # list, do not restart services (restarting the resolver breaks DNS mid-run)
apt-get update -q
apt-get install -y -q docker.io docker-compose-v2 curl ca-certificates xz-utils

# Native mode: official Node binary, checksum verified.
case "$(uname -m)" in
  aarch64) ARCH=arm64 ;;
  x86_64) ARCH=x64 ;;
  *) echo "Unsupported architecture $(uname -m)" >&2; exit 1 ;;
esac
if [ ! -x /opt/node/bin/node ] || [ "$(/opt/node/bin/node -v)" != "$NODE_VERSION" ]; then
  TMP=$(mktemp -d)
  TAR="node-$NODE_VERSION-linux-$ARCH.tar.xz"
  curl -fsSL --retry 5 --retry-delay 3 --retry-all-errors -o "$TMP/$TAR" "https://nodejs.org/dist/$NODE_VERSION/$TAR"
  curl -fsSL --retry 5 --retry-delay 3 --retry-all-errors -o "$TMP/SHASUMS256.txt" "https://nodejs.org/dist/$NODE_VERSION/SHASUMS256.txt"
  (cd "$TMP" && grep " $TAR\$" SHASUMS256.txt | sha256sum -c -)
  rm -rf /opt/node && mkdir -p /opt/node
  tar -xJf "$TMP/$TAR" -C /opt/node --strip-components=1
  rm -rf "$TMP"
fi

# One unprivileged account for both modes; the container runs with the same uid:gid.
if ! id kidney >/dev/null 2>&1; then
  groupadd -g 1500 kidney
  useradd -u 1500 -g 1500 -r -s /usr/sbin/nologin -d /nonexistent kidney
fi

# Application: the same files the Dockerfile copies, plus the mode scripts.
rm -rf "$APP"
mkdir -p "$APP/src" "$APP/deploy" "$APP/models" "$APP/vm"
cp "$SRC/src/http.mjs" "$SRC/src/schema.mjs" "$SRC/src/inference.mjs" "$APP/src/"
cp "$SRC/deploy/gateway.mjs" "$APP/deploy/"
if [ "$ROLE" = cloud ]; then cp "$SRC/models/full.json" "$SRC/models/six.json" "$APP/models/"; fi
cp "$SRC/Dockerfile" "$SRC/.dockerignore" "$APP/"
cp "$SRC/vm/compose.yaml" "$SRC/vm/mode.sh" "$SRC/vm/footprint.sh" "$APP/vm/"
tr -d '\r' < "$SRC/vm/mode.sh" > "$APP/vm/mode.sh"          # tolerate Windows line endings
tr -d '\r' < "$SRC/vm/footprint.sh" > "$APP/vm/footprint.sh"
chmod 755 "$APP/vm/mode.sh" "$APP/vm/footprint.sh"
CA=/run/lab/cert.pem
if [ "$ROLE" = edge ]; then CA=/run/lab/cloud.pem; fi
printf 'ROLE=%s\nCLOUD_IP=%s\nNODE_EXTRA_CA_CERTS=%s\n' "$ROLE" "$CLOUD_IP" "$CA" > "$APP/vm/role.env"
chown -R root:root "$APP"

# Credentials: readable by the service group only. Both modes see them read-only at /run/lab.
rm -rf "$CONF"
mkdir -p "$CONF"
cp "$SRC/.runtime-vm/$ROLE/"* "$CONF/"
chown -R root:kidney "$CONF"
chmod 750 "$CONF"
chmod 640 "$CONF"/*

# The edge reaches the cloud by the name in its certificate.
if [ "$ROLE" = edge ]; then
  sed -i '/ cloud$/d' /etc/hosts
  echo "$CLOUD_IP cloud" >> /etc/hosts
fi

# Native mode: systemd unit with the same limits and restrictions as the container.
cat > /etc/systemd/system/kidney-lab.service <<EOF
[Unit]
Description=Kidney Edge Lab $ROLE (native mode)
After=network-online.target
Wants=network-online.target

[Service]
User=kidney
Group=kidney
EnvironmentFile=$APP/vm/role.env
WorkingDirectory=$APP
ExecStart=/opt/node/bin/node deploy/gateway.mjs
BindReadOnlyPaths=$CONF:/run/lab
ProtectSystem=strict
ProtectHome=yes
NoNewPrivileges=yes
CapabilityBoundingSet=
CPUQuota=100%
MemoryMax=192M
TasksMax=64
EOF
systemctl daemon-reload
systemctl disable kidney-lab >/dev/null 2>&1 || true

# Docker mode: build the image now so the mode switch only starts it.
systemctl start docker
docker compose -f "$APP/vm/compose.yaml" --env-file "$APP/vm/role.env" build -q
"$APP/vm/mode.sh" stop
echo "Provisioned $ROLE. Start a mode with: npm run vm -- mode native|docker"
