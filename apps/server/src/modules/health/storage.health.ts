import { Injectable } from '@nestjs/common';
import { HealthIndicator, HealthIndicatorResult } from '@nestjs/terminus';
import { StorageAdapter } from '../../core/storage/storage.adapter';

@Injectable()
export class StorageHealthIndicator extends HealthIndicator {
  constructor(private readonly storage: StorageAdapter) {
    super();
  }

  async isHealthy(key: string): Promise<HealthIndicatorResult> {
    const start = Date.now();
    try {
      await this.storage.healthCheck();
      return this.getStatus(key, true, { responseTime: Date.now() - start });
    } catch (error) {
      return this.getStatus(key, false, {
        responseTime: Date.now() - start,
        message: (error as Error).message,
      });
    }
  }
}
