import * as path from 'path';
import { drizzle } from 'drizzle-orm/postgres-js';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import postgres from 'postgres';
import configuration from '../config/configuration';

/**
 * 程序化执行数据库迁移。
 *
 * 为什么不靠 drizzle-kit：drizzle-kit 是 devDependency，
 * 生产镜像里没有它，但容器必须能自己把表建出来。
 * 迁移 SQL 由 nest-cli 的 assets 配置拷贝进 dist，这里直接读。
 */
export async function runMigrations(
  onLog: (message: string) => void = () => undefined,
): Promise<void> {
  const db = configuration().database;
  const migrationsFolder = path.join(__dirname, 'migrations');

  const client = postgres({
    host: db.host,
    port: db.port,
    database: db.name,
    username: db.user,
    password: db.password,
    max: 1,
    onnotice: () => undefined,
  });

  try {
    await migrate(drizzle(client), { migrationsFolder });
    onLog('Database migrations applied');
  } finally {
    await client.end({ timeout: 5 });
  }
}
