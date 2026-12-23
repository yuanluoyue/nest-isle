import {
  Injectable,
  UnauthorizedException,
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { JwtService, JwtSignOptions } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { randomBytes, randomInt } from 'node:crypto';
import { eq, and, isNull, asc, inArray, not } from 'drizzle-orm';
import {
  sysUser,
  sysUserRole,
  sysRole,
  sysRoleMenu,
  sysMenu,
} from '../../database/schema';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';
import { compareSync, hashSync } from 'bcryptjs';
import { DEFAULT_MEMBER_ROLE_CODE } from '../../config/app.constants';
import { DatabaseService } from '../../database/database.service';
import { CaptchaService } from './captcha.service';
import { LoginAttemptService } from '../../core/auth/login-attempt.service';
import { FileService } from '../file/file.service';
import { LoginLogService } from '../monitor/login-log/login-log.service';
import { SessionService } from '../monitor/session/session.service';
import { buildMenuTree } from './menu-tree.util';
import { LoggerService } from '../../core/observability/logger/logger.service';
import { CacheService } from '../../core/cache/cache.service';
import { EmailService } from '../../core/email/email.service';
import { AffiliateService } from '../billing/affiliate/affiliate.service';
import { DefaultDeptService } from '../system/dept/default-dept.service';

export interface LoginContext {
  ip?: string | null;
  userAgent?: string | null;
}

/** JWT 载荷，对应 generateTokens 中 sign 的内容 */
interface CustomJwtPayload {
  sub: string;
  sid: string;
  type: string;
}

@Injectable()
export class AuthService {
  private readonly logger: LoggerService;

  constructor(
    private jwtService: JwtService,
    private configService: ConfigService,
    private databaseService: DatabaseService,
    private captchaService: CaptchaService,
    private fileService: FileService,
    private loginLogService: LoginLogService,
    private sessionService: SessionService,
    private cacheService: CacheService,
    private emailService: EmailService,
    private affiliateService: AffiliateService,
    private defaultDept: DefaultDeptService,
    private loginAttempt: LoginAttemptService,
    loggerService: LoggerService,
  ) {
    this.logger = loggerService.child('Auth');
  }

  private get db() {
    return this.databaseService.db;
  }

  async login(dto: LoginDto, context: LoginContext = {}) {
    const ip = context.ip ?? null;
    const userAgent = context.userAgent ?? null;

    // 已锁定就直接拒绝，连密码都不比对——否则锁定形同虚设
    await this.loginAttempt.assertNotLocked(dto.username);

    // 验证码：传了就校验；AUTH_REQUIRE_CAPTCHA=true 时强制要求
    const captchaRequired = this.configService.get<boolean>(
      'auth.requireCaptcha',
      false,
    );
    const captchaProvided = Boolean(dto.captchaId && dto.captchaCode);
    if (captchaRequired || captchaProvided) {
      const ok =
        captchaProvided &&
        (await this.captchaService.verify(dto.captchaId, dto.captchaCode));
      if (!ok) {
        await this.loginLogService.record({
          username: dto.username,
          ip,
          userAgent,
          status: 1,
          message: '验证码错误或已过期',
        });
        throw new BadRequestException('验证码错误或已过期');
      }
    }

    const user = await this.db.query.sysUser.findFirst({
      where: eq(sysUser.username, dto.username),
    });

    if (!user || !user.password || !compareSync(dto.password, user.password)) {
      // 账号不存在也照样计数：只对存在的账号计数，等于给攻击者一个用户名枚举器
      const failure = await this.loginAttempt.recordFailure(dto.username);

      this.logger.warn({
        action: 'LoginFailed',
        message: failure.locked
          ? 'Login failed - account locked'
          : 'Login failed - wrong password',
        data: { username: dto.username, remaining: failure.remaining },
      });
      await this.loginLogService.record({
        userId: user?.id ?? null,
        username: dto.username,
        ip,
        userAgent,
        status: 1,
        message: failure.locked
          ? `密码错误，账号已锁定 ${Math.ceil(failure.lockSeconds / 60)} 分钟`
          : '用户名或密码错误',
      });

      if (failure.locked) {
        throw new HttpException(
          `登录失败次数过多，账号已锁定 ${Math.ceil(failure.lockSeconds / 60)} 分钟`,
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }
      throw new UnauthorizedException(
        failure.remaining <= 2
          ? `用户名或密码错误，再错 ${failure.remaining} 次账号将被锁定`
          : '用户名或密码错误',
      );
    }

    // 登录成功，清掉失败计数
    await this.loginAttempt.clear(dto.username);

    if (user.status === 1) {
      await this.loginLogService.record({
        userId: user.id,
        username: dto.username,
        ip,
        userAgent,
        status: 1,
        message: '账号已被禁用',
      });
      throw new UnauthorizedException('账号已被禁用');
    }

    // 创建 session
    const session = await this.sessionService.create({
      userId: user.id,
      userType: 'admin',
      ip,
      userAgent,
      singleSession: this.configService.get<boolean>(
        'auth.singleSession',
        false,
      ),
    });

    // 签发 JWT（包含 sid 和 type）
    const { accessToken, refreshToken } = this.generateTokens(
      user.id,
      session.sid,
      'admin',
    );

    await this.loginLogService.record({
      userId: user.id,
      username: dto.username,
      ip,
      userAgent,
      status: 0,
      message: '登录成功',
    });

    this.logger.info({
      action: 'Login',
      message: 'User login',
      data: { userId: user.id, username: dto.username },
    });

    return {
      accessToken,
      refreshToken,
      user: {
        id: user.id,
        username: user.username,
        nickname: user.nickname,
        avatar: user.avatar,
        // 管理员重置密码 / 后台新建账号后，先强制改密再放行
        mustChangePassword: user.mustChangePassword === 1,
      },
    };
  }

  /**
   * C 端自助注册（公开接口，已由控制器限流）。
   * 目前只有「账号密码 + 可选邮箱」，邮箱验证 / 邀请码等留给 SaaS 阶段接入。
   */
  async register(dto: RegisterDto, context: LoginContext = {}) {
    if (!this.configService.get<boolean>('auth.allowRegistration', true)) {
      throw new ForbiddenException('当前未开放注册');
    }

    const username = dto.username.trim().toLowerCase();
    const email = dto.email?.trim().toLowerCase() || null;

    const existed = await this.db.query.sysUser.findFirst({
      where: and(eq(sysUser.username, username), isNull(sysUser.deletedAt)),
      columns: { id: true },
    });
    if (existed) {
      throw new ConflictException('用户名已被占用');
    }

    if (email) {
      const emailExisted = await this.db.query.sysUser.findFirst({
        where: and(eq(sysUser.email, email), isNull(sysUser.deletedAt)),
        columns: { id: true },
      });
      if (emailExisted) {
        throw new ConflictException('邮箱已被注册');
      }
    }

    const memberRole = await this.db.query.sysRole.findFirst({
      where: eq(sysRole.code, DEFAULT_MEMBER_ROLE_CODE),
      columns: { id: true },
    });

    // 默认部门：不挂部门的账号在「本部门」数据范围下什么都看不到，
    // 用户会以为系统坏了。取不到也允许注册（tryGetId 不抛错），只是权限收窄。
    const defaultDeptId = await this.defaultDept.tryGetId();

    const [user] = await this.db
      .insert(sysUser)
      .values({
        username,
        password: hashSync(dto.password, 10),
        nickname: dto.nickname?.trim() || username,
        email,
        deptId: defaultDeptId,
        gender: 0,
        status: 0,
        remark: 'self-registered',
      })
      .returning();

    if (memberRole) {
      await this.db
        .insert(sysUserRole)
        .values({ userId: user.id, roleId: memberRole.id });
    }

    const session = await this.sessionService.create({
      userId: user.id,
      userType: 'member',
      ip: context.ip ?? null,
      userAgent: context.userAgent ?? null,
    });

    // 推广码绑定：写错码不该让用户注册失败，最多是佣金归不到人
    if (dto.affiliateCode) {
      try {
        const bound = await this.affiliateService.bindOnRegister(
          user.id,
          dto.affiliateCode,
        );
        if (!bound) {
          this.logger.warn({
            action: 'AffiliateBindSkipped',
            message: '推广码无效或为自推，已跳过绑定',
            data: { userId: user.id },
          });
        }
      } catch (error) {
        this.logger.warn({
          action: 'AffiliateBindFailed',
          message: '推广码绑定失败',
          data: { userId: user.id, error: (error as Error).message },
        });
      }
    }

    const { accessToken, refreshToken } = this.generateTokens(
      user.id,
      session.sid,
      'member',
    );

    await this.loginLogService.record({
      userId: user.id,
      username,
      ip: context.ip ?? null,
      userAgent: context.userAgent ?? null,
      status: 0,
      message: '注册成功',
    });

    this.logger.info({
      action: 'Register',
      message: 'User registered',
      data: { userId: user.id, username },
    });

    return {
      accessToken,
      refreshToken,
      user: {
        id: user.id,
        username: user.username,
        nickname: user.nickname,
        email: user.email,
        avatar: user.avatar,
      },
    };
  }

  async profile(userId: string) {
    const user = await this.db.query.sysUser.findFirst({
      where: eq(sysUser.id, userId),
    });

    if (!user) {
      throw new UnauthorizedException('用户不存在');
    }

    return {
      id: user.id,
      username: user.username,
      nickname: user.nickname,
      email: user.email,
      phone: user.phone,
      gender: user.gender,
      avatar: user.avatar,
      deptId: user.deptId,
      status: user.status,
      // 后台靠这个字段决定要不要拦在强制改密页。
      // 放在 profile 而不是只放登录响应里：刷新页面后 user 会被重新拉取，
      // 只靠登录响应的话，一刷新就能绕过强制改密。
      mustChangePassword: user.mustChangePassword === 1,
    };
  }

  async updateProfile(
    userId: string,
    dto: {
      nickname?: string;
      email?: string;
      phone?: string;
      gender?: number;
      avatar?: string;
    },
  ) {
    let oldAvatar: string | null = null;
    if (dto.avatar !== undefined) {
      const current = await this.db.query.sysUser.findFirst({
        where: eq(sysUser.id, userId),
        columns: { avatar: true },
      });
      oldAvatar = current?.avatar ?? null;
    }

    await this.db
      .update(sysUser)
      .set({
        ...(dto.nickname !== undefined && { nickname: dto.nickname }),
        ...(dto.email !== undefined && { email: dto.email }),
        ...(dto.phone !== undefined && { phone: dto.phone }),
        ...(dto.gender !== undefined && { gender: dto.gender }),
        ...(dto.avatar !== undefined && { avatar: dto.avatar }),
        updatedAt: new Date(),
      })
      .where(eq(sysUser.id, userId));

    if (dto.avatar !== undefined && oldAvatar && oldAvatar !== dto.avatar) {
      await this.fileService.deleteByUrl(oldAvatar);
    }

    return this.profile(userId);
  }

  async refresh(refreshToken: string) {
    try {
      const payload = this.jwtService.verify(
        refreshToken,
      ) as unknown as CustomJwtPayload;
      // 校验 session 是否仍在 Redis 中有效
      const session = await this.sessionService.validate(payload.sid);
      if (!session) {
        throw new UnauthorizedException('会话已过期，请重新登录');
      }
      const { accessToken, refreshToken: newRefreshToken } =
        this.generateTokens(payload.sub, payload.sid, payload.type);

      this.logger.info({
        action: 'RefreshToken',
        message: 'Token refreshed',
        data: { userId: payload.sub },
      });

      return {
        accessToken,
        refreshToken: newRefreshToken,
      };
    } catch (error) {
      if (error instanceof UnauthorizedException) throw error;
      throw new UnauthorizedException('刷新令牌无效或已过期');
    }
  }

  /** 登出 */
  async logout(sid: string) {
    await this.sessionService.logout(sid);
    this.logger.info({
      action: 'Logout',
      message: 'User logout',
      data: { userId: sid },
    });
  }

  // ============ 邮箱验证 ============

  async sendEmailVerification(userId: string) {
    const user = await this.db.query.sysUser.findFirst({
      where: eq(sysUser.id, userId),
      columns: { id: true, email: true, emailVerifiedAt: true },
    });
    if (!user) throw new NotFoundException('用户不存在');

    const email = user.email;
    if (!email) throw new BadRequestException('账号未绑定邮箱');
    if (user.emailVerifiedAt) {
      throw new BadRequestException('邮箱已验证，无需重复验证');
    }

    const code = this.generateEmailCode();
    // 存 Redis 而不是进程内 Map：多副本部署时用户会打到不同实例
    await this.cacheService.set(`email:verify:${userId}`, code, 600);
    await this.emailService.safeSend(
      () => this.emailService.sendVerificationCode(email, code, 10),
      `verify:${userId}`,
    );

    return { sent: true, ttlMinutes: 10 };
  }

  async confirmEmailVerification(userId: string, code: string) {
    const key = `email:verify:${userId}`;
    const saved = await this.cacheService.get(key);

    if (!saved || saved !== code) {
      throw new BadRequestException('验证码错误或已过期');
    }

    // 一次性消耗，验证成功立即删 key
    await this.cacheService.del(key);
    await this.db
      .update(sysUser)
      .set({ emailVerifiedAt: new Date() })
      .where(eq(sysUser.id, userId));

    return { verified: true };
  }

  // ============ 找回密码 ============

  async requestPasswordReset(email: string) {
    const normalized = email.trim().toLowerCase();
    const user = await this.db.query.sysUser.findFirst({
      where: and(eq(sysUser.email, normalized), isNull(sysUser.deletedAt)),
      columns: { id: true, email: true },
    });

    // 邮箱存不存在都返回同样结果。
    // 如果这里报「邮箱未注册」，这个接口就成了批量探测用户是否注册的工具。
    if (user?.email) {
      const token = randomBytes(32).toString('hex');
      await this.cacheService.set(`pwd:reset:${token}`, user.id, 1800);
      await this.emailService.safeSend(
        () =>
          this.emailService.sendPasswordReset(user.email as string, token, 30),
        `reset:${user.id}`,
      );
    }

    return { sent: true };
  }

  /**
   * 当前登录用户改自己的密码。
   * 这是强制改密的唯一出口：管理员重置密码后把 mustChangePassword 置 1，
   * 用户登录进来只能走这里把标记清掉。
   *
   * 不改动现有会话：密码是自己改的，当前这条会话可信；
   * 若在这里把人踢下线，强制改密流程会变成「改完立刻被弹回登录页」。
   */
  async changePassword(
    userId: string,
    oldPassword: string,
    newPassword: string,
  ) {
    const user = await this.db.query.sysUser.findFirst({
      where: and(eq(sysUser.id, userId), isNull(sysUser.deletedAt)),
      columns: { id: true, password: true, username: true },
    });
    if (!user || !user.password) {
      throw new NotFoundException('用户不存在');
    }
    if (!compareSync(oldPassword, user.password)) {
      throw new BadRequestException('当前密码不正确');
    }
    if (compareSync(newPassword, user.password)) {
      throw new BadRequestException('新密码不能与当前密码相同');
    }

    await this.db
      .update(sysUser)
      .set({
        password: hashSync(newPassword, 10),
        mustChangePassword: 0,
        updatedAt: new Date(),
      })
      .where(eq(sysUser.id, userId));

    this.logger.info({
      action: 'PasswordChanged',
      message: 'User changed own password',
      data: { userId },
    });

    return { success: true };
  }

  async resetPassword(token: string, newPassword: string) {
    const key = `pwd:reset:${token}`;
    const userId = await this.cacheService.get(key);
    if (!userId) {
      throw new BadRequestException('重置链接无效或已过期');
    }

    // 先删 token 再改密码：即使后面写库失败，这个链接也不能用第二次
    await this.cacheService.del(key);

    await this.db
      .update(sysUser)
      .set({
        password: hashSync(newPassword, 10),
        mustChangePassword: 0,
        updatedAt: new Date(),
      })
      .where(eq(sysUser.id, userId));

    // 密码变了，之前签发的所有 token 必须立刻失效，
    // 否则「盗号者改了密码把受害者踢下线」这个场景反过来了
    await this.sessionService.invalidateUserSessions(userId);

    return { success: true };
  }

  private generateEmailCode(): string {
    return String(randomInt(0, 1_000_000)).padStart(6, '0');
  }

  private generateTokens(userId: string, sid: string, type: string) {
    const baseOptions: JwtSignOptions = {
      secret: this.configService.getOrThrow<string>('jwt.secret'),
      expiresIn: this.configService.get<string>(
        'jwt.expiresIn',
        '7d',
      ) as unknown as JwtSignOptions['expiresIn'],
    };

    const accessToken = this.jwtService.sign(
      { sub: userId, sid, type },
      baseOptions,
    );
    const refreshToken = this.jwtService.sign(
      { sub: userId, sid, type },
      {
        ...baseOptions,
        expiresIn: this.configService.get<string>(
          'jwt.refreshExpiresIn',
          '30d',
        ) as unknown as JwtSignOptions['expiresIn'],
      },
    );

    return { accessToken, refreshToken };
  }

  async getUserMenus(userId: string) {
    const userRoles = await this.db.query.sysUserRole.findMany({
      where: eq(sysUserRole.userId, userId),
    });
    const roleIds = userRoles
      .map((ur) => ur.roleId)
      .filter(Boolean) as string[];

    if (roleIds.length === 0) {
      return [];
    }

    const roleMenus = await this.db.query.sysRoleMenu.findMany({
      where: inArray(sysRoleMenu.roleId, roleIds),
    });
    const menuIds = [...new Set(roleMenus.map((rm) => rm.menuId))].filter(
      Boolean,
    ) as string[];

    if (menuIds.length === 0) {
      return [];
    }

    const menus = await this.db.query.sysMenu.findMany({
      where: and(
        inArray(sysMenu.id, menuIds),
        isNull(sysMenu.deletedAt),
        eq(sysMenu.status, 0),
        not(eq(sysMenu.type, 2)),
      ),
      columns: {
        id: true,
        parentId: true,
        name: true,
        type: true,
        path: true,
        component: true,
        permission: true,
        icon: true,
        sort: true,
        visible: true,
        status: true,
      },
      orderBy: asc(sysMenu.sort),
    });

    return buildMenuTree(menus);
  }
}
