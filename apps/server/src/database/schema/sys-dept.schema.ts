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

export const sysDept = pgTable(
  'sys_dept',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    parentId: uuid('parent_id'),
    /**
     * 稳定标识。默认部门靠它定位（见 app.constants.ts 的 DEFAULT_DEPT_CODE），
     * 用户可自由改部门名而不影响「新用户挂哪个部门」。
     * 手工建的部门可以不填。
     */
    code: varchar('code', { length: 50 }),
    name: varchar('name', { length: 50 }),
    sort: integer('sort').default(0),
    leader: varchar('leader', { length: 50 }),
    phone: varchar('phone', { length: 20 }),
    email: varchar('email', { length: 100 }),
    status: integer('status').default(0),
    /** 种子数据标记（如 dept:hq）；业务自建部门留空 */
    seedKey: varchar('seed_key', { length: 100 }),
    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),
    deletedAt: timestamp('deleted_at'),
  },
  (t) => [
    // 部门树按 parentId 拼装；数据权限要递归查子部门，这条索引是热路径
    index('idx_sys_dept_parent_id').on(t.parentId),
    index('idx_sys_dept_status_deleted').on(t.status, t.deletedAt),
    // 默认部门按 code 定位；软删除后允许复用 code，与 sys_user 的处理保持一致
    uniqueIndex('uniq_sys_dept_code').on(t.code).where(isNull(t.deletedAt)),
  ],
);
