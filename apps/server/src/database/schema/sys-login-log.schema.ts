import {
  pgTable,
  uuid,
  varchar,
  timestamp,
  integer,
  text,
  index,
} from 'drizzle-orm/pg-core';

export const sysLoginLog = pgTable(
  'sys_login_log',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id'),
    username: varchar('username', { length: 50 }),
    ip: varchar('ip', { length: 50 }),
    location: varchar('location', { length: 100 }),
    browser: varchar('browser', { length: 50 }),
    os: varchar('os', { length: 50 }),
    userAgent: text('user_agent'),
    status: integer('status').default(0),
    message: varchar('message', { length: 200 }),
    createdAt: timestamp('created_at').defaultNow(),
  },
  (t) => [
    index('idx_sys_login_log_created_at').on(t.createdAt),
    // 按用户名查登录历史；登录失败时 userId 为 null，只能靠 username
    index('idx_sys_login_log_username').on(t.username),
  ],
);
