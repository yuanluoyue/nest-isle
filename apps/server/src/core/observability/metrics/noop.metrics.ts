import type { MetricLabels, MetricsPort } from '../ports/metrics.port';

/** OBSERVABILITY=none 时使用：所有指标操作都是空转 */
export class NoopMetrics implements MetricsPort {
  readonly enabled = false;

  incrementCounter(
    _name: string,
    _labels?: MetricLabels,
    _value?: number,
  ): void {}

  observeHistogram(
    _name: string,
    _value: number,
    _labels?: MetricLabels,
  ): void {}

  setGauge(_name: string, _value: number, _labels?: MetricLabels): void {}

  async render(): Promise<string> {
    return '';
  }

  contentType(): string {
    return 'text/plain; version=0.0.4';
  }
}
