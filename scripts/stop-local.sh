#!/usr/bin/env bash

set -euo pipefail

project_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
runtime_dir="$project_root/.runtime"

for service in web api worker; do
  pid_file="$runtime_dir/$service.pid"
  [[ -f "$pid_file" ]] || continue
  pid="$(<"$pid_file")"
  command="$(ps -p "$pid" -o command= 2>/dev/null || true)"
  if kill -0 "$pid" >/dev/null 2>&1 && [[ "$command" == *"$project_root"* ]]; then
    echo "Stopping $service ($pid)..."
    kill "$pid"
  fi
  rm -f "$pid_file"
done
