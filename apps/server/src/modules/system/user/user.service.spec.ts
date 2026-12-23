import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { UserService } from './user.service';
import { parseWorkbook, buildWorkbook } from '../../../common/excel/excel.util';

jest.mock('../../../common/excel/excel.util', () => ({
  parseWorkbook: jest.fn(),
  buildWorkbook: jest.fn(() => Buffer.from('xlsx')),
}));

function selectChain(rows: unknown[]) {
  const chain: any = {
    from: () => chain,
    where: () => chain,
    then: (resolve: (v: unknown) => void) => resolve(rows),
  };
  return chain;
}

const createdUser = {
  id: 'u1',
  username: 'alice',
  nickname: 'Alice',
  email: 'alice@example.com',
  phone: null,
  gender: 0,
  avatar: null,
  deptId: 'dept-default',
  status: 0,
  remark: null,
  createdAt: new Date(),
  updatedAt: new Date(),
};

function createService() {
  const db = {
    query: {
      sysUser: { findFirst: jest.fn(), findMany: jest.fn() },
      sysUserRole: { findMany: jest.fn() },
      sysDept: { findMany: jest.fn() },
    },
    select: jest.fn(),
    insert: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
  };

  db.insert.mockImplementation(() => {
    const p: any = Promise.resolve(undefined);
    p.returning = () => Promise.resolve([createdUser]);
    return { values: jest.fn().mockReturnValue(p) };
  });
  db.update.mockImplementation(() => ({
    set: jest.fn().mockReturnValue({
      where: jest.fn(() => {
        const p: any = Promise.resolve(undefined);
        p.returning = () => Promise.resolve([createdUser]);
        return p;
      }),
    }),
  }));
  db.delete.mockReturnValue({
    where: jest.fn().mockResolvedValue(undefined),
  });

  const eventService = { emitNotification: jest.fn() };
  const dataScope = {
    deptSubtree: jest.fn().mockResolvedValue([]),
    userWhere: jest.fn().mockResolvedValue(undefined),
  };
  const defaultDept = { tryGetId: jest.fn().mockResolvedValue('dept-default') };
  const changeLog = { record: jest.fn().mockResolvedValue(undefined) };
  const loginAttempt = { unlock: jest.fn().mockResolvedValue(undefined) };
  const sessionService = {
    invalidateUserSessions: jest.fn().mockResolvedValue(undefined),
  };
  const permissionService = {
    invalidateAll: jest.fn().mockResolvedValue(undefined),
  };

  const service = new UserService(
    { db } as any,
    eventService as any,
    dataScope as any,
    defaultDept as any,
    changeLog as any,
    loginAttempt as any,
    sessionService as any,
    permissionService as any,
  );

  return {
    service,
    db,
    eventService,
    dataScope,
    defaultDept,
    changeLog,
    loginAttempt,
    sessionService,
  };
}

describe('UserService', () => {
  describe('findAll', () => {
    it('批量补齐部门名与角色，避免 N+1', async () => {
      const { service, db, dataScope } = createService();
      db.query.sysUser.findMany.mockResolvedValue([
        { id: 'u1', username: 'alice', deptId: 'd1' },
        { id: 'u2', username: 'bob', deptId: null },
      ]);
      db.select
        .mockReturnValueOnce(selectChain([{ total: '2' }]))
        .mockReturnValueOnce(selectChain([{ id: 'd1', name: '研发部' }]));
      db.query.sysUserRole.findMany.mockResolvedValue([
        { userId: 'u1', role: { id: 'r1', name: '管理员', code: 'admin' } },
        { userId: 'u2', role: null },
      ]);

      const result = await service.findAll({ page: 1, pageSize: 10 }, 'op1');

      expect(dataScope.userWhere).toHaveBeenCalledWith('op1');
      expect(result.total).toBe(2);
      expect(result.list[0]).toMatchObject({
        deptName: '研发部',
        roles: [{ id: 'r1', name: '管理员', code: 'admin' }],
      });
      expect(result.list[1]).toMatchObject({ deptName: null, roles: [] });
    });

    it('按部门筛选且包含子部门时使用递归子树', async () => {
      const { service, db, dataScope } = createService();
      dataScope.deptSubtree.mockResolvedValue(['d1', 'd2']);
      db.query.sysUser.findMany.mockResolvedValue([]);
      db.select.mockReturnValueOnce(selectChain([{ total: '0' }]));

      const result = await service.findAll({
        page: 1,
        pageSize: 10,
        deptId: 'd1',
        includeChildDept: true,
      });

      expect(dataScope.deptSubtree).toHaveBeenCalledWith('d1');
      expect(result.list).toEqual([]);
      expect(db.query.sysUserRole.findMany).not.toHaveBeenCalled();
    });

    it('数据范围返回条件时叠加到查询里', async () => {
      const { service, db, dataScope } = createService();
      dataScope.userWhere.mockResolvedValue({});
      db.query.sysUser.findMany.mockResolvedValue([]);
      db.select.mockReturnValueOnce(selectChain([{ total: '0' }]));

      await service.findAll({ page: 1, pageSize: 10 }, 'op1');

      expect(dataScope.userWhere).toHaveBeenCalledWith('op1');
    });
  });

  describe('findOne', () => {
    it('用户不存在时抛 404', async () => {
      const { service, db } = createService();
      db.query.sysUser.findFirst.mockResolvedValue(null);

      await expect(service.findOne('missing')).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });

    it('返回用户及其角色列表', async () => {
      const { service, db } = createService();
      db.query.sysUser.findFirst.mockResolvedValue(createdUser);
      db.query.sysUserRole.findMany.mockResolvedValue([
        { role: { id: 'r1', name: '管理员', code: 'admin' } },
        { role: null },
      ]);

      await expect(service.findOne('u1')).resolves.toMatchObject({
        id: 'u1',
        roles: [{ id: 'r1', name: '管理员', code: 'admin' }],
      });
    });
  });

  describe('create', () => {
    it('用户名重复时抛 409', async () => {
      const { service, db } = createService();
      db.query.sysUser.findFirst.mockResolvedValue({ id: 'exists' });

      await expect(
        service.create({ username: 'alice', password: 'Passw0rd!' } as any),
      ).rejects.toBeInstanceOf(ConflictException);
    });

    it('未指定部门时落到默认部门，并强制首次登录改密', async () => {
      const { service, db, defaultDept, changeLog } = createService();
      db.query.sysUser.findFirst.mockResolvedValue(null);

      const result = await service.create({
        username: 'alice',
        password: 'Passw0rd!',
        nickname: 'Alice',
      });

      expect(defaultDept.tryGetId).toHaveBeenCalled();
      const values = db.insert.mock.results[0].value.values.mock.calls[0][0];
      expect(values).toMatchObject({
        username: 'alice',
        deptId: 'dept-default',
        status: 0,
        mustChangePassword: 1,
      });
      expect(values.password).not.toBe('Passw0rd!');
      expect(changeLog.record).toHaveBeenCalledWith(
        expect.objectContaining({
          tableName: 'sys_user',
          action: 'create',
          after: expect.objectContaining({ password: '***' }),
        }),
      );
      expect(result.id).toBe('u1');
    });
  });

  describe('update / remove', () => {
    it('更新前检查用户是否存在', async () => {
      const { service, db } = createService();
      db.query.sysUser.findFirst.mockResolvedValue(null);

      await expect(service.update('missing', {})).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });

    it('没有可更新字段时直接返回当前详情', async () => {
      const { service, db } = createService();
      db.query.sysUser.findFirst.mockResolvedValue(createdUser);
      db.query.sysUserRole.findMany.mockResolvedValue([]);

      await expect(service.update('u1', {})).resolves.toMatchObject({
        id: 'u1',
      });
      expect(db.update).not.toHaveBeenCalled();
    });

    it('更新字段并记录变更日志', async () => {
      const { service, db, changeLog } = createService();
      db.query.sysUser.findFirst.mockResolvedValue(createdUser);

      await service.update('u1', { nickname: 'New' });

      expect(db.update).toHaveBeenCalled();
      expect(changeLog.record).toHaveBeenCalledWith(
        expect.objectContaining({
          tableName: 'sys_user',
          action: 'update',
        }),
      );
    });

    it('不允许删除超级管理员 admin', async () => {
      const { service, db } = createService();
      db.query.sysUser.findFirst.mockResolvedValue({
        ...createdUser,
        username: 'admin',
      });

      await expect(service.remove('u-admin')).rejects.toBeInstanceOf(
        ForbiddenException,
      );
    });

    it('删除用户为软删除', async () => {
      const { service, db } = createService();
      db.query.sysUser.findFirst.mockResolvedValue(createdUser);

      await service.remove('u1');

      const set = db.update.mock.results[0].value.set.mock.calls[0][0];
      expect(set.deletedAt).toBeInstanceOf(Date);
    });
  });

  describe('resetPassword', () => {
    it('重置密码后强制改密、踢下线并记日志', async () => {
      const { service, db, sessionService, changeLog } = createService();
      db.query.sysUser.findFirst.mockResolvedValue(createdUser);

      await service.resetPassword('u1', { newPassword: 'NewPass123' });

      const set = db.update.mock.results[0].value.set.mock.calls[0][0];
      expect(set).toMatchObject({ mustChangePassword: 1 });
      expect(set.password).not.toBe('NewPass123');
      expect(sessionService.invalidateUserSessions).toHaveBeenCalledWith('u1');
      expect(changeLog.record).toHaveBeenCalledWith(
        expect.objectContaining({
          remark: expect.stringContaining('重置密码'),
        }),
      );
    });

    it('用户不存在时抛 404', async () => {
      const { service, db } = createService();
      db.query.sysUser.findFirst.mockResolvedValue(null);

      await expect(
        service.resetPassword('missing', { newPassword: 'NewPass123' } as any),
      ).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('assignRoles', () => {
    it('重建角色关联并发送角色变更通知', async () => {
      const { service, db, eventService } = createService();
      db.query.sysUser.findFirst.mockResolvedValue(createdUser);
      db.select.mockReturnValue(
        selectChain([{ name: '管理员' }, { name: '运营' }]),
      );
      db.query.sysUserRole.findMany.mockResolvedValue([]);

      await service.assignRoles('u1', ['r1', 'r2']);

      expect(db.delete).toHaveBeenCalled();
      expect(db.insert).toHaveBeenCalled();
      expect(eventService.emitNotification).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'role_change',
          content: '您的角色已变更为：管理员、运营',
          receiverIds: ['u1'],
        }),
      );
    });

    it('清空角色时不插入关联并提示无角色', async () => {
      const { service, db, eventService } = createService();
      db.query.sysUser.findFirst.mockResolvedValue(createdUser);
      db.query.sysUserRole.findMany.mockResolvedValue([]);

      await service.assignRoles('u1', []);

      expect(db.insert).not.toHaveBeenCalled();
      expect(eventService.emitNotification).toHaveBeenCalledWith(
        expect.objectContaining({
          content: '您的角色已变更为：无',
        }),
      );
    });
  });

  describe('batchRemove', () => {
    it('空列表直接返回', async () => {
      const { service } = createService();
      await expect(service.batchRemove([])).resolves.toEqual({
        deleted: 0,
        skipped: [],
      });
    });

    it('超过 100 条时拒绝', async () => {
      const { service } = createService();
      const ids = Array.from({ length: 101 }, (_, i) => `u${i}`);

      await expect(service.batchRemove(ids)).rejects.toBeInstanceOf(
        BadRequestException,
      );
    });

    it('不能删除当前登录账号', async () => {
      const { service } = createService();

      await expect(service.batchRemove(['u1', 'u2'], 'u1')).rejects.toThrow(
        '不能删除当前登录账号',
      );
    });

    it('跳过不存在的用户和 admin，只删除其余用户', async () => {
      const { service, db } = createService();
      db.query.sysUser.findMany.mockResolvedValue([
        { id: 'u1', username: 'alice' },
        { id: 'u-admin', username: 'admin' },
      ]);

      const result = await service.batchRemove(['u1', 'u-admin', 'missing']);

      expect(result).toEqual({
        deleted: 1,
        skipped: [
          { id: 'u-admin', label: 'admin', reason: '超级管理员不允许删除' },
          { id: 'missing', reason: '用户不存在或已删除' },
        ],
      });
      expect(db.update).toHaveBeenCalled();
    });
  });

  describe('batchUpdateStatus', () => {
    it('超过 200 条时拒绝', async () => {
      const { service } = createService();
      const ids = Array.from({ length: 201 }, (_, i) => `u${i}`);

      await expect(service.batchUpdateStatus(ids, 0)).rejects.toBeInstanceOf(
        BadRequestException,
      );
    });

    it('停用时跳过 admin 并踢下线被停用账号', async () => {
      const { service, db, sessionService } = createService();
      db.query.sysUser.findMany.mockResolvedValue([
        { id: 'u1', username: 'alice' },
        { id: 'u-admin', username: 'admin' },
      ]);

      const result = await service.batchUpdateStatus(['u1', 'u-admin'], 1);

      expect(result).toEqual({
        updated: 1,
        skipped: [
          { id: 'u-admin', label: 'admin', reason: '超级管理员不允许停用' },
        ],
      });
      expect(sessionService.invalidateUserSessions).toHaveBeenCalledWith('u1');
      expect(sessionService.invalidateUserSessions).not.toHaveBeenCalledWith(
        'u-admin',
      );
    });

    it('启用时不踢下线，也不跳过 admin', async () => {
      const { service, db, sessionService } = createService();
      db.query.sysUser.findMany.mockResolvedValue([
        { id: 'u-admin', username: 'admin' },
      ]);

      const result = await service.batchUpdateStatus(['u-admin'], 0);

      expect(result).toEqual({ updated: 1, skipped: [] });
      expect(sessionService.invalidateUserSessions).not.toHaveBeenCalled();
    });
  });

  describe('unlockLogin', () => {
    it('用户不存在时抛 404', async () => {
      const { service, db } = createService();
      db.query.sysUser.findFirst.mockResolvedValue(null);

      await expect(service.unlockLogin('missing')).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });

    it('按用户名解除登录锁定', async () => {
      const { service, db, loginAttempt } = createService();
      db.query.sysUser.findFirst.mockResolvedValue({ username: 'alice' });

      await expect(service.unlockLogin('u1')).resolves.toEqual({
        unlocked: true,
      });
      expect(loginAttempt.unlock).toHaveBeenCalledWith('alice');
    });
  });

  describe('importUsers', () => {
    beforeEach(() => {
      (parseWorkbook as jest.Mock).mockReset();
    });

    it('文件没有数据行时抛 400', async () => {
      const { service } = createService();
      (parseWorkbook as jest.Mock).mockResolvedValue({ rows: [] });

      await expect(
        service.importUsers(Buffer.from('x')),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('超过 1000 行时抛 400', async () => {
      const { service } = createService();
      (parseWorkbook as jest.Mock).mockResolvedValue({
        rows: Array.from({ length: 1001 }, () => ({})),
      });

      await expect(service.importUsers(Buffer.from('x'))).rejects.toThrow(
        '单次最多导入 1000 行',
      );
    });

    it('逐行校验并收集错误，试运行不写库', async () => {
      const { service, db } = createService();
      db.query.sysDept.findMany.mockResolvedValue([
        { id: 'd1', name: '研发部' },
      ]);
      db.select.mockReturnValue(selectChain([{ username: 'taken' }]));
      (parseWorkbook as jest.Mock).mockResolvedValue({
        rows: [
          { 用户名: '', 密码: 'x' },
          { 用户名: 'ab', 密码: 'x' },
          { 用户名: 'taken', 密码: 'Passw0rd!' },
          { 用户名: 'nopass', 密码: '' },
          { 用户名: 'weakpwd', 密码: '123' },
          {
            用户名: 'badmail',
            密码: 'Passw0rd!',
            邮箱: 'not-an-email',
          },
          {
            用户名: 'baddept',
            密码: 'Passw0rd!',
            部门: '不存在',
          },
          {
            用户名: 'okuser',
            密码: 'Passw0rd!',
            昵称: '',
            性别: '女',
            部门: '研发部',
            状态: '停用',
          },
          { 用户名: 'okuser', 密码: 'Passw0rd!' },
        ],
      });

      const result = await service.importUsers(Buffer.from('x'), {
        dryRun: true,
      });

      expect(result.total).toBe(9);
      expect(result.dryRun).toBe(true);
      expect(result.created).toBe(1);
      expect(result.failed).toBe(8);
      expect(result.errors.map((e) => e.row)).toEqual([
        2, 3, 4, 5, 6, 7, 8, 10,
      ]);
      expect(result.errors[0].message).toBe('用户名不能为空');
      expect(result.errors.find((e) => e.row === 7)?.message).toBe(
        '邮箱格式不正确',
      );
      expect(result.errors.find((e) => e.row === 8)?.message).toBe(
        '部门「不存在」不存在',
      );
      expect(result.errors.find((e) => e.row === 10)?.message).toContain(
        '在文件里重复',
      );
      expect(db.insert).not.toHaveBeenCalled();
    });

    it('非试运行时写入合法行并落到默认部门', async () => {
      const { service, db } = createService();
      db.query.sysDept.findMany.mockResolvedValue([]);
      db.select.mockReturnValue(selectChain([]));
      (parseWorkbook as jest.Mock).mockResolvedValue({
        rows: [
          {
            用户名: 'okuser',
            密码: 'Passw0rd!',
            昵称: '小明',
            邮箱: 'ok@example.com',
            性别: '男',
            状态: '停用',
          },
        ],
      });

      const result = await service.importUsers(Buffer.from('x'));

      expect(result).toMatchObject({ total: 1, created: 1, failed: 0 });
      const values = db.insert.mock.results[0].value.values.mock.calls[0][0];
      expect(values).toMatchObject({
        username: 'okuser',
        nickname: '小明',
        email: 'ok@example.com',
        gender: 1,
        deptId: 'dept-default',
        status: 1,
        mustChangePassword: 1,
      });
    });
  });

  describe('exportUsers / buildImportTemplate', () => {
    it('导出时补齐部门名并生成工作簿', async () => {
      const { service, db } = createService();
      db.query.sysUser.findMany.mockResolvedValue([
        { username: 'alice', deptId: 'd1', gender: 1, status: 0 },
        { username: 'bob', deptId: null, gender: 2, status: 1 },
      ]);
      db.select.mockReturnValue(selectChain([{ id: 'd1', name: '研发部' }]));

      await expect(service.exportUsers({})).resolves.toBeInstanceOf(Buffer);

      expect(buildWorkbook).toHaveBeenCalledWith(
        '用户',
        expect.any(Array),
        expect.arrayContaining([
          expect.objectContaining({ username: 'alice', deptName: '研发部' }),
          expect.objectContaining({ username: 'bob', deptName: '' }),
        ]),
      );
    });

    it('导入模板生成成功', async () => {
      const { service } = createService();

      await expect(service.buildImportTemplate()).resolves.toBeInstanceOf(
        Buffer,
      );
      expect(buildWorkbook).toHaveBeenCalledWith(
        '用户导入模板',
        expect.any(Array),
        expect.arrayContaining([
          expect.objectContaining({ username: 'zhangsan' }),
        ]),
      );
    });
  });
});
