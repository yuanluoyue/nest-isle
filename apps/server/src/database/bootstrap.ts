import configuration from '../config/configuration';
import { runMigrations } from './migrate';

export type BootstrapLogger = (message: string) => void;

/**
 * 启动期数据库准备：迁移（可选）+ 种子（可选）。
 *
 * 由 RUN_MIGRATIONS / RUN_SEED 控制，默认关闭 —— 本地开发仍可手动执行，
 * 容器编排打开这两个开关后，`docker compose up` 一条命令就能得到一个可登录的实例。
 */
export async function bootstrapDatabase(
  onLog: BootstrapLogger = () => undefined,
): Promise<void> {
  const { bootstrap } = configuration();

  if (bootstrap.runMigrations) {
    await runMigrations(onLog);
  }

  if (bootstrap.runSeed) {
    // CJS 运行时按需加载：关掉种子时不解析 30KB 的种子脚本
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { seed } = require('./seeds/admin.seed') as {
      seed: () => Promise<void>;
    };
    await seed();
    onLog('Seed data applied');
  }
}
