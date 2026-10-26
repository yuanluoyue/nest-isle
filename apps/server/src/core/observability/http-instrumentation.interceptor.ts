import {
  Inject,
  Injectable,
  type CallHandler,
  type ExecutionContext,
  type NestInterceptor,
} from '@nestjs/common';
import { performance } from 'perf_hooks';
import { type Observable, tap } from 'rxjs';
import { LoggerService } from './logger/logger.service';
import { setContext } from './context/async-context';
import { METRICS_PORT, type MetricsPort } from './ports/metrics.port';
import {
  TRACER_PORT,
  type TracerPort,
  type SpanHandle,
} from './ports/tracer.port';
import type { AuthenticatedRequest } from '../../types/auth-request';

/** 不采集 access log / 指标 / span 的路径 */
const SKIP_PATHS = ['/metrics', '/health'];

function shouldSkip(url: string): boolean {
  return SKIP_PATHS.some(
    (prefix) => url.startsWith(prefix) || url.includes(prefix),
  );
}

/** Fastify: request.routeOptions.url => /api/v1/user/:id（避免高基数标签） */
function getRoutePattern(request: AuthenticatedRequest): string {
  const routeOptions = (
    request as unknown as { routeOptions?: { url?: string } }
  ).routeOptions;
  return routeOptions?.url ?? (request.url ?? '/').split('?')[0];
}

/**
 * HTTP 仪表拦截器 —— 日志 / 指标 / 链路三件事，一次计时，一次采集。
 *
 * 旧实现是三个独立拦截器各自计一遍时，问题：
 *   - 三份 duration 天然不一致，排障时对不上；
 *   - getRoutePattern 复制三份，改一处漏两处；
 *   - 成功时状态码硬编码 200，201/204 的 access log 全是假的。
 *
 * 现在三者共享同一个 status 和 duration，且出口是可替换的 port。
 */
@Injectable()
export class HttpInstrumentationInterceptor implements NestInterceptor {
  constructor(
    private readonly logger: LoggerService,
    @Inject(METRICS_PORT) private readonly metrics: MetricsPort,
    @Inject(TRACER_PORT) private readonly tracer: TracerPort,
  ) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const url = (request.url ?? '/').split('?')[0];

    if (shouldSkip(url)) return next.handle();

    const method = request.method ?? 'UNKNOWN';
    const route = getRoutePattern(request);
    setContext({ route });

    let span: SpanHandle | null = null;
    if (this.tracer.enabled) {
      const incoming = request.headers?.['traceparent'];
      span = this.tracer.startHttpSpan(
        `HTTP ${method} ${route}`,
        Array.isArray(incoming) ? incoming[0] : incoming,
      );
      setContext({
        traceId: span.ids.traceId,
        spanId: span.ids.spanId,
        ...(span.ids.parentSpanId
          ? { parentSpanId: span.ids.parentSpanId }
          : {}),
      });
    }

    const start = performance.now();

    const finish = (status: number) => {
      const duration = Number((performance.now() - start).toFixed(2));
      const statusBucket = `${Math.floor(status / 100)}xx`;

      this.logger.http({ method, route, status, duration });

      this.metrics.incrementCounter('http_requests_total', {
        method,
        route,
        status: statusBucket,
      });
      this.metrics.observeHistogram(
        'http_request_duration_seconds',
        duration / 1000,
        { method, route, status: statusBucket },
      );

      span?.end(status >= 500 ? 'error' : 'ok', {
        'http.method': method,
        'http.route': route,
        'http.status_code': status,
      });
    };

    const readStatus = (): number => {
      const response = context.switchToHttp().getResponse<{
        statusCode?: number;
      }>();
      return response?.statusCode ?? 200;
    };

    return next.handle().pipe(
      tap({
        next: () => finish(readStatus()),
        error: (error: unknown) =>
          finish((error as { status?: number })?.status ?? 500),
      }),
    );
  }
}
