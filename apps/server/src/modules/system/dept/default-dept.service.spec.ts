import { DefaultDeptService } from './default-dept.service';

function createService() {
  const db = {
    query: { sysDept: { findFirst: jest.fn() } },
    insert: jest.fn(),
  };
  const cache = {
    get: jest.fn().mockResolvedValue(null),
    set: jest.fn().mockResolvedValue(undefined),
    del: jest.fn().mockResolvedValue(undefined),
  };
  const logger = { info: jest.fn(), warn: jest.fn(), error: jest.fn() };
  const loggerService = { child: jest.fn(() => logger) };
  const service = new DefaultDeptService(
    { db } as any,
    cache as any,
    loggerService as any,
  );
  return { service, db, cache, logger };
}

describe('DefaultDeptService', () => {
  it('命中缓存时直接返回默认部门 id', async () => {
    const { service, db, cache } = createService();
    cache.get.mockResolvedValue('dept-cached');

    await expect(service.getId()).resolves.toBe('dept-cached');
    expect(db.query.sysDept.findFirst).not.toHaveBeenCalled();
  });

  it('缓存读取失败时回退查库', async () => {
    const { service, db, cache } = createService();
    cache.get.mockRejectedValue(new Error('redis down'));
    db.query.sysDept.findFirst.mockResolvedValue({ id: 'dept-db' });

    await expect(service.getId()).resolves.toBe('dept-db');
    expect(cache.set).toHaveBeenCalledWith(
      'org:default-dept-id',
      'dept-db',
      3600,
    );
  });

  it('部门不存在时自动补建并缓存', async () => {
    const { service, db, cache, logger } = createService();
    cache.get.mockResolvedValue(null);
    db.query.sysDept.findFirst.mockResolvedValue(null);
    db.insert.mockReturnValue({
      values: jest.fn().mockReturnValue({
        returning: jest.fn().mockResolvedValue([{ id: 'dept-created' }]),
      }),
    });

    await expect(service.getId()).resolves.toBe('dept-created');
    expect(logger.info).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'DefaultDeptCreated' }),
    );
    expect(cache.set).toHaveBeenCalledWith(
      'org:default-dept-id',
      'dept-created',
      3600,
    );
  });

  it('并发补建冲突时回查已创建的部门', async () => {
    const { service, db } = createService();
    db.query.sysDept.findFirst
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ id: 'dept-concurrent' });
    db.insert.mockReturnValue({
      values: jest.fn().mockReturnValue({
        returning: jest.fn().mockRejectedValue(new Error('unique violation')),
      }),
    });

    await expect(service.getId()).resolves.toBe('dept-concurrent');
  });

  it('补建也失败时 getId 抛错，tryGetId 返回 null 并告警', async () => {
    const { service, db, logger } = createService();
    db.query.sysDept.findFirst.mockResolvedValue(null);
    db.insert.mockReturnValue({
      values: jest.fn().mockReturnValue({
        returning: jest.fn().mockRejectedValue(new Error('write failed')),
      }),
    });

    await expect(service.getId()).rejects.toThrow('write failed');
    await expect(service.tryGetId()).resolves.toBeNull();
    expect(logger.warn).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'DefaultDeptUnavailable' }),
    );
  });

  it('invalidate 删除缓存（删除失败也静默处理）', async () => {
    const { service, cache } = createService();
    cache.del.mockRejectedValueOnce(new Error('redis down'));

    await expect(service.invalidate()).resolves.toBeUndefined();
    expect(cache.del).toHaveBeenCalledWith('org:default-dept-id');
  });
});
