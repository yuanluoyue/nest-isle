import { Injectable } from '@nestjs/common';
import * as svgCaptcha from 'svg-captcha';
import { randomUUID } from 'crypto';
import { CacheService } from '../../core/cache/cache.service';

const CAPTCHA_PREFIX = 'captcha:';
const CAPTCHA_TTL_SECONDS = 5 * 60;

/**
 * 验证码存 Redis，而不是进程内 Map。
 *
 * 进程内 Map 在多副本 / 重启面前有两个无解问题：
 *   1. 负载均衡打到另一台实例，验证码必然失效（登录随机失败）；
 *   2. 滚动发布清空内存，用户手里的验证码全部作废。
 * Redis 已经是会话存储的硬依赖，没必要再维护第二套状态。
 */
@Injectable()
export class CaptchaService {
  constructor(private readonly cache: CacheService) {}

  async generate(): Promise<{ captchaId: string; svg: string }> {
    const captcha = svgCaptcha.create({
      size: 4,
      ignoreChars: 'o0il1',
      noise: 3,
      color: true,
      width: 120,
      height: 40,
      fontSize: 40,
    });

    const captchaId = randomUUID();
    await this.cache.set(
      `${CAPTCHA_PREFIX}${captchaId}`,
      captcha.text.toLowerCase(),
      CAPTCHA_TTL_SECONDS,
    );

    return { captchaId, svg: captcha.data };
  }

  /** 一次性使用：无论对错都删掉，避免暴力枚举 */
  async verify(captchaId?: string, code?: string): Promise<boolean> {
    if (!captchaId || !code) return false;

    const key = `${CAPTCHA_PREFIX}${captchaId}`;
    const expected = await this.cache.get(key);
    await this.cache.del(key);

    return expected !== null && expected === code.trim().toLowerCase();
  }
}
