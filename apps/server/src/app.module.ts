import {
  Module,
  type MiddlewareConsumer,
  type NestModule,
} from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import configuration from './config/configuration';
import { DatabaseModule } from './database/database.module';
import { HealthModule } from './modules/health/health.module';
import { AuthModule } from './core/auth/auth.module';
import { JwtAuthGuard } from './core/auth/jwt-auth.guard';
import { PermissionsGuard } from './core/auth/permissions.guard';
import { CacheModule } from './core/cache/cache.module';
import { RedisThrottlerStorage } from './core/cache/redis-throttler.storage';
import { ObservabilityModule } from './core/observability/observability.module';
import { RequestContextMiddleware } from './core/observability/request-context.middleware';
import { QueueModule } from './core/queue/queue.module';
import { StorageModule } from './core/storage/storage.module';
import { EmailModule } from './core/email/email.module';
import { PaymentModule } from './core/payment/payment.module';
import { AuditModule } from './core/audit/audit.module';
import { TenantModule } from './core/tenant/tenant.module';
import { AuthFeatureModule } from './modules/auth/auth.module';
import { SystemModule } from './modules/system/system.module';
import { MonitorModule } from './modules/monitor/monitor.module';
import { FileModule } from './modules/file/file.module';
import { DashboardModule } from './modules/dashboard/dashboard.module';
import { AiModule } from './modules/ai/ai.module';
import { FormFeatureModule } from './modules/form/form.module';
import { BillingModule } from './modules/billing/billing.module';
import { NotificationModule } from './modules/notification/notification.module';
import { SearchModule } from './modules/search/search.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      load: [configuration],
      envFilePath: ['.env.local', '.env'],
    }),
    // 全局基础限流；登录/注册在控制器上单独收紧
    // 计数放 Redis，多副本共享阈值；对象形式才能传自定义 storage
    ThrottlerModule.forRootAsync({
      inject: [ConfigService, RedisThrottlerStorage],
      useFactory: (config: ConfigService, storage: RedisThrottlerStorage) => ({
        throttlers: [
          {
            ttl: config.get<number>('throttle.ttlSeconds', 60) * 1000,
            limit: config.get<number>('throttle.limit', 200),
          },
        ],
        storage,
      }),
    }),
    DatabaseModule,
    HealthModule,
    CacheModule,
    ObservabilityModule,
    QueueModule,
    StorageModule,
    // @Global：任何模块都能注入 EmailService，不用逐个 imports
    EmailModule,
    // @Global：注入 PAYMENT_PROVIDER（当前 mock，含验签）
    PaymentModule,
    // @Global：数据变更账本，任何模块的 update 都能直接注入 ChangeLogService
    AuditModule,
    // @Global：组织上下文。单组织模式下只有一行数据，用于白标名称/Logo
    TenantModule,
    AuthModule,
    AuthFeatureModule,
    SystemModule,
    MonitorModule,
    FileModule,
    DashboardModule,
    AiModule,
    FormFeatureModule,
    BillingModule,
    NotificationModule,
    SearchModule,
  ],
  providers: [
    // 顺序即执行顺序：先限流，再认证，最后授权
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: PermissionsGuard },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(RequestContextMiddleware).forRoutes('*');
  }
}
