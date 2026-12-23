import { Injectable, Logger, OnApplicationShutdown } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';
import { ThrottlerStorageService } from '@nestjs/throttler';
import type { ThrottlerStorage } from '@nestjs/throttler';

interface ThrottlerStorageRecord {
  totalHits: number;
  timeToExpire: number;
  isBlocked: boolean;
  timeToBlockExpire: number;
}

type RedisWithThrottleCommand = Redis & {
  throttleIncrement(
    hitsKey: string,
    blockKey: string,
    ttl: number,
    limit: number,
    blockDuration: number,
  ): Promise<number[]>;
};

/**
 * 基于 Redis 的限流存储。
 * 默认内存存储只在单个副本内计数，多副本部署时实际阈值会随副本数放大；
 * 放到 Redis 后所有副本共享同一份计数。
 *
 * 两个 key 分开：hits 记录窗口内命中数，block 记录封禁到期时间。
 * 封禁期间不再自增 hits，也不会顺延封禁时间，避免持续请求把封禁无限续期。
 */
const LUA_SCRIPT = `
local hitsKey = KEYS[1]
local blockKey = KEYS[2]
local ttl = tonumber(ARGV[1])
local limit = tonumber(ARGV[2])
local blockDuration = tonumber(ARGV[3])

local blockTtl = redis.call('PTTL', blockKey)
if blockTtl > 0 then
  local totalHits = tonumber(redis.call('GET', hitsKey) or (limit + 1))
  return { totalHits, blockTtl, 1, blockTtl }
end

local totalHits = redis.call('INCR', hitsKey)
local timeToExpire = redis.call('PTTL', hitsKey)
if totalHits == 1 or timeToExpire < 0 then
  redis.call('PEXPIRE', hitsKey, ttl)
  timeToExpire = ttl
end

local isBlocked = 0
local timeToBlockExpire = 0
if totalHits > limit then
  isBlocked = 1
  local duration = blockDuration
  if duration <= 0 then
    duration = timeToExpire
  end
  redis.call('SET', blockKey, '1', 'PX', duration)
  timeToBlockExpire = duration
end

return { totalHits, timeToExpire, isBlocked, timeToBlockExpire }
`;

@Injectable()
export class RedisThrottlerStorage
  implements ThrottlerStorage, OnApplicationShutdown
{
  private readonly logger = new Logger(RedisThrottlerStorage.name);
  private readonly client: RedisWithThrottleCommand;
  /** Redis 不可用时的兜底存储，避免限流组件整体 500 */
  private readonly fallback = new ThrottlerStorageService();
  private degraded = false;

  constructor(configService: ConfigService) {
    this.client = new Redis({
      host: configService.get<string>('redis.host', 'localhost'),
      port: configService.get<number>('redis.port', 6379),
      password: configService.get<string>('redis.password', '') || undefined,
      db: configService.get<number>('redis.db', 0),
    }) as RedisWithThrottleCommand;

    this.client.defineCommand('throttleIncrement', {
      numberOfKeys: 2,
      lua: LUA_SCRIPT,
    });

    this.client.on('error', (err: Error) => {
      this.logger.warn(`Redis throttler error: ${err.message}`);
    });
  }

  async increment(
    key: string,
    ttl: number,
    limit: number,
    blockDuration: number,
    throttlerName: string,
  ): Promise<ThrottlerStorageRecord> {
    try {
      const [totalHits, timeToExpire, isBlocked, timeToBlockExpire] =
        await this.client.throttleIncrement(
          `throttle:hits:${key}`,
          `throttle:block:${key}`,
          ttl,
          limit,
          blockDuration,
        );
      if (this.degraded) {
        this.degraded = false;
        this.logger.log('Redis throttler recovered');
      }
      return {
        totalHits,
        timeToExpire: Math.ceil(timeToExpire / 1000),
        isBlocked: isBlocked === 1,
        timeToBlockExpire: Math.ceil(timeToBlockExpire / 1000),
      };
    } catch (error) {
      if (!this.degraded) {
        this.degraded = true;
        this.logger.warn(
          `Redis throttler unavailable, falling back to memory: ${
            error instanceof Error ? error.message : String(error)
          }`,
        );
      }
      return this.fallback.increment(
        key,
        ttl,
        limit,
        blockDuration,
        throttlerName,
      );
    }
  }

  onApplicationShutdown(): void {
    this.client.disconnect();
  }
}
