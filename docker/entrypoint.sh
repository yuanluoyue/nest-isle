#!/bin/sh
set -e

# 迁移 / 种子由应用内的 bootstrapDatabase() 按 RUN_MIGRATIONS / RUN_SEED 执行，
# 这样"迁移失败就不接流量"是原子的一步，而不是 entrypoint 跑完 migration 后
# 再起一个可能起不来的进程。
#
# 这个脚本存在的意义是给一次性任务留入口：
#   docker compose run --rm server node dist/database/seed-cli.js
#   docker compose run --rm server node -e "console.log(process.env.DB_HOST)"

echo "[entrypoint] node=$(node -v) user=$(id -un) env=${NODE_ENV:-development}"
echo "[entrypoint] observability=${OBSERVABILITY:-stdout} migrations=${RUN_MIGRATIONS:-false} seed=${RUN_SEED:-false}"

exec "$@"
