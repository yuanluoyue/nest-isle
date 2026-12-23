import Redis from 'ioredis';
import { RedisCacheService } from './redis-cache.service';

jest.mock('ioredis');

interface MockRedisClient {
  scan: jest.Mock;
  del: jest.Mock;
}

describe('RedisCacheService', () => {
  const config = {
    get: jest.fn((_key: string, fallback?: unknown) => fallback),
  };
  const logger = {
    child: () => ({ info: jest.fn(), warn: jest.fn(), error: jest.fn() }),
  };
  let service: RedisCacheService;
  let client: MockRedisClient;

  beforeEach(() => {
    (Redis as unknown as jest.Mock).mockClear();
    service = new RedisCacheService(config as never, logger as never);
    client = (Redis as unknown as jest.Mock).mock.instances[0] as MockRedisClient;
  });

  it('delByPattern 使用 SCAN 分批删除', async () => {
    client.scan
      .mockResolvedValueOnce(['12', ['a', 'b']])
      .mockResolvedValueOnce(['0', ['c']]);
    client.del.mockResolvedValue(1);

    await service.delByPattern('perm:user:*');

    expect(client.scan).toHaveBeenNthCalledWith(
      1,
      '0',
      'MATCH',
      'perm:user:*',
      'COUNT',
      200,
    );
    expect(client.scan).toHaveBeenNthCalledWith(
      2,
      '12',
      'MATCH',
      'perm:user:*',
      'COUNT',
      200,
    );
    expect(client.del).toHaveBeenNthCalledWith(1, 'a', 'b');
    expect(client.del).toHaveBeenNthCalledWith(2, 'c');
  });
});
