import { loadEnv } from '../config/load-env';
import { seed } from './seeds/admin.seed';

/**
 * 种子 CLI：`pnpm db:seed` / 容器 entrypoint 都走这里。
 * 逻辑本身在 seeds/admin.seed.ts，幂等，可重复执行。
 */
async function main() {
  loadEnv();
  await seed();
}

main().catch((error) => {
  console.error('[seed] failed:', error);
  process.exit(1);
});
