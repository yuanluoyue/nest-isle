import * as svgCaptcha from 'svg-captcha';
import { CaptchaService } from './captcha.service';
import type { CacheService } from '../../core/cache/cache.service';

jest.mock('svg-captcha', () => ({
  __esModule: true,
  create: jest.fn(),
}));

const mockedCreate = svgCaptcha.create as jest.MockedFunction<
  typeof svgCaptcha.create
>;

/** 极简内存版 CacheService，带过期时间，足够跑验证码逻辑 */
class FakeCache {
  store = new Map<string, { value: string; expiresAt: number | null }>();

  async get(key: string): Promise<string | null> {
    const hit = this.store.get(key);
    if (!hit) return null;
    if (hit.expiresAt !== null && Date.now() > hit.expiresAt) {
      this.store.delete(key);
      return null;
    }
    return hit.value;
  }

  async set(key: string, value: string, ttl?: number): Promise<void> {
    this.store.set(key, {
      value,
      expiresAt: ttl ? Date.now() + ttl * 1000 : null,
    });
  }

  async del(key: string): Promise<void> {
    this.store.delete(key);
  }

  async delByPattern(): Promise<void> {
    this.store.clear();
  }
}

describe('CaptchaService', () => {
  let service: CaptchaService;
  let cache: FakeCache;

  beforeEach(() => {
    jest.useFakeTimers();
    mockedCreate.mockReset();
    cache = new FakeCache();
    service = new CaptchaService(cache as unknown as CacheService);
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  describe('generate', () => {
    it('返回唯一 captchaId，并把答案写入缓存', async () => {
      mockedCreate.mockReturnValue({ data: '<svg/>', text: 'Abcd' });

      const a = await service.generate();
      const b = await service.generate();

      expect(a.captchaId).toBeTruthy();
      expect(a.captchaId).not.toBe(b.captchaId);
      expect(a.svg).toBe('<svg/>');
      expect(cache.store.size).toBe(2);
    });
  });

  describe('verify', () => {
    it('大小写不敏感', async () => {
      mockedCreate.mockReturnValue({ data: '<svg/>', text: 'AbCD' });
      const { captchaId } = await service.generate();
      expect(await service.verify(captchaId, 'abcd')).toBe(true);
    });

    it('错误答案返回 false', async () => {
      mockedCreate.mockReturnValue({ data: '<svg/>', text: 'Abcd' });
      const { captchaId } = await service.generate();
      expect(await service.verify(captchaId, 'zzzz')).toBe(false);
    });

    it('未知 captchaId 返回 false', async () => {
      expect(await service.verify('non-existent', 'abcd')).toBe(false);
    });

    it('缺少参数返回 false', async () => {
      expect(await service.verify(undefined, 'abcd')).toBe(false);
      expect(await service.verify('id', undefined)).toBe(false);
    });

    it('一次性使用：成功后失效', async () => {
      mockedCreate.mockReturnValue({ data: '<svg/>', text: 'Abcd' });
      const { captchaId } = await service.generate();
      expect(await service.verify(captchaId, 'abcd')).toBe(true);
      expect(await service.verify(captchaId, 'abcd')).toBe(false);
    });

    it('一次性使用：失败后同样被消耗', async () => {
      mockedCreate.mockReturnValue({ data: '<svg/>', text: 'Abcd' });
      const { captchaId } = await service.generate();
      expect(await service.verify(captchaId, 'wrong')).toBe(false);
      expect(await service.verify(captchaId, 'abcd')).toBe(false);
    });

    it('超过 TTL 后失效', async () => {
      mockedCreate.mockReturnValue({ data: '<svg/>', text: 'Abcd' });
      const { captchaId } = await service.generate();

      jest.setSystemTime(new Date(Date.now() + 6 * 60 * 1000));
      expect(await service.verify(captchaId, 'abcd')).toBe(false);
    });

    it('TTL 内仍然有效', async () => {
      mockedCreate.mockReturnValue({ data: '<svg/>', text: 'Abcd' });
      const { captchaId } = await service.generate();

      jest.setSystemTime(new Date(Date.now() + 4 * 60 * 1000));
      expect(await service.verify(captchaId, 'abcd')).toBe(true);
    });
  });
});
