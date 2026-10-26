import {
  SpanKind,
  SpanStatusCode,
  context,
  propagation,
  trace,
} from '@opentelemetry/api';
import type { SpanIds, SpanHandle, TracerPort } from '../ports/tracer.port';

/**
 * OTel 实现。
 *
 * 只做两件事：开 span、结束 span。协议序列化、批量上传、重试、采样
 * 全部交给 SDK —— 旧实现手写 OTLP JSON、每个 span 发一次 fetch、
 * 无采样无批量，是自己造了一个必然没人维护的小轮子。
 */
export class OtelTracer implements TracerPort {
  readonly enabled = true;

  constructor(private readonly serviceName: string) {}

  startHttpSpan(name: string, incomingTraceparent?: string): SpanHandle {
    const tracer = trace.getTracer(this.serviceName);

    let parentContext = context.active();
    if (incomingTraceparent) {
      // 用 W3C propagator 提取父上下文，保证和上游服务的 traceId 一致
      parentContext = propagation.extract(parentContext, {
        traceparent: incomingTraceparent,
      });
    }

    const span = tracer.startSpan(
      name,
      { kind: SpanKind.SERVER },
      parentContext,
    );
    const spanContext = span.spanContext();

    const ids: SpanIds = {
      traceId: spanContext.traceId,
      spanId: spanContext.spanId,
    };

    return {
      ids,
      end: (status, attributes) => {
        if (attributes) span.setAttributes(attributes);
        span.setStatus({
          code: status === 'ok' ? SpanStatusCode.OK : SpanStatusCode.ERROR,
        });
        span.end();
      },
    };
  }

  currentIds(): SpanIds | null {
    const span = trace.getActiveSpan();
    if (!span) return null;
    const spanContext = span.spanContext();
    return { traceId: spanContext.traceId, spanId: spanContext.spanId };
  }

  async shutdown(): Promise<void> {
    // SDK 的生命周期由 instrumentation.ts 统一管理
  }
}
