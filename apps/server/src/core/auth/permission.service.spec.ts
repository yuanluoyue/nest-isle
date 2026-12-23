import { PermissionService } from './permission.service';

function createCache() {
  const store = new Map<string, string>();
  return {
    get: jest.fn(async (key: string) => store.get(key) ?? null),
    set: jest.fn(async (key: string, value: string) => {
      store.set(key, value);
    }),
    store,
  };
}

function createService() {
  const db = {
    query: {
      sysUserRole: { findMany: jest.fn() },
      sysRole: { findMany: jest.fn() },
      sysRoleMenu: { findMany: jest.fn() },
      sysMenu: { findMany: jest.fn() },
    },
  };
  const cache = createCache();
  const service = new PermissionService({ db } as any, cache as any);
  return { service, db, cache };
}

describe('PermissionService', () => {
  it('用户没有角色时返回空权限', async () => {
    const { service, db } = createService();
    db.query.sysUserRole.findMany.mockResolvedValue([]);

    await expect(service.getPermissions('u1')).resolves.toEqual([]);
    expect(db.query.sysRole.findMany).not.toHaveBeenCalled();
    expect(db.query.sysRoleMenu.findMany).not.toHaveBeenCalled();
  });

  it('多个角色的菜单 id 去重后再查菜单权限', async () => {
    const { service, db } = createService();
    db.query.sysUserRole.findMany.mockResolvedValue([
      { roleId: 'r1' },
      { roleId: 'r2' },
      { roleId: null },
    ]);
    db.query.sysRole.findMany.mockResolvedValue([{ id: 'r1' }, { id: 'r2' }]);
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
    db.query.sysRole.findMany.mockResolvedValue([{ id: 'r1' }]);
    db.query.sysRoleMenu.findMany.mockResolvedValue([]);

    await expect(service.getPermissions('u1')).resolves.toEqual([]);
    expect(db.query.sysMenu.findMany).not.toHaveBeenCalled();
  });

  it('停用或删除的角色不授予权限', async () => {
    const { service, db } = createService();
    db.query.sysUserRole.findMany.mockResolvedValue([{ roleId: 'r1' }]);
    db.query.sysRole.findMany.mockResolvedValue([]);

    await expect(service.getPermissions('u1')).resolves.toEqual([]);
    expect(db.query.sysRoleMenu.findMany).not.toHaveBeenCalled();
  });

  it('第二次查询命中缓存，不再查库', async () => {
    const { service, db, cache } = createService();
    db.query.sysUserRole.findMany.mockResolvedValue([{ roleId: 'r1' }]);
    db.query.sysRole.findMany.mockResolvedValue([{ id: 'r1' }]);
    db.query.sysRoleMenu.findMany.mockResolvedValue([{ menuId: 'm1' }]);
    db.query.sysMenu.findMany.mockResolvedValue([
      { permission: 'system:user:list' },
    ]);

    await service.getPermissions('u1');
    await service.getPermissions('u1');

    expect(db.query.sysUserRole.findMany).toHaveBeenCalledTimes(1);
    expect(cache.set).toHaveBeenCalledTimes(1);
  });

  it('invalidateAll 后旧缓存失效，重新查库', async () => {
    const { service, db } = createService();
    db.query.sysUserRole.findMany.mockResolvedValue([{ roleId: 'r1' }]);
    db.query.sysRole.findMany.mockResolvedValue([{ id: 'r1' }]);
    db.query.sysRoleMenu.findMany.mockResolvedValue([{ menuId: 'm1' }]);
    db.query.sysMenu.findMany.mockResolvedValue([
      { permission: 'system:user:list' },
    ]);

    await service.getPermissions('u1');
    await service.invalidateAll();
    await service.getPermissions('u1');

    expect(db.query.sysUserRole.findMany).toHaveBeenCalledTimes(2);
  });
});
