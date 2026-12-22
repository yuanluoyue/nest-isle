import { DataScopeService, DataScopeLevel } from './data-scope.service';

function createService() {
  const db = {
    query: {
      sysUserRole: { findMany: jest.fn() },
      sysUser: { findFirst: jest.fn() },
    },
    select: jest.fn(),
    execute: jest.fn(),
  };
  const databaseService = { db } as any;
  const service = new DataScopeService(databaseService);
  return { service, db };
}

function mockRoleDeptSelect(deptIds: (string | null)[]) {
  return {
    from: () => ({
      where: () => Promise.resolve(deptIds.map((deptId) => ({ deptId }))),
    }),
  };
}

describe('DataScopeService', () => {
  describe('resolve', () => {
    it('没有任何角色时收敛到仅本人', async () => {
      const { service, db } = createService();
      db.query.sysUserRole.findMany.mockResolvedValue([]);

      await expect(service.resolve('u1')).resolves.toEqual({
        kind: 'self',
        deptIds: [],
      });
      expect(db.query.sysUser.findFirst).not.toHaveBeenCalled();
    });

    it('过滤掉已删除/已禁用的角色，等于无角色', async () => {
      const { service, db } = createService();
      db.query.sysUserRole.findMany.mockResolvedValue([
        { role: { id: 'r1', dataScope: 1, status: 1 } },
        { role: { id: 'r2', dataScope: 1, status: 0, deletedAt: new Date() } },
        { role: null },
      ]);

      await expect(service.resolve('u1')).resolves.toEqual({
        kind: 'self',
        deptIds: [],
      });
    });

    it('任一角色为全部数据时直接放开，不再查部门', async () => {
      const { service, db } = createService();
      db.query.sysUserRole.findMany.mockResolvedValue([
        { role: { id: 'r1', dataScope: DataScopeLevel.SELF, status: 0 } },
        { role: { id: 'r2', dataScope: DataScopeLevel.ALL, status: 0 } },
      ]);

      await expect(service.resolve('u1')).resolves.toEqual({
        kind: 'all',
        deptIds: [],
      });
      expect(db.query.sysUser.findFirst).not.toHaveBeenCalled();
      expect(db.execute).not.toHaveBeenCalled();
    });

    it('自定义范围取角色配置的部门并去重、忽略空值', async () => {
      const { service, db } = createService();
      db.query.sysUserRole.findMany.mockResolvedValue([
        { role: { id: 'r1', dataScope: DataScopeLevel.CUSTOM, status: 0 } },
      ]);
      db.query.sysUser.findFirst.mockResolvedValue({ deptId: 'd0' });
      db.select.mockReturnValue(mockRoleDeptSelect(['d1', 'd2', 'd1', null]));

      await expect(service.resolve('u1')).resolves.toEqual({
        kind: 'dept',
        deptIds: ['d1', 'd2'],
      });
      expect(db.execute).not.toHaveBeenCalled();
    });

    it('本部门范围取用户自己的部门', async () => {
      const { service, db } = createService();
      db.query.sysUserRole.findMany.mockResolvedValue([
        { role: { id: 'r1', dataScope: DataScopeLevel.DEPT, status: 0 } },
      ]);
      db.query.sysUser.findFirst.mockResolvedValue({ deptId: 'd-own' });

      await expect(service.resolve('u1')).resolves.toEqual({
        kind: 'dept',
        deptIds: ['d-own'],
      });
    });

    it('本部门及以下通过递归子树展开', async () => {
      const { service, db } = createService();
      db.query.sysUserRole.findMany.mockResolvedValue([
        {
          role: {
            id: 'r1',
            dataScope: DataScopeLevel.DEPT_AND_CHILD,
            status: 0,
          },
        },
      ]);
      db.query.sysUser.findFirst.mockResolvedValue({ deptId: 'd1' });
      db.execute.mockResolvedValue([{ id: 'd1' }, { id: 'd2' }, { id: 'd3' }]);

      await expect(service.resolve('u1')).resolves.toEqual({
        kind: 'dept',
        deptIds: ['d1', 'd2', 'd3'],
      });
    });

    it('多角色取并集：本部门 + 自定义部门', async () => {
      const { service, db } = createService();
      db.query.sysUserRole.findMany.mockResolvedValue([
        { role: { id: 'r1', dataScope: DataScopeLevel.DEPT, status: 0 } },
        { role: { id: 'r2', dataScope: DataScopeLevel.CUSTOM, status: 0 } },
      ]);
      db.query.sysUser.findFirst.mockResolvedValue({ deptId: 'd-own' });
      db.select.mockReturnValue(mockRoleDeptSelect(['d-x', 'd-own']));

      await expect(service.resolve('u1')).resolves.toEqual({
        kind: 'dept',
        deptIds: ['d-own', 'd-x'],
      });
    });

    it('只有仅本人角色时返回 self', async () => {
      const { service, db } = createService();
      db.query.sysUserRole.findMany.mockResolvedValue([
        { role: { id: 'r1', dataScope: DataScopeLevel.SELF, status: 0 } },
      ]);
      db.query.sysUser.findFirst.mockResolvedValue({ deptId: 'd-own' });

      await expect(service.resolve('u1')).resolves.toEqual({
        kind: 'self',
        deptIds: [],
      });
    });

    it('自定义范围没有选任何部门时收敛到 self', async () => {
      const { service, db } = createService();
      db.query.sysUserRole.findMany.mockResolvedValue([
        { role: { id: 'r1', dataScope: DataScopeLevel.CUSTOM, status: 0 } },
      ]);
      db.query.sysUser.findFirst.mockResolvedValue({ deptId: null });
      db.select.mockReturnValue(mockRoleDeptSelect([]));

      await expect(service.resolve('u1')).resolves.toEqual({
        kind: 'self',
        deptIds: [],
      });
    });

    it('用户为空部门时本部门范围也收敛到 self', async () => {
      const { service, db } = createService();
      db.query.sysUserRole.findMany.mockResolvedValue([
        { role: { id: 'r1', dataScope: DataScopeLevel.DEPT, status: 0 } },
      ]);
      db.query.sysUser.findFirst.mockResolvedValue(null);

      await expect(service.resolve('u1')).resolves.toEqual({
        kind: 'self',
        deptIds: [],
      });
    });
  });

  describe('userWhere', () => {
    it('全部数据范围返回 undefined（不加限制）', async () => {
      const { service, db } = createService();
      db.query.sysUserRole.findMany.mockResolvedValue([
        { role: { id: 'r1', dataScope: DataScopeLevel.ALL, status: 0 } },
      ]);

      await expect(service.userWhere('u1')).resolves.toBeUndefined();
    });

    it('部门范围返回带部门与本人的条件', async () => {
      const { service, db } = createService();
      db.query.sysUserRole.findMany.mockResolvedValue([
        { role: { id: 'r1', dataScope: DataScopeLevel.DEPT, status: 0 } },
      ]);
      db.query.sysUser.findFirst.mockResolvedValue({ deptId: 'd1' });

      const where = await service.userWhere('u1');
      expect(where).toBeDefined();
    });

    it('仅本人范围只返回本人条件', async () => {
      const { service, db } = createService();
      db.query.sysUserRole.findMany.mockResolvedValue([
        { role: { id: 'r1', dataScope: DataScopeLevel.SELF, status: 0 } },
      ]);

      const where = await service.userWhere('u1');
      expect(where).toBeDefined();
    });
  });

  describe('deptIdWhere', () => {
    const column = {} as any;

    it('全部数据范围返回 undefined', async () => {
      const { service, db } = createService();
      db.query.sysUserRole.findMany.mockResolvedValue([
        { role: { id: 'r1', dataScope: DataScopeLevel.ALL, status: 0 } },
      ]);

      await expect(service.deptIdWhere('u1', column)).resolves.toBeUndefined();
    });

    it('部门范围返回 inArray 条件', async () => {
      const { service, db } = createService();
      db.query.sysUserRole.findMany.mockResolvedValue([
        { role: { id: 'r1', dataScope: DataScopeLevel.DEPT, status: 0 } },
      ]);
      db.query.sysUser.findFirst.mockResolvedValue({ deptId: 'd1' });

      await expect(service.deptIdWhere('u1', column)).resolves.toBeDefined();
    });

    it('仅本人范围返回恒假条件，由调用方补 userId', async () => {
      const { service, db } = createService();
      db.query.sysUserRole.findMany.mockResolvedValue([
        { role: { id: 'r1', dataScope: DataScopeLevel.SELF, status: 0 } },
      ]);

      await expect(service.deptIdWhere('u1', column)).resolves.toBeDefined();
    });
  });

  describe('deptSubtree / isDescendant', () => {
    it('deptSubtree 把查询结果映射为 id 数组', async () => {
      const { service, db } = createService();
      db.execute.mockResolvedValue([{ id: 'a' }, { id: 'b' }]);

      await expect(service.deptSubtree('root')).resolves.toEqual(['a', 'b']);
    });

    it('isDescendant 判断候选部门是否在祖先子树内', async () => {
      const { service, db } = createService();
      db.execute.mockResolvedValue([{ id: 'anc' }, { id: 'child' }]);

      await expect(service.isDescendant('child', 'anc')).resolves.toBe(true);
      await expect(service.isDescendant('other', 'anc')).resolves.toBe(false);
    });
  });
});
