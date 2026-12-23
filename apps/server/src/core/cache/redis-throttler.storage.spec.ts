import Redis from 'ioredis';
import { RedisThrottlerStorage } from './redis-throttler.storage';

jest.mock('ioredis');

interface MockRedisClient {
  throttleIncrement: jest.Mock;
  disconnect: jest.Mock;
}

describe('RedisThrottlerStorage', () => {
  const config = {
    get: jest.fn((_key: string, fallback?: unknown) => fallback),
  };
  let storage: RedisThrottlerStorage;
  let client: MockRedisClient;

  beforeEach(() => {
    (Redis as unknown as jest.Mock).mockClear();
    storage = new RedisThrottlerStorage(config as never);
    client = (Redis as unknown as jest.Mock).mock.instances[0] as MockRedisClient;
    // defineCommand 动态挂载的方法，自动 mock 不会生成
    client.throttleIncrement = jest.fn();
  });

  it('把 Redis 返回的毫秒换算成秒', async () => {
    client.throttleIncrement.mockResolvedValue([1, 60000, 0, 0]);

    const record = await storage.increment('key', 60000, 2, 60000, 'default');

    expect(record).toEqual({
      totalHits: 1,
      timeToExpire: 60,
      isBlocked: false,
      timeToBlockExpire: 0,
    });
  });

  it('返回封禁状态与封禁剩余时间', async () => {
    client.throttleIncrement.mockResolvedValue([3, 45000, 1, 30000]);

    const record = await storage.increment('key', 60000, 2, 60000, 'default');

    expect(record.isBlocked).toBe(true);
    expect(record.timeToExpire).toBe(45);
    expect(record.timeToBlockExpire).toBe(30);
  });

  it('Redis 异常时降级到内存存储', async () => {
    client.throttleIncrement.mockRejectedValue(new Error('redis down'));

    const record = await storage.increment('key', 60000, 2, 60000, 'default');

    expect(record.totalHits).toBe(1);
    expect(record.isBlocked).toBe(false);
  });
});
