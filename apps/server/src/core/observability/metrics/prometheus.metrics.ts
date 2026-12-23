import {
  Registry,
  Counter,
  Histogram,
  Gauge,
  collectDefaultMetrics,
  type Metric,
} from 'prom-client';
import type { MetricLabels, MetricsPort } from '../ports/metrics.port';

/**
 * Prometheus（拉取模式）实现。
 *
 * 和 OTel 推送模式的关系：
 *   - 指标：由 Prometheus 主动来 /metrics 抓，容器里无需额外 exporter；
 *   - 链路：由 OTel SDK 推 OTLP 到 Tempo/Jaeger（见 otel.tracer.ts）。
 * 两套各走各的，不重复造管道。
 */
export class PrometheusMetrics implements MetricsPort {
  readonly enabled = true;

  private readonly registry = new Registry();
  private readonly httpMetrics: Metric[] = [];
  private readonly counters = new Map<string, Counter<string>>();
  private readonly histograms = new Map<string, Histogram<string>>();
  private readonly gauges = new Map<string, Gauge<string>>();
  /** 记录每个指标首次创建时的 label 集合，后续统一补齐，避免 prom-client 的 label 不一致报错 */
  private readonly labelNames = new Map<string, string[]>();

  constructor(private readonly serviceName: string) {
    collectDefaultMetrics({ register: this.registry });

    const httpLabels = ['method', 'route', 'status'];
    this.labelNames.set('http_requests_total', httpLabels);
    this.labelNames.set('http_request_duration_seconds', httpLabels);

    // 预先注册 HTTP 指标并放进缓存，否则 incrementCounter/observeHistogram
    // 会按同名再 new 一次，prom-client 直接抛「already been registered」
    const httpCounter = new Counter({
      name: 'http_requests_total',
      help: 'Total number of HTTP requests',
      labelNames: httpLabels,
      registers: [this.registry],
    });
    const httpHistogram = new Histogram({
      name: 'http_request_duration_seconds',
      help: 'Duration of HTTP requests in seconds',
      labelNames: httpLabels,
      buckets: [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10],
      registers: [this.registry],
    });
    this.counters.set('http_requests_total', httpCounter);
    this.histograms.set('http_request_duration_seconds', httpHistogram);
    this.httpMetrics.push(httpCounter, httpHistogram);

    // 服务名作为常量标签，方便多服务共用一套 Prometheus
    this.registry.setDefaultLabels({ service: this.serviceName });
  }

  private normalize(
    name: string,
    labels?: MetricLabels,
  ): Record<string, string> {
    const declared = this.labelNames.get(name);
    if (!declared) return {};
    const record: Record<string, string> = {};
    for (const key of declared) {
      record[key] = String(labels?.[key] ?? '');
    }
    return record;
  }

  private ensureLabels(
    name: string,
    labels?: MetricLabels,
  ): Record<string, string> {
    if (!this.labelNames.has(name) && labels) {
      // 首次创建：label 名字集合固定下来，后续一律补齐，避免 prom-client 报 label 不一致
      this.labelNames.set(name, Object.keys(labels).sort());
    }
    return this.normalize(name, labels);
  }

  incrementCounter(name: string, labels?: MetricLabels, value = 1): void {
    let counter = this.counters.get(name);
    if (!counter) {
      counter = new Counter({
        name,
        help: name,
        labelNames: labels ? Object.keys(labels) : [],
        registers: [this.registry],
      });
      this.counters.set(name, counter);
    }
    const labelValues = this.ensureLabels(name, labels);
    if (Object.keys(labelValues).length > 0) counter.inc(labelValues, value);
    else counter.inc(value);
  }

  observeHistogram(name: string, value: number, labels?: MetricLabels): void {
    let histogram = this.histograms.get(name);
    if (!histogram) {
      histogram = new Histogram({
        name,
        help: name,
        labelNames: labels ? Object.keys(labels) : [],
        buckets: [0.01, 0.05, 0.1, 0.3, 0.5, 1, 2, 5, 10],
        registers: [this.registry],
      });
      this.histograms.set(name, histogram);
    }
    const labelValues = this.ensureLabels(name, labels);
    if (Object.keys(labelValues).length > 0)
      histogram.observe(labelValues, value);
    else histogram.observe(value);
  }

  setGauge(name: string, value: number, labels?: MetricLabels): void {
    let gauge = this.gauges.get(name);
    if (!gauge) {
      gauge = new Gauge({
        name,
        help: name,
        labelNames: labels ? Object.keys(labels) : [],
        registers: [this.registry],
      });
      this.gauges.set(name, gauge);
    }
    const labelValues = this.ensureLabels(name, labels);
    if (Object.keys(labelValues).length > 0) gauge.set(labelValues, value);
    else gauge.set(value);
  }

  async render(): Promise<string> {
    return this.registry.metrics();
  }

  contentType(): string {
    return this.registry.contentType;
  }
}
