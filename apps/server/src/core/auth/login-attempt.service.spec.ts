import { HttpException, HttpStatus } from '@nestjs/common';
import { LoginAttemptService } from './login-attempt.service';
import {
  LOGIN_FAILURE_WINDOW_SECONDS,
  LOGIN_LOCK_SECONDS,
  LOGIN_MAX_FAILURES,
} from '../../config/app.constants';

function createService() {
  const cache = {
    get: jest.fn(),
    set: jest.fn().mockResolvedValue(undefined),
    del: jest.fn().mockResolvedValue(undefined),
  };
  const service = new LoginAttemptService(cache as any);
  return { service, cache };
}

describe('LoginAttemptService', () => {
  describe('assertNotLocked', () => {
    it('未锁定时直接放行', async () => {
      const { service, cache } = createService();
      cache.get.mockResolvedValue(null);

      await expect(service.assertNotLocked('Alice')).resolves.toBeUndefined();
      expect(cache.get).toHaveBeenCalledWith('auth:login:lock:alice');
    });

    it('已锁定时抛 429 并带上剩余分钟数', async () => {
      const { service, cache } = createService();
      cache.get.mockResolvedValue(String(10 * 60));

      await expect(service.assertNotLocked('alice')).rejects.toMatchObject({
        status: HttpStatus.TOO_MANY_REQUESTS,
      });
      await expect(service.assertNotLocked('alice')).rejects.toThrow(
        /请 10 分钟后再试/,
      );
    });

    it('锁定值非法时按默认 15 分钟提示', async () => {
      const { service, cache } = createService();
      cache.get.mockResolvedValue('not-a-number');

      await expect(service.assertNotLocked('alice')).rejects.toBeInstanceOf(
        HttpException,
      );
      await expect(service.assertNotLocked('alice')).rejects.toThrow(
        /请 15 分钟后再试/,
      );
    });
  });

  describe('recordFailure', () => {
    it('首次失败写入计数并返回剩余次数', async () => {
      const { service, cache } = createService();
      cache.get.mockResolvedValue(null);

      await expect(service.recordFailure('Alice')).resolves.toEqual({
        remaining: LOGIN_MAX_FAILURES - 1,
        locked: false,
        lockSeconds: 0,
      });
      expect(cache.set).toHaveBeenCalledWith(
        'auth:login:fail:alice',
        '1',
        LOGIN_FAILURE_WINDOW_SECONDS,
      );
    });

    it('已有计数时累加', async () => {
      const { service, cache } = createService();
      cache.get.mockResolvedValue('2');

      await expect(service.recordFailure('alice')).resolves.toEqual({
        remaining: LOGIN_MAX_FAILURES - 3,
        locked: false,
        lockSeconds: 0,
      });
      expect(cache.set).toHaveBeenCalledWith(
        'auth:login:fail:alice',
        '3',
        LOGIN_FAILURE_WINDOW_SECONDS,
      );
    });

    it('达到阈值时上锁并清空失败计数', async () => {
      const { service, cache } = createService();
      cache.get.mockResolvedValue(String(LOGIN_MAX_FAILURES - 1));

      await expect(service.recordFailure('Alice')).resolves.toEqual({
        remaining: 0,
        locked: true,
        lockSeconds: LOGIN_LOCK_SECONDS,
      });
      expect(cache.set).toHaveBeenCalledWith(
        'auth:login:lock:alice',
        String(LOGIN_LOCK_SECONDS),
        LOGIN_LOCK_SECONDS,
      );
      expect(cache.del).toHaveBeenCalledWith('auth:login:fail:alice');
    });
  });

  it('clear 同时清掉失败计数与锁定 key（用户名大小写不敏感）', async () => {
    const { service, cache } = createService();

    await service.clear('Alice');

    expect(cache.del).toHaveBeenCalledWith('auth:login:fail:alice');
    expect(cache.del).toHaveBeenCalledWith('auth:login:lock:alice');
  });

  it('unlock 等价于 clear', async () => {
    const { service, cache } = createService();

    await service.unlock('bob');

    expect(cache.del).toHaveBeenCalledWith('auth:login:fail:bob');
    expect(cache.del).toHaveBeenCalledWith('auth:login:lock:bob');
  });
});
