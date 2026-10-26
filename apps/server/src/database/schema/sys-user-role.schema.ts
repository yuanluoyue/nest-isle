import { pgTable, uuid, index, uniqueIndex } from 'drizzle-orm/pg-core';

export const sysUserRole = pgTable(
  'sys_user_role',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id'),
    roleId: uuid('role_id'),
  },
  (t) => [
    // 同一用户不能重复绑定同一角色
    uniqueIndex('uniq_sys_user_role').on(t.userId, t.roleId),
    // 按角色反查用户（角色详情页成员列表）
    index('idx_sys_user_role_role_id').on(t.roleId),
  ],
);
