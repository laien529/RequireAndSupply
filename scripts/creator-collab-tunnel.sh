#!/usr/bin/env bash

set -euo pipefail

deploy_root="${CREATOR_COLLAB_DEPLOY_ROOT:-/opt/creator-collab}"
env_file="$deploy_root/.aliyun.env"
service_name="creator-collab-tunnel.service"
binary_path="${CLOUDFLARED_BIN:-/usr/local/bin/cloudflared}"

usage() {
  cat <<'EOF'
Usage: creator-collab-tunnel <install|start|stop|restart|status|url|logs>

Manages the temporary trycloudflare.com HTTPS tunnel for Creator Collab.
The tunnel URL stays the same while the service keeps running. It changes after
the tunnel restarts; run `creator-collab-tunnel url` to retrieve the new URL.
EOF
}

require_root() {
  if [[ "${EUID}" -ne 0 ]]; then
    echo "Run this command as root (for example: sudo creator-collab-tunnel $1)." >&2
    exit 1
  fi
}

web_port() {
  local value
  if [[ ! -f "$env_file" ]]; then
    echo "Deployment environment file not found: $env_file" >&2
    exit 1
  fi

  value="$(sed -n 's/^WEB_PORT=//p' "$env_file" | tail -n 1)"
  if [[ ! "$value" =~ ^[0-9]+$ ]] || ((value < 1 || value > 65535)); then
    echo "WEB_PORT is missing or invalid in $env_file." >&2
    exit 1
  fi
  printf '%s' "$value"
}

require_systemd() {
  if ! command -v systemctl >/dev/null 2>&1; then
    echo "systemd is required to manage the tunnel service." >&2
    exit 1
  fi
}

tunnel_url() {
  journalctl -u "$service_name" --no-pager -n 300 2>/dev/null \
    | sed -nE 's#.*(https://[[:alnum:]-]+\.trycloudflare\.com).*#\1#p' \
    | tail -n 1
}

print_url() {
  local url
  url="$(tunnel_url)"
  if [[ -n "$url" ]]; then
    printf '%s\n' "$url"
    return
  fi
  echo "No tunnel URL is available yet. Wait a few seconds, then run this command again." >&2
  exit 1
}

install_service() {
  local port
  require_root install
  require_systemd

  if [[ ! -x "$binary_path" ]]; then
    echo "cloudflared was not found at $binary_path. Install it first, then rerun this command." >&2
    exit 1
  fi

  if systemctl list-unit-files "$service_name" --no-legend 2>/dev/null | grep -q "^${service_name}"; then
    echo "The tunnel service is already installed; starting it without changing its configuration."
    systemctl start "$service_name"
    echo "Retrieve its HTTPS URL with: creator-collab-tunnel url"
    return
  fi

  port="$(web_port)"
  cat >"/etc/systemd/system/$service_name" <<EOF
[Unit]
Description=Creator Collab temporary Cloudflare HTTPS tunnel
Wants=network-online.target
After=network-online.target docker.service

[Service]
Type=simple
ExecStart=$binary_path tunnel --no-autoupdate --url http://127.0.0.1:$port
Restart=always
RestartSec=5

[Install]
WantedBy=multi-user.target
EOF

  systemctl daemon-reload
  systemctl enable --now "$service_name"
  echo "Tunnel service started. Retrieve its HTTPS URL with: creator-collab-tunnel url"
}

action="${1:-status}"
case "$action" in
  install)
    install_service
    ;;
  start | stop | restart)
    require_root "$action"
    require_systemd
    systemctl "$action" "$service_name"
    if [[ "$action" != stop ]]; then
      echo "The URL may have changed. Run: creator-collab-tunnel url"
    fi
    ;;
  status)
    require_systemd
    systemctl --no-pager --full status "$service_name" || true
    if systemctl is-active --quiet "$service_name"; then
      echo
      echo "Current URL:"
      print_url
    fi
    ;;
  url)
    print_url
    ;;
  logs)
    require_systemd
    exec journalctl -u "$service_name" -f --no-pager
    ;;
  -h | --help | help)
    usage
    ;;
  *)
    usage >&2
    exit 2
    ;;
esac
