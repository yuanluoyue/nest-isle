export interface SpanIds {
  traceId: string;
  spanId: string;
  /** 外部调用方传入的父 span（W3C traceparent） */
  parentSpanId?: string;
}

export interface SpanHandle {
  ids: SpanIds;
  /** 标记成功 / 失败并结束 span */
  end(
    status: 'ok' | 'error',
    attributes?: Record<string, string | number>,
  ): void;
}

/**
 * 链路端口。
 *
 * 只做「开一个 HTTP span + 结束它」，不自己实现 OTLP 协议、不做批量上传队列 ——
 * 那些交给 OTel SDK。旧实现手写 166 行 JSON 拼装 + 每个 span 一次 fetch，
 * 既没有采样也没有批量，属于典型的「看起来高级，实际不可用」。
 */
export interface TracerPort {
  readonly enabled: boolean;

  startHttpSpan(name: string, incomingTraceparent?: string): SpanHandle;

  /** 当前活动 span 的 id，供日志关联；未启用时返回 null */
  currentIds(): SpanIds | null;

  shutdown(): Promise<void>;
}

export const TRACER_PORT = Symbol('TRACER_PORT');
