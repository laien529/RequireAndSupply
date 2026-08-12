#!/usr/bin/env bash

set -euo pipefail

project_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
aliyun_host="${ALIYUN_HOST:-8.162.11.60}"
public_host="${PUBLIC_HOST:-${aliyun_host}.sslip.io}"
aliyun_user="${ALIYUN_USER:-}"
aliyun_ssh_port="${ALIYUN_SSH_PORT:-22}"
remote_root="${ALIYUN_REMOTE_DIR:-/opt/creator-collab}"
image_tag="${ALIYUN_IMAGE_TAG:-$(git -C "$project_root" rev-parse --short HEAD 2>/dev/null || date +%Y%m%d%H%M%S)}"
acr_registry="${ACR_REGISTRY:-}"
acr_namespace="${ACR_NAMESPACE:-}"
acr_repository="${ACR_REPOSITORY:-creator-collab-app}"
stream_dependency_images="${ALIYUN_STREAM_DEPENDENCY_IMAGES:-false}"
ssh_control_path="${ALIYUN_SSH_CONTROL_PATH:-$HOME/.ssh/creator-collab-deploy-%C}"
ssh_options=(
  -p "$aliyun_ssh_port"
  -o StrictHostKeyChecking=accept-new
  -o ControlMaster=auto
  -o ControlPersist=10m
  -o "ControlPath=$ssh_control_path"
)

require_command() {
  if ! command -v "$1" >/dev/null 2>&1; then
    echo "Missing required local command: $1" >&2
    exit 1
  fi
}

shell_quote() {
  printf '%q' "$1"
}

require_command docker
require_command ssh
require_command rsync
require_command gzip

if [[ -z "$aliyun_user" ]]; then
  if [[ ! -t 0 ]]; then
    echo "Set ALIYUN_USER to the SSH user on the Alibaba Cloud server." >&2
    exit 2
  fi
  read -r -p "Alibaba Cloud SSH user (for example root or ubuntu): " aliyun_user
  if [[ -z "$aliyun_user" ]]; then
    echo "An SSH user is required. Deployment was not started." >&2
    exit 2
  fi
fi

remote_target="${aliyun_user}@${aliyun_host}"

if [[ -n "$acr_registry" && -z "$acr_namespace" ]]; then
  echo "Set ACR_NAMESPACE together with ACR_REGISTRY, or leave both unset to use direct image streaming." >&2
  exit 2
fi

case "$stream_dependency_images" in
  true | false) ;;
  *)
    echo "ALIYUN_STREAM_DEPENDENCY_IMAGES must be either true or false." >&2
    exit 2
    ;;
esac

if [[ -n "$acr_registry" ]]; then
  app_image="${acr_registry}/${acr_namespace}/${acr_repository}:${image_tag}"
  use_acr=true
else
  app_image="creator-collab-app:${image_tag}"
  use_acr=false
fi

if ! docker buildx version >/dev/null 2>&1; then
  echo "Docker Buildx is required to produce a Linux image for the Ubuntu server." >&2
  exit 1
fi

echo "Checking SSH connectivity to $remote_target..."
ssh "${ssh_options[@]}" "$remote_target" 'command -v docker >/dev/null && docker compose version >/dev/null'

remote_arch="$(ssh "${ssh_options[@]}" "$remote_target" 'uname -m')"
case "$remote_arch" in
  x86_64) detected_platform=linux/amd64 ;;
  aarch64 | arm64) detected_platform=linux/arm64 ;;
  *)
    echo "Unsupported remote CPU architecture: $remote_arch. Set ALIYUN_PLATFORM explicitly if it is supported by Docker." >&2
    exit 1
    ;;
esac
aliyun_platform="${ALIYUN_PLATFORM:-$detected_platform}"

echo "Building $aliyun_platform application image locally: $app_image"
docker buildx build --platform "$aliyun_platform" --load --file "$project_root/deploy/aliyun/Dockerfile" --tag "$app_image" "$project_root"

echo "Uploading deployment configuration..."
ssh "${ssh_options[@]}" "$remote_target" "mkdir -p $(shell_quote "$remote_root/deploy/aliyun") $(shell_quote "$remote_root/scripts")"
rsync_ssh_command="ssh -p $aliyun_ssh_port -o StrictHostKeyChecking=accept-new -o ControlMaster=auto -o ControlPersist=10m -o ControlPath=$ssh_control_path"
rsync -az --chmod=Du=rwx,Dgo=rx,Fu=rw,Fgo=r \
  -e "$rsync_ssh_command" \
  "$project_root/deploy/aliyun/" "$remote_target:$remote_root/deploy/aliyun/"
rsync -az --chmod=Du=rwx,Dgo=rx,Fu=rwx,Fgo=rx \
  -e "$rsync_ssh_command" \
  "$project_root/scripts/aliyun-remote-deploy.sh" \
  "$project_root/scripts/creator-collab-service.sh" \
  "$project_root/scripts/creator-collab-tunnel.sh" \
  "$remote_target:$remote_root/scripts/"

dependency_images=(
  postgres:17
  redis:7-alpine
  minio/minio
  minio/mc
)

if [[ "$stream_dependency_images" == true ]]; then
  echo "Pulling Compose dependency images locally for server-side loading..."
  for dependency_image in "${dependency_images[@]}"; do
    docker pull "$dependency_image"
  done
fi

if [[ "$use_acr" == true ]]; then
  echo "Pushing image layers to ACR..."
  if ! docker push "$app_image"; then
    echo "ACR push failed. Log in locally first: docker login --username=<ACR 登录名> $acr_registry" >&2
    exit 1
  fi
  echo "Pulling image layers from ACR on the server..."
  if ! ssh "${ssh_options[@]}" "$remote_target" "docker pull $(shell_quote "$app_image")"; then
    echo "ACR pull failed. Log in on the server once: docker login --username=<ACR 登录名> $acr_registry" >&2
    exit 1
  fi
  if [[ "$stream_dependency_images" == true ]]; then
    echo "Streaming Compose dependency images to the server..."
    docker save "${dependency_images[@]}" | gzip | ssh "${ssh_options[@]}" "$remote_target" 'gzip -d | docker load'
  fi
else
  echo "Streaming the application image to the server..."
  images_to_stream=("$app_image")
  if [[ "$stream_dependency_images" == true ]]; then
    images_to_stream+=("${dependency_images[@]}")
  fi
  docker save "${images_to_stream[@]}" | gzip | ssh "${ssh_options[@]}" "$remote_target" 'gzip -d | docker load'
fi

remote_command="DEPLOY_ROOT=$(shell_quote "$remote_root") APP_IMAGE=$(shell_quote "$app_image") PUBLIC_HOST=$(shell_quote "$public_host") bash $(shell_quote "$remote_root/scripts/aliyun-remote-deploy.sh")"
echo "Starting the remote deployment..."
ssh "${ssh_options[@]}" "$remote_target" "$remote_command"
