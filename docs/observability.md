# 可观测性

一个环境变量控制全部，业务代码不感知实现。

```bash
OBSERVABILITY=none    # 不采集指标/链路，日志只留 warn/error
OBSERVABILITY=stdout  # 默认：/metrics 可抓 + 结构化日志进 stdout
OBSERVABILITY=otel    # 上面两项 + 链路推 OTLP（Tempo / Jaeger / 任何 OTLP 后端）
```

## 三种形态各自负责什么

| | 指标 | 链路 | 日志 |
| --- | --- | --- | --- |
| `none` | ✗ | ✗ | 仅 warn/error，stdout |
| `stdout` | Prometheus 拉 `/api/v1/metrics` | ✗ | JSON，stdout |
| `otel` | 同上 | OTLP 推送，采样率 `OTEL_TRACES_SAMPLER_ARG` | JSON，stdout |

设计上刻意把「指标」和「链路」分成两条管道：

- **指标走拉取**（prom-client + Prometheus scrape）。容器里不需要额外 exporter，Prometheus 挂了也不影响业务。
- **链路走推送**（OTel SDK + OTLP）。这是唯一需要 SDK 参与的部分，所以只在 `otel` 模式下 `startOtel()` 才真正执行，其余模式连 SDK 都不初始化。

## 代码结构

```
core/observability/
  ports/metrics.port.ts          MetricsPort（同步接口，避免异步 init 竞态）
  ports/tracer.port.ts           TracerPort（开 span / 结束 span）
  metrics/prometheus.metrics.ts  拉取实现
  metrics/noop.metrics.ts        none 模式空实现
  tracing/otel.tracer.ts         基于 @opentelemetry/api
  tracing/noop.tracer.ts         空实现
  request-context.middleware.ts  唯一入口：解析 traceparent、写 ALS 上下文
  http-instrumentation.interceptor.ts  一次计时 → 日志 + 指标 + span
  observability.module.ts        按 mode 装配 provider
```

要换实现（比如换成 DataDog / 阿里云 ARMS），只需替换 `METRICS_PORT` / `TRACER_PORT` 的 provider，业务模块一行都不用改。

## 日志

默认只写 stdout，JSON 一行一条：

```json
{"level":"info","message":"GET /api/v1/auth/profile 200","module":"HTTP","action":"GET /api/v1/auth/profile","traceId":"4bf9...","requestId":"...","userId":"...","duration":12.4}
```

- 开发环境自动彩色可读（`LOG_PRETTY=true`）
- `LOG_TO_FILE=true` 才会写文件（不建议在容器里开：不落卷会丢，落卷要自己管轮转）
- 敏感字段（password/token/authorization/cookie…）在 `LoggerService` 里统一脱敏

**日志采集**：因为只出 stdout，任何采集器都能用。两种常见做法：

1. Grafana Alloy / Vector + Docker socket，抓所有容器的 stdout（推荐的通用方案）
2. `docker compose logs -f server > app.log` 加 promtail/tail 读文件（单机临时方案）

本仓库不预置 promtail：它默认读 `/var/lib/docker/containers`，在 Docker Desktop（Windows/macOS）上挂不到，属于「配了但永远没数据」的假集成。

## 本地起一套看板

```bash
pnpm docker:obs     # 全栈 + Prometheus + Grafana + Tempo
```

- Grafana <http://localhost:3001>（admin/admin），已预置 `Nest Isle / HTTP Overview` 看板
- 要在 Grafana 看到链路，把 `OBSERVABILITY` 改成 `otel` 后重启 server

```bash
OBSERVABILITY=otel docker compose -f docker/docker-compose.yml \
  -f docker/docker-compose.observability.yml up -d
```

## 已知边界

- 指标是 `prom-client` 直方图，没有 exemplar，所以 Grafana 里点不开「指标 → 链路」跳转
- 链路只覆盖 HTTP 入口 span；要数据库/Redis 的子 span，加 `@opentelemetry/auto-instrumentations-node` 并在 `instrumentation.ts` 里传给 SDK
- SSRF 防护只拦字面量内网地址，不防 DNS rebinding（需要出口代理或 egress 策略）
