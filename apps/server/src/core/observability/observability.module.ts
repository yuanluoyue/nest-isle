import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { WinstonModule } from 'nest-winston';
import { createWinstonConfig } from './logger/transport';
import { LoggerService } from './logger/logger.service';
import { LogExceptionFilter } from './logger/logger.filter';
import { MetricsController } from './metrics/metrics.controller';
import { NoopMetrics } from './metrics/noop.metrics';
import { PrometheusMetrics } from './metrics/prometheus.metrics';
import { NoopTracer } from './tracing/noop.tracer';
import { OtelTracer } from './tracing/otel.tracer';
import { METRICS_PORT, type MetricsPort } from './ports/metrics.port';
import { TRACER_PORT, type TracerPort } from './ports/tracer.port';
import { HttpInstrumentationInterceptor } from './http-instrumentation.interceptor';
import { RequestContextMiddleware } from './request-context.middleware';
import { APP_NAME } from '../../config/app.constants';

export type ObservabilityMode = 'none' | 'stdout' | 'otel';

/**
 * 可观测性总装配。
 *
 * 一个开关（OBSERVABILITY）决定三件事：
 *   none   → 不采集指标/链路，日志只留 warn/error
 *   stdout → 指标开（/metrics 拉取），链路关，结构化日志进 stdout（容器默认）
 *   otel   → 指标开 + 链路推 OTLP，日志进 stdout
 *
 * 业务代码只依赖 LoggerService，不感知具体实现；
 * 需要自定义实现时替换 METRICS_PORT / TRACER_PORT 的 provider 即可，
 * 不用改任何业务模块。
 */
@Global()
@Module({
  imports: [WinstonModule.forRoot(createWinstonConfig())],
  controllers: [MetricsController],
  providers: [
    LoggerService,
    LogExceptionFilter,
    RequestContextMiddleware,
    HttpInstrumentationInterceptor,
    {
      provide: METRICS_PORT,
      inject: [ConfigService],
      useFactory: (config: ConfigService): MetricsPort => {
        const mode = config.get<ObservabilityMode>(
          'observability.mode',
          'stdout',
        );
        if (mode === 'none') return new NoopMetrics();
        return new PrometheusMetrics(
          config.get<string>('observability.serviceName', APP_NAME),
        );
      },
    },
    {
      provide: TRACER_PORT,
      inject: [ConfigService],
      useFactory: (config: ConfigService): TracerPort => {
        const mode = config.get<ObservabilityMode>(
          'observability.mode',
          'stdout',
        );
        if (mode !== 'otel') return new NoopTracer();
        return new OtelTracer(
          config.get<string>('observability.serviceName', APP_NAME),
        );
      },
    },
  ],
  exports: [
    LoggerService,
    LogExceptionFilter,
    HttpInstrumentationInterceptor,
    RequestContextMiddleware,
    METRICS_PORT,
    TRACER_PORT,
  ],
})
export class ObservabilityModule {}
