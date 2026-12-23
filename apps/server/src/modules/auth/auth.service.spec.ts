import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { hashSync } from 'bcryptjs';
import { AuthService } from './auth.service';

const PASSWORD = 'Passw0rd!';
const PASSWORD_HASH = hashSync(PASSWORD, 4);

function createService() {
  const db = {
    query: {
      sysUser: { findFirst: jest.fn() },
      sysRole: { findFirst: jest.fn() },
      sysUserRole: { findMany: jest.fn() },
      sysRoleMenu: { findMany: jest.fn() },
      sysMenu: { findMany: jest.fn() },
    },
    insert: jest.fn(),
    update: jest.fn(),
  };
  db.insert.mockImplementation(() => {
    const p: any = Promise.resolve(undefined);
    p.returning = () =>
      Promise.resolve([
        {
          id: 'u-new',
          username: 'alice',
          nickname: 'alice',
          email: 'alice@example.com',
          avatar: null,
        },
      ]);
    return { values: jest.fn().mockReturnValue(p) };
  });
  db.update.mockImplementation(() => ({
    set: jest.fn().mockReturnValue({
      where: jest.fn().mockResolvedValue(undefined),
    }),
  }));

  const configValues: Record<string, unknown> = {
    'jwt.secret': 'test-secret',
    'jwt.expiresIn': '7d',
    'jwt.refreshExpiresIn': '30d',
    'auth.requireCaptcha': false,
    'auth.allowRegistration': true,
  };

  const jwtService = {
    sign: jest.fn(
      (payload: any, opts: any) => `${payload.type}:${opts.expiresIn}`,
    ),
    verify: jest.fn(),
  };
  const configService = {
    get: jest.fn((key: string, def?: unknown) =>
      key in configValues ? configValues[key] : def,
    ),
    getOrThrow: jest.fn((key: string) => {
      if (!(key in configValues)) throw new Error(`missing ${key}`);
      return configValues[key];
    }),
  };
  const databaseService = { db };
  const captchaService = { verify: jest.fn() };
  const fileService = { deleteByUrl: jest.fn().mockResolvedValue(undefined) };
  const loginLogService = { record: jest.fn().mockResolvedValue(undefined) };
  const sessionService = {
    create: jest.fn().mockResolvedValue({ sid: 'sid-1' }),
    validate: jest.fn(),
    logout: jest.fn().mockResolvedValue(undefined),
    invalidateUserSessions: jest.fn().mockResolvedValue(undefined),
  };
  const cacheService = {
    get: jest.fn(),
    set: jest.fn().mockResolvedValue(undefined),
    del: jest.fn().mockResolvedValue(undefined),
  };
  const emailService = {
    safeSend: jest.fn(async (fn: () => Promise<unknown>) => fn()),
    sendVerificationCode: jest.fn().mockResolvedValue(undefined),
    sendPasswordReset: jest.fn().mockResolvedValue(undefined),
  };
  const affiliateService = {
    bindOnRegister: jest.fn().mockResolvedValue(true),
  };
  const defaultDept = { tryGetId: jest.fn().mockResolvedValue('dept-default') };
  const loginAttempt = {
    assertNotLocked: jest.fn().mockResolvedValue(undefined),
    recordFailure: jest.fn(),
    clear: jest.fn().mockResolvedValue(undefined),
    unlock: jest.fn().mockResolvedValue(undefined),
  };
  const logger = { info: jest.fn(), warn: jest.fn(), error: jest.fn() };
  const loggerService = { child: jest.fn(() => logger) };

  const service = new AuthService(
    jwtService as any,
    configService as any,
    databaseService as any,
    captchaService as any,
    fileService as any,
    loginLogService as any,
    sessionService as any,
    cacheService as any,
    emailService as any,
    affiliateService as any,
    defaultDept as any,
    loginAttempt as any,
    loggerService as any,
  );

  return {
    service,
    db,
    configValues,
    jwtService,
    captchaService,
    fileService,
    loginLogService,
    sessionService,
    cacheService,
    emailService,
    affiliateService,
    defaultDept,
    loginAttempt,
    logger,
  };
}

const activeUser = {
  id: 'u1',
  username: 'alice',
  nickname: 'Alice',
  email: 'alice@example.com',
  avatar: null,
  password: PASSWORD_HASH,
  status: 0,
  mustChangePassword: 0,
};

describe('AuthService', () => {
  describe('login', () => {
    it('登录被锁定时直接拒绝，不查用户、不比对密码', async () => {
      const { service, loginAttempt, db } = createService();
      loginAttempt.assertNotLocked.mockRejectedValue(
        new HttpException('锁定', HttpStatus.TOO_MANY_REQUESTS),
      );

      await expect(
        service.login({ username: 'alice', password: PASSWORD }),
      ).rejects.toBeInstanceOf(HttpException);
      expect(db.query.sysUser.findFirst).not.toHaveBeenCalled();
    });

    it('开启强制验证码但未传时拒绝并记账', async () => {
      const { service, configValues, loginLogService } = createService();
      configValues['auth.requireCaptcha'] = true;

      await expect(
        service.login({ username: 'alice', password: PASSWORD }),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(loginLogService.record).toHaveBeenCalledWith(
        expect.objectContaining({ message: '验证码错误或已过期', status: 1 }),
      );
    });

    it('验证码校验失败时拒绝', async () => {
      const { service, captchaService } = createService();
      captchaService.verify.mockResolvedValue(false);

      await expect(
        service.login({
          username: 'alice',
          password: PASSWORD,
          captchaId: 'c1',
          captchaCode: '0000',
        }),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(captchaService.verify).toHaveBeenCalledWith('c1', '0000');
    });

    it('用户不存在时同样计入失败次数并抛未授权', async () => {
      const { service, db, loginAttempt } = createService();
      db.query.sysUser.findFirst.mockResolvedValue(null);
      loginAttempt.recordFailure.mockResolvedValue({
        remaining: 4,
        locked: false,
        lockSeconds: 0,
      });

      await expect(
        service.login({ username: 'ghost', password: PASSWORD }),
      ).rejects.toThrow('用户名或密码错误');
      expect(loginAttempt.recordFailure).toHaveBeenCalledWith('ghost');
    });

    it('剩余次数不足时提示即将锁定', async () => {
      const { service, db, loginAttempt } = createService();
      db.query.sysUser.findFirst.mockResolvedValue(activeUser);
      loginAttempt.recordFailure.mockResolvedValue({
        remaining: 2,
        locked: false,
        lockSeconds: 0,
      });

      await expect(
        service.login({ username: 'alice', password: 'wrong' }),
      ).rejects.toThrow('用户名或密码错误，再错 2 次账号将被锁定');
    });

    it('失败次数达到阈值时抛 429 并提示锁定分钟数', async () => {
      const { service, db, loginAttempt } = createService();
      db.query.sysUser.findFirst.mockResolvedValue(null);
      loginAttempt.recordFailure.mockResolvedValue({
        remaining: 0,
        locked: true,
        lockSeconds: 900,
      });

      await expect(
        service.login({ username: 'alice', password: PASSWORD }),
      ).rejects.toThrow('登录失败次数过多，账号已锁定 15 分钟');
    });

    it('禁用账号拒绝登录并记日志', async () => {
      const { service, db, loginLogService, loginAttempt } = createService();
      db.query.sysUser.findFirst.mockResolvedValue({
        ...activeUser,
        status: 1,
      });

      await expect(
        service.login({ username: 'alice', password: PASSWORD }),
      ).rejects.toThrow('账号已被禁用');
      expect(loginAttempt.clear).toHaveBeenCalledWith('alice');
      expect(loginLogService.record).toHaveBeenCalledWith(
        expect.objectContaining({ message: '账号已被禁用' }),
      );
    });

    it('登录成功返回令牌与用户信息，并清空失败计数', async () => {
      const { service, db, loginAttempt, sessionService, loginLogService } =
        createService();
      db.query.sysUser.findFirst.mockResolvedValue({
        ...activeUser,
        mustChangePassword: 1,
      });

      const result = await service.login(
        { username: 'alice', password: PASSWORD },
        { ip: '127.0.0.1', userAgent: 'jest' },
      );

      expect(loginAttempt.clear).toHaveBeenCalledWith('alice');
      expect(sessionService.create).toHaveBeenCalledWith({
        userId: 'u1',
        userType: 'admin',
        ip: '127.0.0.1',
        userAgent: 'jest',
        singleSession: false,
      });
      expect(result).toEqual({
        accessToken: 'admin:7d',
        refreshToken: 'admin:30d',
        user: {
          id: 'u1',
          username: 'alice',
          nickname: 'Alice',
          avatar: null,
          mustChangePassword: true,
        },
      });
      expect(loginLogService.record).toHaveBeenCalledWith(
        expect.objectContaining({ message: '登录成功', status: 0 }),
      );
    });
  });

  describe('register', () => {
    const dto = {
      username: ' Alice ',
      password: PASSWORD,
      email: 'Alice@Example.com',
    };

    it('关闭注册时抛 403', async () => {
      const { service, configValues } = createService();
      configValues['auth.allowRegistration'] = false;

      await expect(service.register(dto)).rejects.toBeInstanceOf(
        ForbiddenException,
      );
    });

    it('用户名已存在时抛 409', async () => {
      const { service, db } = createService();
      db.query.sysUser.findFirst.mockResolvedValueOnce({ id: 'u-exist' });

      await expect(service.register(dto)).rejects.toBeInstanceOf(
        ConflictException,
      );
    });

    it('邮箱已被注册时抛 409', async () => {
      const { service, db } = createService();
      db.query.sysUser.findFirst
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce({ id: 'u-email' });

      await expect(service.register(dto)).rejects.toThrow('邮箱已被注册');
    });

    it('注册成功：归一化用户名、挂默认部门与默认角色并返回令牌', async () => {
      const { service, db, defaultDept, sessionService, loginLogService } =
        createService();
      db.query.sysUser.findFirst.mockResolvedValue(null);
      db.query.sysRole.findFirst.mockResolvedValue({ id: 'role-member' });

      const result = await service.register(dto, { ip: '1.1.1.1' });

      expect(defaultDept.tryGetId).toHaveBeenCalled();
      expect(db.insert).toHaveBeenCalled();
      expect(sessionService.create).toHaveBeenCalledWith(
        expect.objectContaining({ userId: 'u-new', userType: 'member' }),
      );
      expect(result.accessToken).toBe('member:7d');
      expect(result.refreshToken).toBe('member:30d');
      expect(result.user.id).toBe('u-new');
      expect(loginLogService.record).toHaveBeenCalledWith(
        expect.objectContaining({ message: '注册成功' }),
      );
    });

    it('推广码绑定失败不影响注册', async () => {
      const { service, db, affiliateService, logger } = createService();
      db.query.sysUser.findFirst.mockResolvedValue(null);
      db.query.sysRole.findFirst.mockResolvedValue(null);
      affiliateService.bindOnRegister.mockRejectedValue(new Error('boom'));

      await expect(
        service.register({ ...dto, affiliateCode: 'ABC' }),
      ).resolves.toMatchObject({ accessToken: 'member:7d' });
      expect(logger.warn).toHaveBeenCalled();
    });
  });

  describe('refresh', () => {
    it('令牌无效时抛未授权', async () => {
      const { service, jwtService } = createService();
      jwtService.verify.mockImplementation(() => {
        throw new Error('invalid');
      });

      await expect(service.refresh('bad')).rejects.toThrow(
        '刷新令牌无效或已过期',
      );
    });

    it('会话已过期时抛未授权', async () => {
      const { service, jwtService, sessionService } = createService();
      jwtService.verify.mockReturnValue({
        sub: 'u1',
        sid: 'sid-1',
        type: 'member',
      });
      sessionService.validate.mockResolvedValue(null);

      await expect(service.refresh('token')).rejects.toThrow(
        '会话已过期，请重新登录',
      );
    });

    it('校验通过时重新签发令牌', async () => {
      const { service, jwtService, sessionService } = createService();
      jwtService.verify.mockReturnValue({
        sub: 'u1',
        sid: 'sid-1',
        type: 'member',
      });
      sessionService.validate.mockResolvedValue({ sid: 'sid-1' });

      await expect(service.refresh('token')).resolves.toEqual({
        accessToken: 'member:7d',
        refreshToken: 'member:30d',
      });
    });
  });

  describe('changePassword', () => {
    it('用户不存在时抛 404', async () => {
      const { service, db } = createService();
      db.query.sysUser.findFirst.mockResolvedValue(null);

      await expect(
        service.changePassword('u1', 'old', 'new'),
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it('旧密码错误时拒绝', async () => {
      const { service, db } = createService();
      db.query.sysUser.findFirst.mockResolvedValue({
        id: 'u1',
        username: 'alice',
        password: PASSWORD_HASH,
      });

      await expect(
        service.changePassword('u1', 'wrong', 'NewPass123'),
      ).rejects.toThrow('当前密码不正确');
    });

    it('新密码与旧密码相同时拒绝', async () => {
      const { service, db } = createService();
      db.query.sysUser.findFirst.mockResolvedValue({
        id: 'u1',
        username: 'alice',
        password: PASSWORD_HASH,
      });

      await expect(
        service.changePassword('u1', PASSWORD, PASSWORD),
      ).rejects.toThrow('新密码不能与当前密码相同');
    });

    it('改密成功并清除强制改密标记', async () => {
      const { service, db } = createService();
      db.query.sysUser.findFirst.mockResolvedValue({
        id: 'u1',
        username: 'alice',
        password: PASSWORD_HASH,
      });
      const set = jest.fn().mockReturnValue({
        where: jest.fn().mockResolvedValue(undefined),
      });
      db.update.mockReturnValue({ set });

      await expect(
        service.changePassword('u1', PASSWORD, 'NewPass123'),
      ).resolves.toEqual({ success: true });
      expect(set).toHaveBeenCalledWith(
        expect.objectContaining({ mustChangePassword: 0 }),
      );
    });
  });

  describe('resetPassword', () => {
    it('重置 token 无效时拒绝', async () => {
      const { service, cacheService } = createService();
      cacheService.get.mockResolvedValue(null);

      await expect(service.resetPassword('bad', 'NewPass123')).rejects.toThrow(
        '重置链接无效或已过期',
      );
    });

    it('重置成功：一次性消费 token 并踢下线所有会话', async () => {
      const { service, cacheService, db, sessionService } = createService();
      cacheService.get.mockResolvedValue('u1');

      await expect(
        service.resetPassword('token-1', 'NewPass123'),
      ).resolves.toEqual({ success: true });
      expect(cacheService.del).toHaveBeenCalledWith('pwd:reset:token-1');
      expect(db.update).toHaveBeenCalled();
      expect(sessionService.invalidateUserSessions).toHaveBeenCalledWith('u1');
    });
  });

  describe('requestPasswordReset', () => {
    it('邮箱未注册时也返回相同结果且不发邮件', async () => {
      const { service, db, cacheService, emailService } = createService();
      db.query.sysUser.findFirst.mockResolvedValue(null);

      await expect(service.requestPasswordReset('a@b.com')).resolves.toEqual({
        sent: true,
      });
      expect(cacheService.set).not.toHaveBeenCalled();
      expect(emailService.sendPasswordReset).not.toHaveBeenCalled();
    });

    it('邮箱存在时写入一次性 token 并发送邮件', async () => {
      const { service, db, cacheService, emailService } = createService();
      db.query.sysUser.findFirst.mockResolvedValue({
        id: 'u1',
        email: 'a@b.com',
      });
      cacheService.set.mockResolvedValue(undefined);

      await expect(service.requestPasswordReset(' A@B.com ')).resolves.toEqual({
        sent: true,
      });
      expect(cacheService.set).toHaveBeenCalledWith(
        expect.stringMatching(/^pwd:reset:/),
        'u1',
        1800,
      );
      expect(emailService.sendPasswordReset).toHaveBeenCalledWith(
        'a@b.com',
        expect.any(String),
        30,
      );
    });
  });

  describe('email verification', () => {
    it('未绑定邮箱时抛 400', async () => {
      const { service, db } = createService();
      db.query.sysUser.findFirst.mockResolvedValue({
        id: 'u1',
        email: null,
        emailVerifiedAt: null,
      });

      await expect(service.sendEmailVerification('u1')).rejects.toBeInstanceOf(
        BadRequestException,
      );
    });

    it('已验证邮箱不允许重复发送', async () => {
      const { service, db } = createService();
      db.query.sysUser.findFirst.mockResolvedValue({
        id: 'u1',
        email: 'a@b.com',
        emailVerifiedAt: new Date(),
      });

      await expect(service.sendEmailVerification('u1')).rejects.toThrow(
        '邮箱已验证，无需重复验证',
      );
    });

    it('发送验证码写入缓存并调用邮件服务', async () => {
      const { service, db, cacheService, emailService } = createService();
      db.query.sysUser.findFirst.mockResolvedValue({
        id: 'u1',
        email: 'a@b.com',
        emailVerifiedAt: null,
      });

      await expect(service.sendEmailVerification('u1')).resolves.toEqual({
        sent: true,
        ttlMinutes: 10,
      });
      const setCall = cacheService.set.mock.calls[0];
      expect(setCall[0]).toBe('email:verify:u1');
      expect(setCall[1]).toMatch(/^\d{6}$/);
      expect(setCall[2]).toBe(600);
      expect(emailService.sendVerificationCode).toHaveBeenCalledWith(
        'a@b.com',
        setCall[1],
        10,
      );
    });

    it('验证码不匹配时拒绝', async () => {
      const { service, cacheService } = createService();
      cacheService.get.mockResolvedValue('123456');

      await expect(
        service.confirmEmailVerification('u1', '000000'),
      ).rejects.toThrow('验证码错误或已过期');
    });

    it('验证码正确时标记验证并消耗 key', async () => {
      const { service, cacheService, db } = createService();
      cacheService.get.mockResolvedValue('123456');

      await expect(
        service.confirmEmailVerification('u1', '123456'),
      ).resolves.toEqual({ verified: true });
      expect(cacheService.del).toHaveBeenCalledWith('email:verify:u1');
      expect(db.update).toHaveBeenCalled();
    });
  });

  describe('profile / updateProfile / logout', () => {
    it('profile 返回强制改密标记', async () => {
      const { service, db } = createService();
      db.query.sysUser.findFirst.mockResolvedValue({
        ...activeUser,
        phone: null,
        gender: 0,
        deptId: null,
        mustChangePassword: 1,
      });

      await expect(service.profile('u1')).resolves.toMatchObject({
        id: 'u1',
        mustChangePassword: true,
      });
    });

    it('profile 找不到用户时抛未授权', async () => {
      const { service, db } = createService();
      db.query.sysUser.findFirst.mockResolvedValue(null);

      await expect(service.profile('u1')).rejects.toBeInstanceOf(
        UnauthorizedException,
      );
    });

    it('换头像时删除旧头像文件', async () => {
      const { service, db, fileService } = createService();
      db.query.sysUser.findFirst
        .mockResolvedValueOnce({ avatar: '/old.png' })
        .mockResolvedValueOnce({ ...activeUser, avatar: '/new.png' });
      db.update.mockReturnValue({
        set: jest.fn().mockReturnValue({
          where: jest.fn().mockResolvedValue(undefined),
        }),
      });

      await service.updateProfile('u1', { avatar: '/new.png' });

      expect(fileService.deleteByUrl).toHaveBeenCalledWith('/old.png');
    });

    it('头像未变时不删除文件', async () => {
      const { service, db, fileService } = createService();
      db.query.sysUser.findFirst
        .mockResolvedValueOnce({ avatar: '/same.png' })
        .mockResolvedValueOnce({ ...activeUser, avatar: '/same.png' });

      await service.updateProfile('u1', { avatar: '/same.png' });

      expect(fileService.deleteByUrl).not.toHaveBeenCalled();
    });

    it('logout 注销会话', async () => {
      const { service, sessionService } = createService();

      await service.logout('sid-1');

      expect(sessionService.logout).toHaveBeenCalledWith('sid-1');
    });
  });

  describe('getUserMenus', () => {
    it('没有角色时返回空菜单', async () => {
      const { service, db } = createService();
      db.query.sysUserRole.findMany.mockResolvedValue([]);

      await expect(service.getUserMenus('u1')).resolves.toEqual([]);
    });

    it('聚合角色菜单并构建菜单树', async () => {
      const { service, db } = createService();
      db.query.sysUserRole.findMany.mockResolvedValue([{ roleId: 'r1' }]);
      db.query.sysRoleMenu.findMany.mockResolvedValue([
        { menuId: 'm1' },
        { menuId: 'm2' },
      ]);
      db.query.sysMenu.findMany.mockResolvedValue([
        {
          id: 'm1',
          parentId: null,
          name: '系统管理',
          type: 0,
          path: '/system',
          component: null,
          permission: null,
          icon: null,
          sort: 1,
          visible: 0,
          status: 0,
        },
        {
          id: 'm2',
          parentId: 'm1',
          name: '用户管理',
          type: 1,
          path: '/system/user',
          component: 'system/user',
          permission: 'system:user:list',
          icon: null,
          sort: 1,
          visible: 0,
          status: 0,
        },
      ]);

      const tree = (await service.getUserMenus('u1')) as Array<{
        id: string;
        name?: string | null;
        children?: Array<{ id: string; name?: string | null }>;
      }>;

      expect(tree).toHaveLength(1);
      expect(tree[0]).toMatchObject({ id: 'm1', name: '系统管理' });
      expect(tree[0].children).toHaveLength(1);
      expect(tree[0].children?.[0]).toMatchObject({
        id: 'm2',
        name: '用户管理',
      });
    });
  });
});
