#!/bin/bash
set -e

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PROJECT_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"

ensure_env() {
  if [ ! -f "$SCRIPT_DIR/.env" ]; then
    cp "$SCRIPT_DIR/.env.example" "$SCRIPT_DIR/.env"
    echo "[env] created docker/.env from example — 记得改 JWT_SECRET"
  fi
  if [ ! -f "$PROJECT_ROOT/apps/server/.env" ]; then
    cp "$PROJECT_ROOT/apps/server/.env.example" "$PROJECT_ROOT/apps/server/.env"
    echo "[env] created apps/server/.env from example"
  fi
}

ACTION="${1:-up}"
shift 2>/dev/null || true

case "$ACTION" in
  infra)
    # 只起依赖（本地 pnpm dev 时用）
    docker compose -f "$SCRIPT_DIR/docker-compose.dev.yml" up -d
    echo "Postgres / Redis / MinIO 已启动"
    ;;
  up)
    # 全栈：镜像内构建 → 自动迁移 + 种子 → 可直接登录
    ensure_env
    docker compose -f "$SCRIPT_DIR/docker-compose.yml" up -d --build "$@"
    echo ""
    echo "  Admin   http://localhost:${ADMIN_PORT:-5173}   (admin / 123456)"
    echo "  Web     http://localhost:${WEB_PORT:-8080}"
    echo "  API     http://localhost:${PORT:-3000}/api/v1"
    ;;
  obs)
    # 全栈 + Prometheus / Grafana / Tempo
    ensure_env
    docker compose \
      -f "$SCRIPT_DIR/docker-compose.yml" \
      -f "$SCRIPT_DIR/docker-compose.observability.yml" \
      up -d --build "$@"
    echo ""
    echo "  Grafana http://localhost:3001  (admin / admin)"
    ;;
  down)
    docker compose \
      -f "$SCRIPT_DIR/docker-compose.yml" \
      -f "$SCRIPT_DIR/docker-compose.observability.yml" \
      down "$@"
    ;;
  logs)
    docker compose -f "$SCRIPT_DIR/docker-compose.yml" logs -f "$@"
    ;;
  *)
    echo "用法: $0 [up|obs|infra|down|logs]"
    exit 1
    ;;
esac
