import type { SpanIds, SpanHandle, TracerPort } from '../ports/tracer.port';

/** OBSERVABILITY≠otel 时使用：不创建 span，也不导出 */
export class NoopTracer implements TracerPort {
  readonly enabled = false;

  startHttpSpan(): SpanHandle {
    const ids: SpanIds = {
      traceId: '00000000000000000000000000000000',
      spanId: '0000000000000000',
    };
    return { ids, end: () => undefined };
  }

  currentIds(): SpanIds | null {
    return null;
  }

  async shutdown(): Promise<void> {
    // noop
  }
}
