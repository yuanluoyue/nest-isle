import { pgTable, uuid, index, uniqueIndex } from 'drizzle-orm/pg-core';

export const sysRoleMenu = pgTable(
  'sys_role_menu',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    roleId: uuid('role_id'),
    menuId: uuid('menu_id'),
  },
  (t) => [
    uniqueIndex('uniq_sys_role_menu').on(t.roleId, t.menuId),
    index('idx_sys_role_menu_menu_id').on(t.menuId),
  ],
);
