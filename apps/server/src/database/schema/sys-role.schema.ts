import {
  pgTable,
  uuid,
  varchar,
  timestamp,
  integer,
  index,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { isNull } from 'drizzle-orm';

export const sysRole = pgTable(
  'sys_role',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    name: varchar('name', { length: 50 }),
    code: varchar('code', { length: 50 }),
    sort: integer('sort').default(0),
    status: integer('status').default(0),
    /**
     * 数据范围（决定这个角色能看到哪些部门的数据）：
     * 1=全部 2=自定义部门 3=本部门 4=本部门及以下 5=仅本人
     */
    dataScope: integer('data_scope').default(1).notNull(),
    remark: varchar('remark', { length: 500 }),
    /** 种子数据标记（如 role:admin）；业务自建角色留空 */
    seedKey: varchar('seed_key', { length: 100 }),
    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),
    deletedAt: timestamp('deleted_at'),
  },
  (t) => [
    // 角色 code 是鉴权标识（'admin' / 'member'），必须唯一，软删除后释放
    uniqueIndex('uniq_sys_role_code').on(t.code).where(isNull(t.deletedAt)),
    index('idx_sys_role_status_deleted').on(t.status, t.deletedAt),
  ],
);
