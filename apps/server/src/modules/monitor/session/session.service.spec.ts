import { NotFoundException } from '@nestjs/common';
import { SessionService } from './session.service';

function createService() {
  const db = {
    query: {
      sysSession: { findFirst: jest.fn(), findMany: jest.fn() },
    },
    insert: jest.fn(),
    update: jest.fn(),
  };
  db.insert.mockReturnValue({
    values: jest.fn().mockReturnValue({
      returning: jest.fn(),
    }),
  });
  db.update.mockImplementation(() => ({
    set: jest.fn().mockReturnValue({
      where: jest.fn().mockResolvedValue(undefined),
    }),
  }));

  const cacheService = {
    get: jest.fn(),
    set: jest.fn().mockResolvedValue(undefined),
    del: jest.fn().mockResolvedValue(undefined),
  };
  const logger = { info: jest.fn(), warn: jest.fn(), error: jest.fn() };
  const loggerService = { child: jest.fn(() => logger) };

  const service = new SessionService(
    { db } as any,
    cacheService as any,
    loggerService as any,
  );
  return { service, db, cacheService, logger };
}

describe('SessionService', () => {
  describe('create', () => {
    it('创建会话前先踢掉该用户旧会话，并写入数据库与缓存', async () => {
      const { service, db, cacheService } = createService();
      db.query.sysSession.findMany.mockResolvedValue([
        { id: 'old-1', sid: 'old-sid' },
      ]);
      const now = new Date();
      const session = {
        id: 's1',
        sid: 'sid-1',
        userId: 'u1',
        loginAt: now,
        lastActiveAt: now,
      };
      db.insert.mockReturnValue({
        values: jest.fn().mockReturnValue({
          returning: jest.fn().mockResolvedValue([session]),
        }),
      });

      const result = await service.create({
        userId: 'u1',
        userType: 'admin',
        ip: '127.0.0.1',
        userAgent:
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0 Safari/537.36',
        singleSession: true,
      });

      expect(db.query.sysSession.findMany).toHaveBeenCalled();
      expect(cacheService.del).toHaveBeenCalledWith('session:old-sid');
      expect(db.update).toHaveBeenCalled();
      expect(cacheService.set).toHaveBeenCalledWith(
        expect.stringMatching(/^session:/),
        expect.any(String),
        7 * 24 * 3600,
      );
      expect(result).toBe(session);
    });

    it('默认多端在线：不踢旧会话', async () => {
      const { service, db, cacheService } = createService();
      db.query.sysSession.findMany.mockResolvedValue([
        { id: 'old-1', sid: 'old-sid' },
      ]);
      const now = new Date();
      db.insert.mockReturnValue({
        values: jest.fn().mockReturnValue({
          returning: jest
            .fn()
            .mockResolvedValue([
              { id: 's2', sid: 'sid-2', userId: 'u1', loginAt: now, lastActiveAt: now },
            ]),
        }),
      });

      await service.create({ userId: 'u1', userType: 'member' });

      expect(db.query.sysSession.findMany).not.toHaveBeenCalled();
      expect(cacheService.del).not.toHaveBeenCalledWith('session:old-sid');
    });

    it('没有 UA 时浏览器/系统字段留空', async () => {
      const { service, db } = createService();
      db.query.sysSession.findMany.mockResolvedValue([]);
      const now = new Date();
      const session = {
        id: 's1',
        sid: 'sid-2',
        userId: 'u1',
        loginAt: now,
        lastActiveAt: now,
      };
      db.insert.mockReturnValue({
        values: jest.fn().mockReturnValue({
          returning: jest.fn().mockResolvedValue([session]),
        }),
      });

      await service.create({ userId: 'u1', userType: 'member' });

      const values = db.insert.mock.results[0].value.values.mock.calls[0][0];
      expect(values).toMatchObject({
        browser: null,
        os: null,
        device: null,
        platform: null,
      });
    });
  });

  describe('validate', () => {
    it('缓存不存在时返回 null', async () => {
      const { service, cacheService } = createService();
      cacheService.get.mockResolvedValue(null);

      await expect(service.validate('sid')).resolves.toBeNull();
    });

    it('有效会话刷新活跃时间并返回用户信息', async () => {
      const { service, cacheService, db } = createService();
      cacheService.get.mockResolvedValue(
        JSON.stringify({ sid: 'sid', userId: 'u1', userType: 'admin' }),
      );

      await expect(service.validate('sid')).resolves.toEqual({
        userId: 'u1',
        userType: 'admin',
      });
      expect(cacheService.set).toHaveBeenCalledWith(
        'session:sid',
        expect.stringContaining('lastActiveAt'),
        7 * 24 * 3600,
      );
      expect(db.update).toHaveBeenCalled();
    });

    it('缓存内容损坏时返回 null', async () => {
      const { service, cacheService } = createService();
      cacheService.get.mockResolvedValue('not-json');

      await expect(service.validate('sid')).resolves.toBeNull();
    });
  });

  describe('forceLogout / logout', () => {
    it('会话不存在时抛 404', async () => {
      const { service, db } = createService();
      db.query.sysSession.findFirst.mockResolvedValue(null);

      await expect(service.forceLogout('missing')).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });

    it('强制下线删除缓存并写登出时间', async () => {
      const { service, db, cacheService } = createService();
      db.query.sysSession.findFirst.mockResolvedValue({ sid: 'sid-1' });

      await expect(service.forceLogout('s1')).resolves.toEqual({
        success: true,
      });
      expect(cacheService.del).toHaveBeenCalledWith('session:sid-1');
      expect(db.update).toHaveBeenCalled();
    });

    it('logout 找不到会话时静默返回', async () => {
      const { service, db, cacheService } = createService();
      db.query.sysSession.findFirst.mockResolvedValue(null);

      await expect(service.logout('sid')).resolves.toBeUndefined();
      expect(cacheService.del).not.toHaveBeenCalled();
    });

    it('logout 清缓存并标记登出', async () => {
      const { service, db, cacheService } = createService();
      db.query.sysSession.findFirst.mockResolvedValue({ sid: 'sid-1' });

      await service.logout('sid-1');

      expect(cacheService.del).toHaveBeenCalledWith('session:sid-1');
      expect(db.update).toHaveBeenCalled();
    });
  });

  describe('invalidateUserSessions', () => {
    it('没有活跃会话时不更新任何数据', async () => {
      const { service, db, cacheService, logger } = createService();
      db.query.sysSession.findMany.mockResolvedValue([]);

      await service.invalidateUserSessions('u1');

      expect(cacheService.del).not.toHaveBeenCalled();
      expect(db.update).not.toHaveBeenCalled();
      expect(logger.info).not.toHaveBeenCalled();
    });

    it('批量清掉活跃会话的缓存并写登出时间', async () => {
      const { service, db, cacheService, logger } = createService();
      db.query.sysSession.findMany.mockResolvedValue([
        { id: 's1', sid: 'sid-1' },
        { id: 's2', sid: 'sid-2' },
      ]);

      await service.invalidateUserSessions('u1');

      expect(cacheService.del).toHaveBeenCalledWith('session:sid-1');
      expect(cacheService.del).toHaveBeenCalledWith('session:sid-2');
      expect(db.update).toHaveBeenCalledTimes(2);
      expect(logger.info).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'InvalidateOldSessions',
          data: expect.objectContaining({ count: 2 }),
        }),
      );
    });
  });

  describe('findAll', () => {
    it('按用户类型/IP 过滤、标注在线状态并分页', async () => {
      const { service, db, cacheService } = createService();
      db.query.sysSession.findMany.mockResolvedValue([
        { id: 's1', sid: 'sid-1' },
        { id: 's2', sid: 'sid-2' },
        { id: 's3', sid: 'sid-3' },
      ]);
      cacheService.get
        .mockResolvedValueOnce('{}')
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce('{}');

      const result = await service.findAll({
        page: 1,
        pageSize: 2,
        userType: 'admin',
        ip: '127',
      });

      expect(result.total).toBe(3);
      expect(result.list).toEqual([
        { id: 's1', sid: 'sid-1', online: true },
        { id: 's2', sid: 'sid-2', online: false },
      ]);
    });
  });
});
