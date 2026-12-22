import { PermissionService } from './permission.service';

function createService() {
  const db = {
    query: {
      sysUserRole: { findMany: jest.fn() },
      sysRoleMenu: { findMany: jest.fn() },
      sysMenu: { findMany: jest.fn() },
    },
  };
  const service = new PermissionService({ db } as any);
  return { service, db };
}

describe('PermissionService', () => {
  it('用户没有角色时返回空权限', async () => {
    const { service, db } = createService();
    db.query.sysUserRole.findMany.mockResolvedValue([]);

    await expect(service.getPermissions('u1')).resolves.toEqual([]);
    expect(db.query.sysRoleMenu.findMany).not.toHaveBeenCalled();
  });

  it('多个角色的菜单 id 去重后再查菜单权限', async () => {
    const { service, db } = createService();
    db.query.sysUserRole.findMany.mockResolvedValue([
      { roleId: 'r1' },
      { roleId: 'r2' },
      { roleId: null },
    ]);
    db.query.sysRoleMenu.findMany.mockResolvedValue([
      { menuId: 'm1' },
      { menuId: 'm1' },
      { menuId: 'm2' },
      { menuId: null },
    ]);
    db.query.sysMenu.findMany.mockResolvedValue([
      { permission: 'system:user:list' },
      { permission: null },
      { permission: 'system:user:create' },
    ]);

    await expect(service.getPermissions('u1')).resolves.toEqual([
      'system:user:list',
      'system:user:create',
    ]);
  });

  it('角色没有任何菜单时返回空权限', async () => {
    const { service, db } = createService();
    db.query.sysUserRole.findMany.mockResolvedValue([{ roleId: 'r1' }]);
    db.query.sysRoleMenu.findMany.mockResolvedValue([]);

    await expect(service.getPermissions('u1')).resolves.toEqual([]);
    expect(db.query.sysMenu.findMany).not.toHaveBeenCalled();
  });
});
