import { Controller, Get } from '@nestjs/common';
import { HealthCheck, HealthCheckService } from '@nestjs/terminus';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { DatabaseHealthIndicator } from './database.health';
import { RedisHealthIndicator } from './redis.health';
import { StorageHealthIndicator } from './storage.health';
import { Public } from '../../core/auth/public.decorator';

@ApiTags('健康检查')
@Controller('health')
export class HealthController {
  constructor(
    private readonly health: HealthCheckService,
    private readonly dbHealthIndicator: DatabaseHealthIndicator,
    private readonly redisHealthIndicator: RedisHealthIndicator,
    private readonly storageHealthIndicator: StorageHealthIndicator,
  ) {}

  /**
   * 存活探针：进程活着就返回 200，不查依赖。
   * 依赖故障时不能因此重启容器 —— 重启解决不了数据库挂了的问题。
   */
  @Get('live')
  @Public()
  @ApiOperation({ summary: '存活探针' })
  live() {
    return { status: 'ok', uptime: Math.round(process.uptime()) };
  }

  /**
   * 就绪探针：三项依赖都通过才接收流量。
   * 只查 DB 不够 —— Redis 挂了会话校验全失败，MinIO 挂了上传全失败。
   */
  @Get('ready')
  @Public()
  @HealthCheck()
  @ApiOperation({ summary: '就绪探针（数据库 / Redis / 对象存储）' })
  ready() {
    return this.health.check([
      () => this.dbHealthIndicator.isHealthy('database'),
      () => this.redisHealthIndicator.isHealthy('redis'),
      () => this.storageHealthIndicator.isHealthy('storage'),
    ]);
  }

  /** 兼容旧调用方，等同 ready */
  @Get()
  @Public()
  @HealthCheck()
  @ApiOperation({ summary: '健康检查（等同 /health/ready）' })
  check() {
    return this.ready();
  }
}
