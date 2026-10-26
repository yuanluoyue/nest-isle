import { Global, Module } from '@nestjs/common';
import { DatabaseModule } from '../../database/database.module';
import { TenantService } from './tenant.service';

/**
 * @Global：任何模块都能直接注入 TenantService，
 * 将来给业务表加 tenant_id 时，写入点不需要额外 imports。
 */
@Global()
@Module({
  imports: [DatabaseModule],
  providers: [TenantService],
  exports: [TenantService],
})
export class TenantModule {}
