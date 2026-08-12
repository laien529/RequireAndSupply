# Creator Collaboration Platform — Codex Handoff

本目录是商家 × 达人商业合作平台的 Codex 接管包。

## 使用顺序

1. 先阅读 `AGENTS.md`。
2. 再阅读 `docs/00-project-overview.md`，并重点阅读 `docs/12-mcn-commercial-model.md`。
3. 按 `docs/10-implementation-roadmap.md` 的顺序开发。
4. 每开始一个阶段，使用 `prompts/` 中对应提示词。
5. 业务约束以 `docs/` 为准；如代码与文档冲突，先停止并报告差异，不得自行弱化业务规则。

## 核心定位

平台不是“去中介”，而是通过匹配、流程、托管、合同、信用、分析和自动化，降低商家与达人之间的合作摩擦。

## 推荐技术栈

- Web：Next.js + React + Tailwind CSS + shadcn/ui
- API：NestJS
- DB：PostgreSQL + Prisma
- Queue/Cache：Redis + BullMQ
- Repo：pnpm workspace，模块化单体

## 架构原则

- Campaign 管项目，Collaboration 管交易。
- Requirement Snapshot、Review Issue、Price Item、Fund Allocation、Settlement 是不可省略的核心模型。
- 业务设计先进，工程实现保守。
- 不使用微服务、Kafka、Kubernetes、完整 Event Sourcing、通用规则 DSL。
- 核心事务同步完成；通知、统计、AI、搜索等异步处理。

## MCN 商业能力

MCN 管理费和抽佣已纳入 V1 正式设计。开始 Prisma Schema 前必须阅读：

- `docs/12-mcn-commercial-model.md`
- `prompts/07-mcn-commercial-flow.md`

该能力要求多受益方 Fund Allocation 和 Settlement Lines，不能以单收款方字段简化。

## 本地启动（Phase 0）

前置条件：Node.js 20.19+、pnpm 10.13+、Docker。

```bash
cp .env.example .env
pnpm install
docker compose up -d
pnpm dev
```

API 存活检查：`GET http://localhost:3001/health/live`；就绪检查会验证 PostgreSQL 与 Redis：`GET http://localhost:3001/health/ready`。

### 一键部署启动

本地首次或重新部署可运行：

```bash
pnpm deploy:local
```

该命令会安装锁定依赖、启动 Docker 依赖、部署迁移、构建并后台启动 Web、API、Worker。默认不会重置或额外写入测试数据；需要补充幂等 Demo 数据时运行：

```bash
SEED_DEMO=1 pnpm deploy:local
```

服务日志和 PID 会写到 `.runtime/`，停止服务使用 `pnpm stop:local`。

## 一键部署到阿里云 Ubuntu

项目提供了面向 Linux 服务器的一键发布命令。它会通过 SSH 识别服务器 CPU 架构后在本机完成对应镜像构建，再传送镜像与部署配置，避免在 2 GiB 阿里云实例上执行 Node/Next 构建导致内存不足。

```bash
ALIYUN_USER=<SSH 用户名> pnpm deploy:aliyun
```

也可在已打开的 iTerm2 终端中直接运行根目录脚本；未设置 `ALIYUN_USER` 时会询问登录用户名，并正常显示 SSH 密码或密钥认证提示：

```bash
./deploy-aliyun.sh
```

默认目标为 `8.162.11.60:22`，也可覆盖：

```bash
ALIYUN_HOST=8.162.11.60 ALIYUN_USER=ubuntu ALIYUN_SSH_PORT=22 ALIYUN_REMOTE_DIR=/opt/creator-collab pnpm deploy:aliyun
```

默认会使用 `8.162.11.60.sslip.io` 作为临时 HTTPS 地址，以便测试账号可使用安全 Cookie 登录，无需立即购买域名。此服务器已有 Nginx 占用 TCP `80`，因此应复用 Nginx 配置 HTTPS 反向代理，而不是让应用容器绑定 `80`、`443`。先在阿里云安全组开放 TCP `80`、`443`，然后以 root 执行以下一次性配置（将邮箱替换为你的真实邮箱）：

```bash
apt-get update
apt-get install -y certbot python3-certbot-nginx

cat >/etc/nginx/sites-available/creator-collab-sslip <<'EOF'
server {
    listen 80;
    server_name 8.162.11.60.sslip.io;

    location / {
        proxy_pass http://127.0.0.1:18080;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
EOF

ln -s /etc/nginx/sites-available/creator-collab-sslip /etc/nginx/sites-enabled/creator-collab-sslip
nginx -t && systemctl reload nginx
certbot --nginx --redirect --non-interactive --agree-tos -m <你的邮箱> -d 8.162.11.60.sslip.io
```

成功后访问 `https://8.162.11.60.sslip.io`，不要再使用旧的 HTTP 高位端口。正式运行时可设置 `PUBLIC_HOST=<你的域名>`，将 Nginx 配置中的临时主机名替换为该域名后重新部署。

如果临时域名的证书验证被公网链路拦截，可用 Cloudflare Quick Tunnel 做测试 HTTPS。部署脚本会将隧道管理工具安装到服务器；它把 `cloudflared` 作为 systemd 服务守护，因此普通应用重新部署不会改变 URL。只有服务器重启或隧道进程重启时链接才会变；用一条命令即可取得当前链接：

```bash
# 首次安装 cloudflared（仅需一次）
curl -L --fail -o /usr/local/bin/cloudflared \
  https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-amd64
chmod 755 /usr/local/bin/cloudflared

# 先结束之前用 nohup 启动的临时隧道（如存在），再将其交给 systemd 管理
pkill -f 'cloudflared tunnel --url http://127.0.0.1:18080' || true
creator-collab-tunnel install

# 日常维护
creator-collab-tunnel url       # 输出当前可访问的 https://*.trycloudflare.com 地址
creator-collab-tunnel status    # 服务状态和当前地址
creator-collab-tunnel logs      # 实时查看日志；需要 Ctrl+C 退出
```

Quick Tunnel 没有固定 URL，且不提供生产可用性保证；它只适合域名上线前的验收和演示。部署完成时，GitHub Actions 日志也会显示当前链接（已启用隧道服务时）。

### 服务器日常启停

部署脚本还会安装 `creator-collab-service`，不需要再手写长串 Docker Compose 命令。以下命令在 ECS 上以 root 身份执行；`stop` 仅停止容器和隧道，**不会删除** PostgreSQL 或 MinIO 数据。只有明确执行 `down` 才会移除容器与网络，命名数据卷仍会保留。

```bash
creator-collab-service start          # 启动应用与临时 HTTPS 隧道
creator-collab-service stop           # 安全停止，保留容器和数据
creator-collab-service restart        # 重启；临时 URL 可能变化
creator-collab-service down           # 移除容器与网络，保留数据卷
creator-collab-service status         # 查看状态和当前 URL
creator-collab-service logs           # 查看全部实时日志
creator-collab-service logs api       # 只查看 API 日志
creator-collab-service url            # 只输出当前 HTTPS 地址
```

首次部署会在服务器的 `/opt/creator-collab/.aliyun.env` 自动生成数据库、MinIO、JWT 等随机密钥，并自动从 `18080-18179` 和 `18180-18279` 中各挑选一个未监听端口作为 Web 与 API 端口。之后会复用已选端口和已有密钥；PostgreSQL、Redis、MinIO 不映射到宿主机，API 仅绑定 `127.0.0.1`，避免与已有服务端口冲突及不必要的公网暴露。

部署前请确保 SSH 用户可免 sudo 执行 `docker` 和 `docker compose`；并在阿里云安全组中放行 TCP `80`、`443`。部署完成会显示公网 HTTPS URL。服务日志可在服务器上查看：

```bash
cd /opt/creator-collab
docker compose --env-file .aliyun.env -f deploy/aliyun/docker-compose.yml logs --tail=200
```

每次 GitHub Actions 部署在执行数据库迁移前，都会先停止上一版的 `api`、`worker` 和 `web` 容器，再启动 PostgreSQL、Redis、MinIO 并迁移、拉起新实例。数据库、缓存和对象存储不会被停止或删除，因此既避免旧代码和新迁移并发执行，也不会影响持久化数据。

### 无本机 Docker：GitHub Actions 一键部署

如果本机 Docker Desktop 无法使用，可由 GitHub Actions 部署。每次推送到 `main` 都会自动触发；也可在 GitHub 的 **Actions → Deploy to Alibaba Cloud → Run workflow** 手动执行。GitHub Runner 构建 Linux 应用镜像，并将应用、PostgreSQL、Redis 和 MinIO 镜像一起通过 SSH 加载至 ECS；因此本机和 ECS 都无需在部署过程中访问 Docker Hub。

首次配置需要为 GitHub Actions 创建一把最小权限的专用 SSH 密钥，并把公钥加入 ECS 部署用户的 `~/.ssh/authorized_keys`。不要复用个人 SSH 私钥，也不要把私钥提交进仓库。

```bash
ssh-keygen -t ed25519 -f ~/.ssh/creator-collab-github-actions -C creator-collab-github-actions
ssh-copy-id -i ~/.ssh/creator-collab-github-actions.pub root@8.162.11.60
```

在 GitHub 仓库的 **Settings → Secrets and variables → Actions** 新增两个 Repository secrets：

- `ALIYUN_SSH_PRIVATE_KEY`：`~/.ssh/creator-collab-github-actions` 的完整私钥内容。
- `ALIYUN_SSH_KNOWN_HOSTS`：执行 `ssh-keyscan -H -p 22 8.162.11.60` 的输出；如 SSH 端口或主机变更，请相应更新该值。

自动部署的目标为 `root@8.162.11.60:22`。手动运行时可在工作流表单覆盖 ECS 主机、SSH 用户和端口。该工作流不会使用 ACR，也不会要求本机安装或运行 Docker。相同分支的部署会串行执行，避免新旧镜像同时修改生产环境。若阿里云安全组只允许固定源 IP，请允许 GitHub-hosted runner 的出站地址访问 SSH，或改用自托管 runner。

### 使用 ACR 增量发布

不设置 ACR 变量时，脚本会将完整压缩镜像通过 SSH 传至服务器。若发布频繁，建议创建私有 ACR 镜像仓库：控制台中创建个人版或企业版实例、命名空间和私有仓库后，在“访问凭证”中获取登录名并设置密码。新个人版实例的仓库域名通常形如 `crpi-xxxx.cn-<地域>.personal.cr.aliyuncs.com`；请以控制台显示的登录命令为准。

首次在本机和服务器各登录一次 ACR：

```bash
docker login --username=<ACR 登录名> <ACR_REGISTRY>
ssh <SSH 用户>@8.162.11.60
docker login --username=<ACR 登录名> <ACR_REGISTRY>
```

之后通过以下命令部署。脚本会推送并拉取 Docker 的变更层，而不是再通过 SSH 传输完整应用镜像：

```bash
ACR_REGISTRY=<ACR_REGISTRY> ACR_NAMESPACE=<命名空间> ACR_REPOSITORY=creator-collab-app ./deploy-aliyun.sh
```

ACR 官方操作说明见[个人版推送与拉取镜像](https://help.aliyun.com/zh/acr/user-guide/use-a-container-registry-personal-edition-instance-to-push-and-pull-images/)和[企业版 Docker 基本操作](https://help.aliyun.com/zh/acr/getting-started/basic-operations-on-docker)。

### 减少 SSH 密码输入

脚本已启用 SSH 连接复用：同一次部署只会在首次连接时认证一次，后续 SSH、`rsync`、镜像拉取会复用该连接 10 分钟。长期使用建议配置 SSH 密钥，之后无需输入服务器密码：

```bash
ssh-keygen -t ed25519 -f ~/.ssh/id_ed25519_creator_collab
ssh-copy-id -i ~/.ssh/id_ed25519_creator_collab.pub <SSH 用户>@8.162.11.60
```

若服务器未安装 `ssh-copy-id`，可用阿里云控制台将公钥添加到实例的 `~/.ssh/authorized_keys`。

在提交前运行：

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm build
pnpm prisma:validate
```

阶段交接与拆分任务见 `docs/implementation/`。一个 Phase 对应一个独立 Codex 任务；在上一 Phase 的质量门槛通过并写入 handoff 前，不开始其依赖 Phase 的实现。
