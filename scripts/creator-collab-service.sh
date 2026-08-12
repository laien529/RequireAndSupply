#!/usr/bin/env bash

set -euo pipefail

deploy_root="${CREATOR_COLLAB_DEPLOY_ROOT:-/opt/creator-collab}"
env_file="$deploy_root/.aliyun.env"
compose_file="$deploy_root/deploy/aliyun/docker-compose.yml"
tunnel_service="creator-collab-tunnel.service"

usage() {
  cat <<'EOF'
Usage: creator-collab-service <start|stop|restart|down|status|logs [service]|url>

  start             Start Creator Collab containers and the managed HTTPS tunnel.
  stop              Stop containers and the HTTPS tunnel; containers and all data remain.
  restart           Restart containers and the HTTPS tunnel. The temporary URL may change.
  down              Stop and remove Creator Collab containers and network; database files remain.
  status            Show application containers and HTTPS tunnel status.
  logs [service]    Follow logs for all services, or one Compose service (for example: api).
  url               Print the current temporary HTTPS URL.
EOF
}

require_root() {
  if [[ "${EUID}" -ne 0 ]]; then
    echo "Run this command as root (for example: sudo creator-collab-service $1)." >&2
    exit 1
  fi
}

require_deployment() {
  if [[ ! -f "$env_file" || ! -f "$compose_file" ]]; then
    echo "Creator Collab deployment was not found in $deploy_root." >&2
    exit 1
  fi
  if ! docker compose version >/dev/null 2>&1; then
    echo "Docker Compose v2 is required." >&2
    exit 1
  fi
}

compose() {
  docker compose --env-file "$env_file" -f "$compose_file" "$@"
}

manage_tunnel() {
  local action="$1"
  if systemctl list-unit-files "$tunnel_service" --no-legend 2>/dev/null | grep -q "^${tunnel_service}"; then
    systemctl "$action" "$tunnel_service"
  fi
}

show_url() {
  if command -v creator-collab-tunnel >/dev/null 2>&1; then
    creator-collab-tunnel url
  else
    echo "The temporary HTTPS tunnel has not been installed." >&2
    exit 1
  fi
}

action="${1:-status}"
case "$action" in
  start)
    require_root start
    require_deployment
    compose up -d
    manage_tunnel start
    echo "Creator Collab is running."
    if systemctl is-active --quiet "$tunnel_service" 2>/dev/null; then
      echo "Temporary HTTPS URL:"
      show_url || true
    fi
    ;;
  stop)
    require_root stop
    require_deployment
    manage_tunnel stop
    compose stop
    echo "Creator Collab is stopped. Containers and persistent database/object-storage data were retained."
    ;;
  restart)
    require_root restart
    require_deployment
    compose restart
    manage_tunnel restart
    echo "Creator Collab restarted. The temporary HTTPS URL may have changed:"
    show_url || true
    ;;
  down)
    require_root down
    require_deployment
    manage_tunnel stop
    compose down --remove-orphans
    echo "Creator Collab containers were removed. Named database and object-storage volumes were retained."
    ;;
  status)
    require_deployment
    compose ps
    if systemctl list-unit-files "$tunnel_service" --no-legend 2>/dev/null | grep -q "^${tunnel_service}"; then
      echo
      systemctl --no-pager --full status "$tunnel_service" || true
      if systemctl is-active --quiet "$tunnel_service"; then
        echo
        echo "Temporary HTTPS URL:"
        show_url || true
      fi
    fi
    ;;
  logs)
    require_deployment
    shift
    exec compose logs --follow --tail=200 "$@"
    ;;
  url)
    show_url
    ;;
  -h | --help | help)
    usage
    ;;
  *)
    usage >&2
    exit 2
    ;;
esac
