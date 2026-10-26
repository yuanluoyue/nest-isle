import { Injectable, type NestMiddleware } from '@nestjs/common';
import {
  asyncContextStorage,
  formatTraceparent,
  generateRequestId,
  generateSpanId,
  generateTraceId,
  parseTraceparent,
  type RequestContext,
} from './context/async-context';

/**
 * NestJS 在 FastifyAdapter 下用 middie 包装 middleware，
 * 提供的 res 是 Express 兼容 API（setHeader），不是 Fastify 原生 Reply（header）。
 */
interface MiddieResponse {
  setHeader(name: string, value: string | number | string[]): void;
}

/**
 * 请求上下文中间件 —— 整个可观测性链路的唯一入口。
 *
 * 职责只有三件：
 *   1. 解析 / 生成 W3C traceparent（与外部调用方链路打通）
 *   2. 初始化 AsyncLocalStorage 上下文（traceId / spanId / requestId / ip）
 *   3. 回写响应头，方便前端和网关按 requestId 报障
 *
 * 日志、指标、span 的采集都在 HttpInstrumentationInterceptor 里统一完成，
 * 这样一次请求只计一次时，不会出现三份 duration 互相对不上。
 */
@Injectable()
export class RequestContextMiddleware implements NestMiddleware {
  use(req: Record<string, any>, res: MiddieResponse, next: () => void): void {
    const incoming = req.headers?.['traceparent'];
    const parsed = parseTraceparent(incoming);
    const flags = parsed?.flags ?? '01';

    const traceId = parsed?.traceId ?? generateTraceId();
    // 本服务自己的 span 始终是新 id；外部传入的 spanId 是「父 span」
    const spanId = generateSpanId();
    const requestId =
      (req.headers?.['x-request-id'] as string | undefined) ??
      generateRequestId();

    const ctx: RequestContext = {
      traceId,
      spanId,
      ...(parsed ? { parentSpanId: parsed.spanId } : {}),
      requestId,
      ip: req.ip,
      method: req.method,
      url: (req.url ?? '/').split('?')[0],
    };

    res.setHeader('traceparent', formatTraceparent(traceId, spanId, flags));
    res.setHeader('x-trace-id', traceId);
    res.setHeader('x-request-id', requestId);

    asyncContextStorage.run(ctx, () => next());
  }
}
