/**
 * 指标端口 —— 只暴露"记一笔"和"渲染"，不暴露 prom-client 的类型。
 *
 * 之所以是同步接口：prom-client 是纯内存操作，异步化只会引入
 * 「构造函数里 init() 没 await」这类竞态（旧实现就踩过：启动头几个请求静默丢指标）。
 */
export interface MetricLabels {
  [key: string]: string | number;
}

export interface MetricsPort {
  readonly enabled: boolean;

  incrementCounter(name: string, labels?: MetricLabels, value?: number): void;

  observeHistogram(name: string, value: number, labels?: MetricLabels): void;

  setGauge(name: string, value: number, labels?: MetricLabels): void;

  /** Prometheus 文本格式；未启用时返回空串 */
  render(): Promise<string>;

  contentType(): string;
}

export const METRICS_PORT = Symbol('METRICS_PORT');
