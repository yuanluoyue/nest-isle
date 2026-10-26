import { pgTable, uuid, index, uniqueIndex } from 'drizzle-orm/pg-core';

/**
 * 角色的「自定义数据范围」。
 * 只有 sys_role.data_scope = 2 时才读这张表，其余档位由部门树推导。
 */
export const sysRoleDept = pgTable(
  'sys_role_dept',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    roleId: uuid('role_id'),
    deptId: uuid('dept_id'),
  },
  (t) => [
    uniqueIndex('uniq_sys_role_dept').on(t.roleId, t.deptId),
    index('idx_sys_role_dept_dept_id').on(t.deptId),
  ],
);
