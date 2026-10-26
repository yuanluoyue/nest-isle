import { pgTable, uuid, varchar, timestamp, index } from 'drizzle-orm/pg-core';
import { sysUser } from './sys-user.schema';

export const sysSearchHistory = pgTable(
  'sys_search_history',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id').references(() => sysUser.id),
    keyword: varchar('keyword', { length: 200 }),
    createdAt: timestamp('created_at').defaultNow(),
  },
  (t) => [
    // 搜索历史只查当前用户最近的 N 条
    index('idx_sys_search_history_user_created').on(t.userId, t.createdAt),
  ],
);
