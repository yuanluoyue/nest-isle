import { loadEnv } from './config/load-env';
import { APP_NAME } from './config/app.constants';

/**
 * ⚠️ 这个文件必须是 main.ts 的第一个 import。
 *
 * OTel SDK 必须在 http / 数据库驱动被 require 之前完成注册，
 * 否则自动埋点与上下文传播会失效。CJS 的 require 顺序与 import 声明顺序一致，
 * 所以「放在第一行」这件事本身是约定，不是风格问题。
 */
loadEnv();

import { NodeSDK } from '@opentelemetry/sdk-node';
import { OTLPTraceExporter } from '@opentelemetry/exporter-trace-otlp-http';
import { resourceFromAttributes } from '@opentelemetry/resources';
import {
  ParentBasedSampler,
  TraceIdRatioBasedSampler,
} from '@opentelemetry/sdk-trace-base';

let sdk: NodeSDK | null = null;

export function isOtelEnabled(): boolean {
  return (process.env.OBSERVABILITY ?? 'stdout').toLowerCase() === 'otel';
}

export function getOtelSdk(): NodeSDK | null {
  return sdk;
}

/**
 * 只在 OBSERVABILITY=otel 时启动 SDK。
 * 其余模式完全跳过 —— 不引入 SDK 的上下文管理器，也不产生任何导出流量。
 */
export function startOtel(): void {
  if (!isOtelEnabled() || sdk) return;

  const endpoint =
    process.env.OTEL_EXPORTER_OTLP_ENDPOINT ?? 'http://localhost:4318';
  const serviceName = process.env.OTEL_SERVICE_NAME ?? APP_NAME;
  const parsedRatio = Number(process.env.OTEL_TRACES_SAMPLER_ARG ?? '0.1');
  const ratio = Number.isFinite(parsedRatio) ? parsedRatio : 0.1;

  sdk = new NodeSDK({
    resource: resourceFromAttributes({
      'service.name': serviceName,
      'deployment.environment': process.env.NODE_ENV ?? 'development',
    }),
    traceExporter: new OTLPTraceExporter({ url: `${endpoint}/v1/traces` }),
    // 采样：父采样优先，根 span 按比例采。生产别开 100%，会先被存储成本打醒。
    sampler: new ParentBasedSampler({
      root: new TraceIdRatioBasedSampler(ratio),
    }),
  });

  sdk.start();

  const shutdown = () => {
    void sdk?.shutdown().catch(() => undefined);
  };
  process.once('SIGTERM', shutdown);
  process.once('SIGINT', shutdown);
}

startOtel();
