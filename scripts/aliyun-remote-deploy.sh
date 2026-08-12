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

install_cloudflared_if_missing() {
  local architecture download_name temporary_file

  if [[ -x /usr/local/bin/cloudflared ]]; then
    echo "cloudflared is already installed; leaving the existing binary unchanged."
    return
  fi

  case "$(uname -m)" in
    x86_64) download_name="cloudflared-linux-amd64" ;;
    aarch64 | arm64) download_name="cloudflared-linux-arm64" ;;
    *)
      architecture="$(uname -m)"
      echo "Cannot install cloudflared automatically on unsupported CPU architecture: $architecture" >&2
      exit 1
      ;;
  esac

  temporary_file="$(mktemp)"
  echo "Installing cloudflared for the first time..."
  if ! curl --fail --location --retry 3 --output "$temporary_file" \
    "https://github.com/cloudflare/cloudflared/releases/latest/download/${download_name}"; then
    rm -f "$temporary_file"
    echo "Unable to download cloudflared. Install it manually, then rerun the deployment." >&2
    exit 1
  fi
  install -m 0755 "$temporary_file" /usr/local/bin/cloudflared
  rm -f "$temporary_file"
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

if [[ ! -f "$deploy_root/scripts/creator-collab-tunnel.sh" ]]; then
  echo "Tunnel helper script not found: $deploy_root/scripts/creator-collab-tunnel.sh" >&2
  exit 1
fi

if [[ ! -f "$deploy_root/scripts/creator-collab-service.sh" ]]; then
  echo "Service helper script not found: $deploy_root/scripts/creator-collab-service.sh" >&2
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
install -m 0755 "$deploy_root/scripts/creator-collab-tunnel.sh" /usr/local/sbin/creator-collab-tunnel
install -m 0755 "$deploy_root/scripts/creator-collab-service.sh" /usr/local/sbin/creator-collab-service
install_cloudflared_if_missing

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

echo "Stopping previous application instances..."
# Keep stateful dependencies online so the migration always has its PostgreSQL,
# Redis, and MinIO endpoints. Stopping the application processes first prevents
# the old image from processing jobs or writing while the new schema is applied.
"${compose[@]}" stop --timeout 30 api worker web || true

echo "Starting private dependencies..."
"${compose[@]}" up -d postgres redis minio

echo "Applying database migrations..."
"${compose[@]}" run --rm migrate

echo "Starting application services..."
"${compose[@]}" up -d minio-init api worker web

echo "Ensuring temporary HTTPS tunnel is running..."
creator-collab-tunnel install

web_port="$(get_env_value WEB_PORT)"
api_port="$(get_env_value API_PORT)"
for _ in {1..30}; do
  if curl --silent --fail "http://127.0.0.1:${web_port}/" >/dev/null \
    && curl --silent --fail "http://127.0.0.1:${api_port}/health/ready" >/dev/null; then
    echo "Deployment ready."
    if systemctl is-active --quiet creator-collab-tunnel.service 2>/dev/null; then
      echo "Temporary HTTPS tunnel:"
      creator-collab-tunnel url || true
    else
      echo "Temporary HTTPS tunnel is not managed yet. Once installed, run: creator-collab-tunnel url"
    fi
    echo "Configured public host: https://${public_host}"
    echo "API (server-local only): http://127.0.0.1:${api_port}/health/ready"
    "${compose[@]}" ps
    exit 0
  fi
  sleep 1
done

echo "Services did not become ready. Inspect with:" >&2
echo "cd $deploy_root && docker compose --env-file .aliyun.env -f deploy/aliyun/docker-compose.yml logs --tail=200" >&2
exit 1
