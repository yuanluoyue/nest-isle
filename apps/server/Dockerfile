# syntax=docker/dockerfile:1

# ───────────────────────── 构建阶段 ─────────────────────────
# 关键点：在镜像内编译，不依赖宿主机先 pnpm build。
# 旧写法 FROM node:latest + COPY dist，等于把「可复现构建」交给了用户的本地环境。
FROM node:22-alpine AS builder

RUN corepack enable && corepack prepare pnpm@11.28.12 --activate

WORKDIR /app

# 先拷清单再装依赖，命中缓存
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./
COPY patches ./patches
COPY apps/server/package.json ./apps/server/
# workspace 里存在的包都要有清单，否则 frozen-lockfile 会判定锁文件不同步
COPY apps/admin/package.json ./apps/admin/
COPY packages/shared/package.json ./packages/shared/

RUN pnpm install --frozen-lockfile --filter server...

COPY apps/server ./apps/server
RUN pnpm --filter server run build

# ───────────────────────── 运行阶段 ─────────────────────────
FROM node:22-alpine AS runner

ENV NODE_ENV=production

RUN corepack enable && corepack prepare pnpm@11.28.12 --activate

WORKDIR /app

COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./
COPY patches ./patches
COPY apps/server/package.json ./apps/server/
COPY apps/admin/package.json ./apps/admin/
COPY packages/shared/package.json ./packages/shared/

RUN pnpm install --frozen-lockfile --prod --filter server... \
    && pnpm store prune

COPY --from=builder /app/apps/server/dist ./apps/server/dist
COPY docker/entrypoint.sh /usr/local/bin/entrypoint.sh

# 非 root 运行
RUN chmod +x /usr/local/bin/entrypoint.sh \
    && chown -R node:node /app

USER node
WORKDIR /app/apps/server

EXPOSE 3000

ENTRYPOINT ["/usr/local/bin/entrypoint.sh"]
CMD ["node", "dist/main.js"]
