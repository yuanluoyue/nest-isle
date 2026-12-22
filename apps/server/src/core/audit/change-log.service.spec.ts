import { ChangeLogService } from './change-log.service';
import { runWithContext } from '../observability/context/async-context';

function createService() {
  const db = {
    query: { sysUser: { findFirst: jest.fn() } },
    insert: jest.fn(),
  };
  db.insert.mockReturnValue({
    values: jest.fn().mockResolvedValue(undefined),
  });
  const logger = { info: jest.fn(), warn: jest.fn(), error: jest.fn() };
  const loggerService = { child: jest.fn(() => logger) };
  const service = new ChangeLogService({ db } as any, loggerService as any);
  return { service, db, logger };
}

describe('ChangeLogService', () => {
  it('前后都没有数据时不写账本', async () => {
    const { service, db } = createService();

    await service.record({
      tableName: 'sys_user',
      recordId: 'u1',
      action: 'update',
    });

    expect(db.insert).not.toHaveBeenCalled();
  });

  it('create 只记录提供字段中的非空值，密码打码，忽略更新时间等字段', async () => {
    const { service, db } = createService();

    await service.record({
      tableName: 'sys_user',
      recordId: 'u1',
      recordLabel: 'alice',
      action: 'create',
      after: {
        username: 'alice',
        password: hashPlaceholder(),
        remark: null,
        updatedAt: new Date(),
      },
      fields: [
        { key: 'username', label: '用户名' },
        { key: 'password', label: '密码' },
        { key: 'remark', label: '备注' },
      ],
    });

    expect(db.insert).toHaveBeenCalled();
    const values = db.insert.mock.results[0].value.values.mock.calls[0][0];
    expect(values.changes).toEqual([
      { field: 'username', label: '用户名', before: null, after: 'alice' },
      { field: 'password', label: '密码', before: null, after: '***' },
    ]);
    expect(values).toMatchObject({
      tableName: 'sys_user',
      recordId: 'u1',
      recordLabel: 'alice',
      action: 'create',
      operatorId: null,
      operatorName: null,
    });
  });

  it('update 只记录实际变化的字段，日期转 ISO 字符串，密码打码', async () => {
    const { service, db } = createService();
    const before = {
      nickname: '旧昵称',
      email: 'a@b.com',
      password: 'old-hash',
      features: ['a'],
      updatedAt: new Date('2026-01-01'),
    };
    const after = {
      nickname: '新昵称',
      email: 'a@b.com',
      password: 'new-hash',
      features: ['a', 'b'],
      updatedAt: new Date('2026-01-02'),
    };

    await service.record({
      tableName: 'sys_user',
      recordId: 'u1',
      action: 'update',
      before,
      after,
      fields: [
        { key: 'nickname', label: '昵称' },
        { key: 'email', label: '邮箱' },
        { key: 'password', label: '密码' },
        { key: 'features', label: '功能点' },
      ],
    });

    const values = db.insert.mock.results[0].value.values.mock.calls[0][0];
    expect(values.changes).toEqual([
      { field: 'nickname', label: '昵称', before: '旧昵称', after: '新昵称' },
      { field: 'password', label: '密码', before: '***', after: '***' },
      { field: 'features', label: '功能点', before: ['a'], after: ['a', 'b'] },
    ]);
  });

  it('update 没有任何字段变化时不写账本', async () => {
    const { service, db } = createService();

    await service.record({
      tableName: 'sys_user',
      recordId: 'u1',
      action: 'update',
      before: { nickname: '同名', features: ['a'] },
      after: { nickname: '同名', features: ['a'] },
    });

    expect(db.insert).not.toHaveBeenCalled();
  });

  it('delete 把字段记录为改前值', async () => {
    const { service, db } = createService();

    await service.record({
      tableName: 'sys_user',
      recordId: 'u1',
      action: 'delete',
      before: { username: 'alice', deletedAt: new Date() },
    });

    const values = db.insert.mock.results[0].value.values.mock.calls[0][0];
    expect(values.changes).toEqual([
      { field: 'username', label: undefined, before: 'alice', after: null },
    ]);
  });

  it('在请求上下文中自动记录操作人与 IP，并查询操作人名称', async () => {
    const { service, db } = createService();
    db.query.sysUser.findFirst.mockResolvedValue({
      username: 'admin',
      nickname: '超级管理员',
    });

    await runWithContext(
      {
        traceId: '0'.repeat(32),
        spanId: '0'.repeat(16),
        requestId: 'req-1',
        userId: 'op-1',
        ip: '10.0.0.1',
      },
      () =>
        service.record({
          tableName: 'sys_plan',
          recordId: 'p1',
          action: 'update',
          before: { name: '旧' },
          after: { name: '新' },
          remark: '改价',
        }),
    );

    const values = db.insert.mock.results[0].value.values.mock.calls[0][0];
    expect(values).toMatchObject({
      operatorId: 'op-1',
      operatorName: '超级管理员',
      ip: '10.0.0.1',
      remark: '改价',
    });
  });

  it('写库失败只记录错误日志，不向业务抛错', async () => {
    const { service, db, logger } = createService();
    db.insert.mockReturnValue({
      values: jest.fn().mockRejectedValue(new Error('db down')),
    });

    await expect(
      service.record({
        tableName: 'sys_user',
        recordId: 'u1',
        action: 'create',
        after: { username: 'alice' },
      }),
    ).resolves.toBeUndefined();
    expect(logger.error).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'ChangeLogWriteFailed',
        data: expect.objectContaining({ error: 'db down' }),
      }),
    );
  });
});

function hashPlaceholder() {
  return '$2b$04$placeholder';
}
