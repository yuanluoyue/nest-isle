import { Global, Module } from '@nestjs/common';
import { CacheService } from './cache.service';
import { RedisCacheService } from './redis-cache.service';
import { RedisThrottlerStorage } from './redis-throttler.storage';

@Global()
@Module({
  providers: [
    {
      provide: CacheService,
      useClass: RedisCacheService,
    },
    RedisThrottlerStorage,
  ],
  exports: [CacheService, RedisThrottlerStorage],
})
export class CacheModule {}
