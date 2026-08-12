#!/usr/bin/env bash

set -euo pipefail

deploy_root="${DEPLOY_ROOT:-/opt/creator-collab}"
app_image="${APP_IMAGE:?APP_IMAGE is required}"
public_host="${PUBLIC_HOST:?PUBLIC_HOST is required}"
compose_file="$deploy_root/deploy/aliyun/docker-compose.yml"
env_file="$deploy_root/.aliyun.env"

require_command() {
  if ! command -v "$1" >/dev/null 2>&1; then
    echo "Missing required command on server: $1" >&2
    exit 1
  fi
}

random_hex() {
  if command -v openssl >/dev/null 2>&1; then
    openssl rand -hex 32
  else
    od -An -N32 -tx1 /dev/urandom | tr -d ' \n'
  fi
}

get_env_value() {
  local key="$1"
  sed -n "s/^${key}=//p" "$env_file" | tail -n 1
}

upsert_env_value() {
  local key="$1"
  local value="$2"
  local temporary_file
  temporary_file="$(mktemp)"
  if grep -q "^${key}=" "$env_file"; then
    sed "s|^${key}=.*|${key}=${value}|" "$env_file" >"$temporary_file"
    mv "$temporary_file" "$env_file"
  else
    printf '%s=%s\n' "$key" "$value" >>"$env_file"
    rm -f "$temporary_file"
  fi
}

ensure_env_value() {
  local key="$1"
  local default_value="$2"
  if ! grep -q "^${key}=" "$env_file"; then
    upsert_env_value "$key" "$default_value"
  fi
}

port_is_in_use() {
  local port="$1"
  ss -ltnH | awk -v expected_port="$port" '
    {
      address = $4
      sub(/^.*:/, "", address)
      if (address == expected_port) {
        found = 1
      }
    }
    END { exit(found ? 0 : 1) }
  '
}

choose_free_port() {
  local start_port="$1"
  local end_port="$2"
  local candidate
  for ((candidate = start_port; candidate <= end_port; candidate += 1)); do
    if ! port_is_in_use "$candidate"; then
      printf '%s' "$candidate"
      return
    fi
  done
  echo "No free port found in ${start_port}-${end_port}." >&2
  exit 1
}

ensure_port() {
  local key="$1"
  local start_port="$2"
  local value
  value="$(get_env_value "$key" || true)"
  if [[ -n "$value" ]]; then
    if [[ ! "$value" =~ ^[0-9]+$ ]]; then
      echo "$key in $env_file must be a numeric port." >&2
      exit 1
    fi
    return
  fi
  value="$(choose_free_port "$start_port" $((start_port + 99)))"
  upsert_env_value "$key" "$value"
}

assert_public_ports_available() {
  local port
  local listener_pid
  local listener_command
  for port in 80 443; do
    listener_pid="$(ss -ltnpH "sport = :${port}" 2>/dev/null | sed -n 's/.*pid=\([0-9][0-9]*\).*/\1/p' | head -n 1)"
    if [[ -z "$listener_pid" ]]; then
      continue
    fi
    listener_command="$(ps -p "$listener_pid" -o command= 2>/dev/null || true)"
    if [[ "$listener_command" == *docker-proxy* ]] && docker ps --format '{{.Names}}' | grep -qx 'creator-collab-prod-caddy-1'; then
      continue
    fi
    echo "Public port $port is already in use by another service. Free it before enabling HTTPS." >&2
    exit 1
  done
}

require_command docker
require_command ss
require_command curl

if ! docker compose version >/dev/null 2>&1; then
  echo "Docker Compose v2 is required. Install Docker Engine + docker-compose-plugin and ensure this SSH user can run docker without sudo." >&2
  exit 1
fi

if [[ ! -f "$compose_file" ]]; then
  echo "Deployment compose file not found: $compose_file" >&2
  exit 1
fi

if [[ ! "$public_host" =~ ^[A-Za-z0-9]([A-Za-z0-9-]{0,61}[A-Za-z0-9])?(\.[A-Za-z0-9]([A-Za-z0-9-]{0,61}[A-Za-z0-9])?)+$ ]]; then
  echo "PUBLIC_HOST must be a valid DNS hostname." >&2
  exit 2
fi

mkdir -p "$deploy_root"
umask 077
touch "$env_file"
chmod 600 "$env_file"

ensure_env_value LOG_LEVEL info
ensure_env_value POSTGRES_USER creator_collab
ensure_env_value POSTGRES_DB creator_collab
ensure_env_value POSTGRES_PASSWORD "$(random_hex)"
ensure_env_value REDIS_URL redis://redis:6379
ensure_env_value OBJECT_STORAGE_ENDPOINT http://minio:9000
ensure_env_value OBJECT_STORAGE_BUCKET creator-collab
ensure_env_value OBJECT_STORAGE_ACCESS_KEY creator-collab-minio
ensure_env_value OBJECT_STORAGE_SECRET_KEY "$(random_hex)"
ensure_env_value MINIO_ROOT_USER creator-collab-minio
ensure_env_value MINIO_ROOT_PASSWORD "$(random_hex)"
ensure_env_value JWT_SECRET "$(random_hex)"
ensure_env_value SIMULATED_PAYMENT_WEBHOOK_SECRET "$(random_hex)"
upsert_env_value PUBLIC_HOST "$public_host"

postgres_user="$(get_env_value POSTGRES_USER)"
postgres_password="$(get_env_value POSTGRES_PASSWORD)"
postgres_database="$(get_env_value POSTGRES_DB)"
ensure_env_value DATABASE_URL "postgresql://${postgres_user}:${postgres_password}@postgres:5432/${postgres_database}"
ensure_port WEB_PORT 18080
ensure_port API_PORT 18180
upsert_env_value APP_IMAGE "$app_image"

compose=(docker compose --env-file "$env_file" -f "$compose_file")

if ! docker image inspect "$app_image" >/dev/null 2>&1; then
  echo "Application image $app_image is not loaded on this server." >&2
  exit 1
fi

if ! docker image inspect caddy:2.10-alpine >/dev/null 2>&1; then
  echo "Caddy image is not loaded on this server." >&2
  exit 1
fi

assert_public_ports_available

echo "Starting private dependencies..."
"${compose[@]}" up -d postgres redis minio

echo "Applying database migrations..."
"${compose[@]}" run --rm migrate

echo "Starting application services and HTTPS proxy..."
"${compose[@]}" up -d minio-init api worker web caddy

web_port="$(get_env_value WEB_PORT)"
api_port="$(get_env_value API_PORT)"
for _ in {1..60}; do
  if curl --silent --fail "http://127.0.0.1:${web_port}/" >/dev/null \
    && curl --silent --fail "http://127.0.0.1:${api_port}/health/ready" >/dev/null \
    && curl --silent --fail --resolve "${public_host}:443:127.0.0.1" "https://${public_host}/" >/dev/null; then
    echo "Deployment ready."
    echo "Web: https://${public_host}"
    echo "API (server-local only): http://127.0.0.1:${api_port}/health/ready"
    "${compose[@]}" ps
    exit 0
  fi
  sleep 1
done

echo "Services did not become ready. Inspect with:" >&2
echo "cd $deploy_root && docker compose --env-file .aliyun.env -f deploy/aliyun/docker-compose.yml logs --tail=200" >&2
exit 1
