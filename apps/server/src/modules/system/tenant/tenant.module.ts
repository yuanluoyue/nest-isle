import { Module } from '@nestjs/common';
import { TenantController } from './tenant.controller';

/**
 * 组织信息维护（feature 模块）。
 * 核心的 TenantService 在 core/tenant，是 @Global 的，这里不需要再 import。
 */
@Module({
  controllers: [TenantController],
})
export class TenantFeatureModule {}
