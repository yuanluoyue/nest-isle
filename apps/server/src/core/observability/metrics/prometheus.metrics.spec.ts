import { PrometheusMetrics } from './prometheus.metrics';

describe('PrometheusMetrics', () => {
  it('预注册的 HTTP 指标重复累加不会抛重复注册错误', () => {
    const metrics = new PrometheusMetrics('test-service');
    const labels = { method: 'GET', route: '/api/v1/health', status: '2xx' };

    expect(() => {
      metrics.incrementCounter('http_requests_total', labels);
      metrics.incrementCounter('http_requests_total', labels);
      metrics.observeHistogram('http_request_duration_seconds', 0.05, labels);
      metrics.observeHistogram('http_request_duration_seconds', 0.08, labels);
    }).not.toThrow();
  });

  it('自定义指标首次创建后缓存复用，并补齐缺失 label', async () => {
    const metrics = new PrometheusMetrics('test-service');

    expect(() => {
      metrics.incrementCounter('biz_total', { type: 'a' });
      metrics.incrementCounter('biz_total', { type: 'b', extra: 'x' });
      metrics.setGauge('biz_gauge', 1, { type: 'a' });
      metrics.setGauge('biz_gauge', 2);
    }).not.toThrow();

    const output = await metrics.render();
    expect(output).toContain('biz_total');
    expect(output).toContain('biz_gauge');
  });
});
