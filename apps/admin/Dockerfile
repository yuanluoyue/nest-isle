# syntax=docker/dockerfile:1

# ───────────────────────── 构建阶段 ─────────────────────────
FROM node:22-alpine AS builder

RUN corepack enable && corepack prepare pnpm@11.28.12 --activate

WORKDIR /app

COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./
COPY patches ./patches
COPY apps/admin/package.json ./apps/admin/
COPY apps/server/package.json ./apps/server/
COPY packages/shared/package.json ./packages/shared/

RUN pnpm install --frozen-lockfile --filter admin...

COPY apps/admin ./apps/admin
COPY packages/shared ./packages/shared

ARG VITE_APP_NAME=Nest Isle
ENV VITE_APP_NAME=${VITE_APP_NAME}

RUN pnpm --filter admin run build

# ───────────────────────── 运行阶段 ─────────────────────────
FROM nginx:1.27-alpine AS runner

COPY apps/admin/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=builder /app/apps/admin/dist /usr/share/nginx/html

EXPOSE 80

HEALTHCHECK --interval=30s --timeout=3s --start-period=10s --retries=3 \
  CMD wget -qO- http://127.0.0.1/ >/dev/null || exit 1

CMD ["nginx", "-g", "daemon off;"]
