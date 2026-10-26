import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { CacheService } from '../cache/cache.service';
import {
  LOGIN_FAILURE_WINDOW_SECONDS,
  LOGIN_LOCK_SECONDS,
  LOGIN_MAX_FAILURES,
} from '../../config/app.constants';

export interface FailureResult {
  /** 还剩几次机会 */
  remaining: number;
  /** 本次失败后是否已被锁定 */
  locked: boolean;
  /** 锁定时长（秒） */
  lockSeconds: number;
}

/**
 * 登录失败计数与锁定。
 *
 * 存 Redis 而不是进程内存：多副本部署下，用户在第 1 个副本失败 3 次、
 * 第 2 个副本失败 2 次，进程内计数就永远到不了阈值——等于没做防护。
 * （验证码之前就踩过这个坑。）
 */
@Injectable()
export class LoginAttemptService {
  constructor(private readonly cache: CacheService) {}

  private failKey(username: string) {
    return `auth:login:fail:${username.toLowerCase()}`;
  }

  private lockKey(username: string) {
    return `auth:login:lock:${username.toLowerCase()}`;
  }

  /** 已锁定则直接抛出 429，带上剩余秒数方便前端提示 */
  async assertNotLocked(username: string): Promise<void> {
    const locked = await this.cache.get(this.lockKey(username));
    if (!locked) return;

    const ttl = Number(locked);
    const minutes = Number.isFinite(ttl) && ttl > 0 ? Math.ceil(ttl / 60) : 15;
    throw new HttpException(
      `登录失败次数过多，账号已锁定，请 ${minutes} 分钟后再试`,
      HttpStatus.TOO_MANY_REQUESTS,
    );
  }

  /**
   * 记一次失败。
   * 计数窗口和锁定窗口分开：计数 15 分钟内不继续失败就失效，
   * 锁定是独立的 key，不受后续成功登录影响（锁定期内本来也登不进来）。
   */
  async recordFailure(username: string): Promise<FailureResult> {
    const key = this.failKey(username);
    const current = Number((await this.cache.get(key)) ?? 0) || 0;
    const next = current + 1;

    if (next >= LOGIN_MAX_FAILURES) {
      await this.cache.set(
        this.lockKey(username),
        String(LOGIN_LOCK_SECONDS),
        LOGIN_LOCK_SECONDS,
      );
      // 锁定后清掉计数，解锁时从头开始
      await this.cache.del(key);
      return {
        remaining: 0,
        locked: true,
        lockSeconds: LOGIN_LOCK_SECONDS,
      };
    }

    await this.cache.set(key, String(next), LOGIN_FAILURE_WINDOW_SECONDS);
    return {
      remaining: LOGIN_MAX_FAILURES - next,
      locked: false,
      lockSeconds: 0,
    };
  }

  /** 登录成功后清零 */
  async clear(username: string): Promise<void> {
    await Promise.all([
      this.cache.del(this.failKey(username)),
      this.cache.del(this.lockKey(username)),
    ]);
  }

  /** 管理员手动解锁（后台用户管理里会用到） */
  async unlock(username: string): Promise<void> {
    await this.clear(username);
  }
}
