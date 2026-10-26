import { Injectable } from '@nestjs/common';
import { HealthIndicator, HealthIndicatorResult } from '@nestjs/terminus';
import { CacheService } from '../../core/cache/cache.service';

@Injectable()
export class RedisHealthIndicator extends HealthIndicator {
  constructor(private readonly cacheService: CacheService) {
    super();
  }

  async isHealthy(key: string): Promise<HealthIndicatorResult> {
    const start = Date.now();
    try {
      await this.cacheService.ping();
      return this.getStatus(key, true, { responseTime: Date.now() - start });
    } catch (error) {
      return this.getStatus(key, false, {
        responseTime: Date.now() - start,
        message: (error as Error).message,
      });
    }
  }
}
