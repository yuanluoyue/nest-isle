import {
  pgTable,
  uuid,
  varchar,
  timestamp,
  integer,
  text,
  index,
} from 'drizzle-orm/pg-core';

export const sysOperateLog = pgTable(
  'sys_operate_log',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id'),
    module: varchar('module', { length: 50 }),
    description: varchar('description', { length: 200 }),
    method: varchar('method', { length: 50 }),
    url: varchar('url', { length: 500 }),
    ip: varchar('ip', { length: 50 }),
    status: integer('status').default(0),
    request: text('request'),
    response: text('response'),
    createdAt: timestamp('created_at').defaultNow(),
  },
  (t) => [
    // 日志表只增不减，翻页永远带 order by created_at desc
    index('idx_sys_operate_log_created_at').on(t.createdAt),
    index('idx_sys_operate_log_user_id').on(t.userId),
  ],
);
