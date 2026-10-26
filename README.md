# Nest Isle

NestJS + React 的 SaaS 底座：**一个后端 + 两个前端**（C 端产品站 / 管理后台），可观测性可插拔，容器化与裸机部署都走同一条路径。

> 定位说清楚：这是 **SaaS starter**，不是「万能后台」。第一天你就能注册、登录、看控制台、抓指标；要收钱还得接支付（见 [docs/ROADMAP-saas.md](docs/ROADMAP-saas.md)）。

## 技术栈

| | |
| --- | --- |
| 后端 | NestJS 11 + Fastify · Drizzle ORM + PostgreSQL 16 · Redis · MinIO · JWT 双 Token · Swagger |
| C 端 | React 19 + Vite 6 + Tailwind CSS 4 · Zustand · React Router 7 |
| 后台 | React 19 + Vite 6 + Ant Design 6 · form-render（表单设计器） |
| 可观测 | Winston（stdout JSON）· prom-client · OpenTelemetry（可选） |
| 交付 | Docker 多阶段构建 · compose 一条命令启动 · GitHub Actions |

## 目录

```
nest-isle/
├── apps/
│   ├── server/        NestJS API（26 个模块，含 RBAC / AI / 表单引擎）
│   ├── web/           C 端：落地页、定价、注册登录、控制台、账户设置
│   └── admin/         管理后台：用户/角色/菜单/字典/日志/任务/AI/表单
├── docker/
│   ├── docker-compose.yml              全栈
│   ├── docker-compose.observability.yml Prometheus + Grafana + Tempo（组合启动）
│   └── dev.sh                           up / obs / infra / down / logs
├── docs/
│   ├── observability.md   三档可插拔怎么用、怎么换实现
│   └── ROADMAP-saas.md    从底座到「能收钱的 SaaS」的分阶段计划
└── .github/workflows/ci.yml  typecheck + 单测 + 构建 + compose 冒烟
```

## 快速开始

### 一条命令（Docker）

```bash
cp docker/.env.example docker/.env   # 改掉 JWT_SECRET
docker compose -f docker/docker-compose.yml up -d --build
```

启动即自动执行数据库迁移与种子数据，无需手工步骤。

| 入口 | 地址 | 账号 |
| --- | --- | --- |
| C 端 | http://localhost:8080 | 自行注册 |
| 管理后台 | http://localhost:5173 | `admin` / `123456` |
| API | http://localhost:3000/api/v1 | — |
| Swagger | http://localhost:3000/api-docs | 生产默认关闭（`SWAGGER_ENABLED=true` 打开） |

带可观测性（Grafana 看板已预置）：

```bash
pnpm docker:obs     # Grafana http://localhost:3001 (admin/admin)
```

### 本地开发

```bash
pnpm install
pnpm docker:dev                 # 只起 Postgres / Redis / MinIO
cp apps/server/.env.example apps/server/.env
pnpm db:migrate && pnpm db:seed

pnpm server:dev                 # :3000
pnpm web:dev                    # :5174
pnpm admin:dev                  # :5173
```

## 配置分三层（重要）

| 层 | 放哪 | 例子 |
| --- | --- | --- |
| 业务常量 | 代码：`apps/server/src/config/app.constants.ts` | 应用名、数据库名、默认桶、默认角色 code |
| 连接信息 | 环境变量，**生产缺失直接拒绝启动** | `JWT_SECRET`、`DB_*`、`REDIS_*`、`MINIO_*` |
| 运行时可变 | 数据库 `sys_config` 表 | 运营可改的开关与文案 |

**不再做命名派生。** 旧版本用 `APP_NAME` 推导 `DB_NAME` / `JWT_SECRET` / `MINIO_BUCKET`，
问题有三个：同一个事实有 4 处来源、改名时不知道谁会跟着变、`JWT_SECRET` 的默认值可被推导等于密钥公开。
现在同一个事实只有一个显式来源，`JWT_SECRET` 在生产环境缺失或短于 16 位会直接抛错退出。

## 可观测性

```bash
OBSERVABILITY=none | stdout | otel
```

- `stdout`（默认）：`/api/v1/metrics` 供 Prometheus 抓取，日志 JSON 进 stdout
- `otel`：额外用 OTel SDK 推 OTLP 到 Tempo/Jaeger，采样率由 `OTEL_TRACES_SAMPLER_ARG` 控制
- 日志只出 stdout（容器不写文件），敏感字段统一脱敏，`traceId` / `requestId` 自动串起日志、指标与链路

实现是 `MetricsPort` / `TracerPort` 两个端口 + 可替换 provider，换 DataDog 之类的实现不用改业务代码。详见 [docs/observability.md](docs/observability.md)。

## 健康检查

| 端点 | 用途 |
| --- | --- |
| `/api/v1/health/live` | 存活：进程活着就 200，不查依赖（依赖挂了重启容器没用） |
| `/api/v1/health/ready` | 就绪：Postgres / Redis / MinIO 三项全通 |

## 常用命令

| 命令 | 说明 |
| --- | --- |
| `pnpm dev` | 三个应用并行开发 |
| `pnpm typecheck` / `pnpm test` / `pnpm build` | 与 CI 完全一致 |
| `pnpm ci` | typecheck + test + build |
| `pnpm db:generate` / `db:migrate` / `db:seed` / `db:studio` | 数据库 |
| `pnpm docker:up` / `docker:obs` / `docker:down` / `docker:logs` | 容器编排 |

## 功能模块

| 模块 | 说明 |
| --- | --- |
| 认证 | 登录（验证码可选）、C 端注册、JWT 双 Token 无感刷新、会话存 Redis、强制下线 |
| RBAC | 用户-角色-菜单，动态菜单 + 按钮级权限 |
| 用户/角色/菜单/字典/通知/配置 | 完整 CRUD，操作审计 |
| 定时任务 | Cron 调度、启停、立即执行、执行日志 |
| 文件 | `StorageAdapter` 抽象 + MinIO 实现 |
| AI | 供应商/模型/Prompt 管理、Playground（SSE 流式）、调用日志 |
| 表单引擎 | 可视化设计器、数据源（字典/静态/API）、记录与版本 |
| 站内信 | WebSocket 实时推送（nginx 已配 upgrade 透传） |

## 数据与性能

- **索引**：初始迁移内置 47 个索引。`sys_user.username` / `email` 用**部分唯一索引**（`WHERE deleted_at IS NULL`），既挡住并发重复注册，又保留软删除后复用用户名/邮箱的能力。
- **分页**：总数走 SQL `count()`，不把结果集拉回 Node 再数长度。
- **压缩**：`@fastify/compress` 对 ≥1 KB 的响应走 gzip；SSE（AI 流式输出）自动跳过，避免缓冲破坏流式语义。
- **连接池**：`DB_POOL_MAX` / `DB_POOL_IDLE_TIMEOUT` / `DB_POOL_CONNECT_TIMEOUT` / `DB_POOL_MAX_LIFETIME` 可调，多副本按 `副本数 × DB_POOL_MAX < PG max_connections` 规划。
- **前端**：首屏只加载 Landing；定价、登录、注册、控制台按路由懒加载；路由切换用骨架屏而不是转圈，避免布局抖动。

## 安全基线

限流（全局 200/min，登录注册 10/min）· helmet · CORS 白名单 · 验证码存 Redis（多副本可用）·
API 数据源 SSRF 防护（域名白名单 + 内网拦截 + 5s 超时）· 敏感字段日志脱敏 · 非 root 运行容器 ·
生产缺密钥拒绝启动。

## 已知边界

- 没有支付与额度：见路线图 Phase 1 / 2
- 没有邮件通道：注册后不发验证邮件，找回密码未实现（Phase 0）
- 没有 i18n：文案目前是中文
- 营销页主包 ~257 kB（gzip 87 kB），大头是 Landing 自身的 JSX，下一步可做预渲染或内容分块
- 没有数据权限（按部门过滤）：`sys_dept` 表与用户 `deptId` 还在，但缺 `@DataScope` 等价物

## License

MIT
