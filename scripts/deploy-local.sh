#!/usr/bin/env bash

set -euo pipefail

project_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
runtime_dir="$project_root/.runtime"
web_port="${WEB_PORT:-3000}"
api_port="${API_PORT:-3001}"

cd "$project_root"

require_command() {
  if ! command -v "$1" >/dev/null 2>&1; then
    echo "Missing required command: $1" >&2
    exit 1
  fi
}

stop_previous_service() {
  local service="$1"
  local pid_file="$runtime_dir/$service.pid"

  if [[ ! -f "$pid_file" ]]; then
    return
  fi

  local pid
  pid="$(<"$pid_file")"
  if kill -0 "$pid" >/dev/null 2>&1; then
    local command
    command="$(ps -p "$pid" -o command= 2>/dev/null || true)"
    if [[ "$command" == *"$project_root"* ]]; then
      echo "Stopping previous $service process ($pid)..."
      kill "$pid"
      for _ in {1..20}; do
        kill -0 "$pid" >/dev/null 2>&1 || break
        sleep 0.25
      done
    else
      echo "Refusing to stop $service PID $pid because it does not belong to this workspace." >&2
    fi
  fi
  rm -f "$pid_file"
}

start_service() {
  local service="$1"
  shift
  local log_file="$runtime_dir/$service.log"

  nohup "$@" >"$log_file" 2>&1 &
  echo "$!" >"$runtime_dir/$service.pid"
  echo "Started $service (PID $(<"$runtime_dir/$service.pid"), log: $log_file)"
}

assert_port_available() {
  local port="$1"
  local service="$2"

  if command -v lsof >/dev/null 2>&1 && lsof -nP -iTCP:"$port" -sTCP:LISTEN >/dev/null 2>&1; then
    echo "Cannot start $service: port $port is already in use." >&2
    echo "Stop the existing process first, or use pnpm stop:local if it was started by this script." >&2
    exit 1
  fi
}

require_command docker
require_command pnpm
require_command curl

mkdir -p "$runtime_dir"

if [[ ! -f "$project_root/.env" ]]; then
  cp "$project_root/.env.example" "$project_root/.env"
  echo "Created .env from .env.example. Replace development secrets before any shared deployment."
fi

echo "Installing locked dependencies..."
pnpm install --frozen-lockfile

echo "Starting PostgreSQL, Redis, and MinIO..."
docker compose up -d

echo "Deploying database migrations..."
pnpm db:deploy

if [[ "${SEED_DEMO:-0}" == "1" ]]; then
  echo "Seeding idempotent demo records..."
  pnpm db:seed
else
  echo "Skipping demo seed to preserve current test data. Use SEED_DEMO=1 pnpm deploy:local to seed."
fi

echo "Building Web, API, and Worker..."
pnpm build

stop_previous_service api
stop_previous_service worker
stop_previous_service web

assert_port_available "$api_port" "API"
assert_port_available "$web_port" "Web"

start_service api env NODE_ENV=production API_PORT="$api_port" node "$project_root/apps/api/dist/main.js"
start_service worker env NODE_ENV=production node "$project_root/apps/worker/dist/main.js"
start_service web env NODE_ENV=production PORT="$web_port" HOSTNAME=0.0.0.0 node "$project_root/apps/web/.next/standalone/apps/web/server.js"

echo "Waiting for API readiness..."
for _ in {1..30}; do
  if curl --silent --fail "http://127.0.0.1:$api_port/health/ready" >/dev/null; then
    echo "Deployment ready."
    echo "Web: http://localhost:$web_port"
    echo "API: http://localhost:$api_port/health/ready"
    exit 0
  fi
  sleep 1
done

echo "API did not become ready. Review $runtime_dir/api.log and $runtime_dir/worker.log." >&2
exit 1
