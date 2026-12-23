# Nest Isle

NestJS + React 的 SaaS 底座：**一个后端 + 两个前端**（C 端产品站 / 管理后台），可观测性可插拔，容器化与裸机部署都走同一条路径。

> 定位说清楚：这是 **SaaS starter**，不是「万能后台」。第一天你就能注册、登录、看控制台、抓指标；要收钱还得接支付（见 [docs/ROADMAP-saas.md](docs/ROADMAP-saas.md)）。

## 技术栈

| | |
| --- | --- |
| 后端 | NestJS 11 + Fastify · Drizzle ORM + PostgreSQL 16 · Redis · MinIO · JWT 双 Token · Swagger |
| C 端 | React 19 + Vite 8 + Tailwind CSS 4 · Zustand · React Router 7 |
| 后台 | React 19 + Vite 8 + Ant Design 6 · form-render（表单设计器） |
| 可观测 | Winston（stdout JSON）· prom-client · OpenTelemetry（可选） |
| 交付 | Docker 多阶段构建 · compose 一条命令启动 · 本地 `pnpm ci` 一键校验 |

## 目录

```
nest-isle/
├── project.config.json  项目身份唯一来源（名称/库名/桶名/默认账号/品牌文案）
├── scripts/
│   ├── init-project.mjs            按 project.config.json 同步所有身份相关文件
│   ├── check-identity-residue.mjs  检查源码里是否还有硬编码品牌/库名
│   └── check-bundle-budget.mjs     前端产物体积预算检查
├── apps/
│   ├── server/        NestJS API（26 个模块，含 RBAC / AI / 表单引擎）
│   ├── web/           C 端：落地页、定价、注册登录、控制台、账户设置
│   └── admin/         管理后台：用户/角色/菜单/字典/日志/任务/AI/表单
├── docker/
│   ├── docker-compose.yml              全栈
│   ├── docker-compose.observability.yml Prometheus + Grafana + Tempo（组合启动）
│   └── dev.sh                           up / obs / infra / down / logs
└── docs/
    ├── observability.md   三档可插拔怎么用、怎么换实现
    ├── ROADMAP-saas.md    从底座到「能收钱的 SaaS」的分阶段计划
    ├── codegen.md         代码生成器设计（读表 → 生成 CRUD，含增量保护）
    ├── multi-tenant.md    多租户方案（三种隔离模式取舍、RLS 兜底、分阶段落地）
    └── form-designer.md   表单设计器现状诊断与选型（为什么该换掉 form-render）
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
| 管理后台 | http://localhost:5173 | `admin` / `Admin@2026`（上线前务必修改） |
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

## 用模板初始化一个新项目

换项目时不要全局搜索替换，按下面步骤走：

1. 改 [project.config.json](project.config.json)：项目名、展示名、数据库名、存储桶名、默认组织、默认管理员账号密码、品牌文案、前端存储 key、后台标题。
2. 执行 `pnpm identity:sync`，脚本会自动生成/改写：
   - 后端 `apps/server/src/config/app.identity.ts`（`app.constants.ts` 从这里取值）
   - 前端 `apps/web/src/lib/brand.identity.ts`、`apps/admin/src/brand.identity.ts`
   - 根 `package.json` 的 name、两个前端的 `index.html`、各 `.env.example`
   - Dockerfile 的 `ARG VITE_APP_NAME`、compose 默认值、Prometheus / Tempo / Grafana 配置、README 里的管理员账号说明
3. 启动依赖并初始化数据库：

   ```bash
   pnpm install
   pnpm docker:dev                 # 或只起 Postgres / Redis / MinIO
   cp apps/server/.env.example apps/server/.env
   pnpm db:migrate && pnpm db:seed
   ```

   Docker 全栈方式：`cp docker/.env.example docker/.env` 后执行 `docker compose -f docker/docker-compose.yml up -d --build`，启动时自动迁移与 seed。
4. 管理员账号和初始密码由 seed 创建（来自 `project.config.json`，不走环境变量），上线前务必修改；CORS、域名、JWT 密钥、MinIO、邮件、支付等按 `.env.example` 配置。
5. 提交前执行 `pnpm identity:check`（已包含在 `pnpm ci` 中），确保没有文件与 `project.config.json` 漂移、源码里没有残留硬编码的品牌/库名。

> 演示数据说明：seed 写入的默认部门、角色、管理员、组织、套餐、AI Prompt 都带 `seed_key`（如 `plan:pro`、`ai_prompt:form_schema_generator`），生产环境同样保留用于业务演示；可按 `seed_key IS NOT NULL` 识别或后续清理，业务人员自建的数据 `seed_key` 为空。

## 配置分三层（重要）

| 层 | 放哪 | 例子 |
| --- | --- | --- |
| 项目身份 | 根目录 `project.config.json`，经 `pnpm identity:sync` 生成各端默认值 | 项目名、展示名、数据库名、默认桶、默认组织、默认管理员账号密码、品牌文案 |
| 业务常量 | 代码：`apps/server/src/config/app.constants.ts` | 默认角色 code、登录锁定策略、额度换算等 |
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

## 组织与多租户

默认是**单组织**：一个部署服务一个组织，数据全库共享，不做租户隔离。这是绝大部分小项目的正确形态。

```bash
TENANT_MODE=single   # 默认
TENANT_MODE=multi    # 预留，打开会拒绝启动（业务表还没有 tenant_id）
```

组织信息（名称、Logo、品牌色、联系人）在后台「系统管理 → 组织信息」维护，
用来给不同客户做白标交付，不用改代码重打包。

`sys_tenant` 表在单组织模式下恒定只有一行。它现在承担的是部署级白标配置，
将来切多组织时则是所有 `tenant_id` 外键的落点。
完整的三阶段升级路径见 [docs/multi-tenant.md](docs/multi-tenant.md)。

> `multi` 拒绝启动是故意的：业务表没有 `tenant_id` 时放行，等于所有组织共享一份数据，
> 表面正常、实际越权。宁可部署阶段就失败。

## 健康检查

| 端点 | 用途 |
| --- | --- |
| `/api/v1/health/live` | 存活：进程活着就 200，不查依赖（依赖挂了重启容器没用） |
| `/api/v1/health/ready` | 就绪：Postgres / Redis / MinIO 三项全通 |

## 常用命令

| 命令 | 说明 |
| --- | --- |
| `pnpm dev` | 三个应用并行开发 |
| `pnpm identity:sync` / `pnpm identity:check` | 同步 / 校验项目身份配置（`check` 含残留检查） |
| `pnpm typecheck` / `pnpm test` / `pnpm test:e2e` / `pnpm build` | 类型检查 / 单测 / HTTP 冒烟 / 构建 |
| `pnpm check:bundle` | 检查 web 与 admin 的 gzip 产物体积预算 |
| `pnpm ci` | identity:check + typecheck + test + e2e + build + check:bundle |
| `pnpm db:generate` / `db:migrate` / `db:seed` / `db:studio` | 数据库 |
| `pnpm docker:up` / `docker:obs` / `docker:down` / `docker:logs` | 容器编排 |

## 功能模块

| 模块 | 说明 |
| --- | --- |
| 认证 | 登录（验证码可选）、C 端注册、JWT 双 Token 无感刷新、会话存 Redis、强制下线 |
| 账号安全 | 密码强度策略、登录失败锁定（5 次 / 15 分钟，Redis 计数）、邮箱验证码、找回密码、管理员重置后强制改密并踢下线 |
| RBAC | 用户-角色-菜单，动态菜单 + 按钮级权限 |
| 组织与数据权限 | 部门树（防环检测、删除时自动收编用户）；角色 5 档数据范围：全部 / 自定义 / 本部门 / 本部门及以下 / 仅本人 |
| 默认部门 | 注册与后台建用户时自动挂到 `code=hq` 的部门，可用 `DEFAULT_DEPT_CODE` 改。缺失时按需补建，不阻塞注册 |
| 批处理 | 用户 Excel 导入（逐行报错、失败不阻塞其他行）/ 导出 / 模板下载；批量删除、批量启停 |
| 审计 | 操作日志（请求/响应脱敏 + 截断）、登录日志、**字段级数据变更**（谁把哪个字段从什么改成了什么） |
| 订阅与额度 | 套餐后台 CRUD（元进分存）、订单、订阅状态机；额度账户 + 流水 + 原子扣减（幂等键防重复扣费） |
| 支付 | `PaymentProvider` 端口 + mock 通道（含 HMAC 验签，可完整跑通回调闭环） |
| 分销 | 推广码、注册绑定归属、支付后按比例生佣、待确认→确认→结算状态机 |
| 邮件 | `EmailPort` 端口 + console 通道（开发态写日志不发信） |
| 用户/角色/菜单/字典/通知/配置 | 完整 CRUD，操作审计 |
| 定时任务 | Cron 调度、启停、立即执行、执行日志 |
| 文件 | `StorageAdapter` 抽象 + MinIO 实现；扩展名 + MIME 双重白名单（html/svg/js 一律拒收），头像单独限 2MB |
| AI | 供应商/模型/Prompt 管理（API Key 只写不读）、Playground（SSE 流式）、调用日志、按 token 扣额度 |
| 表单引擎 | 可视化设计器、数据源（字典/静态/API）、记录与版本 |
| 站内信 | WebSocket 实时推送（nginx 已配 upgrade 透传） |
| C 端页面 | 落地页、定价（价格来自后端）、模拟收银台、控制台（套餐/额度/流水）、账户设置（订阅/订单/推广） |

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

针对安全评审常见的必答项：

| 项 | 现状 |
| --- | --- |
| 密码强度 | ≥8 位、需含字母和数字、拒绝常见弱口令与空格、上限 72 字节（bcrypt 有效长度）。注册 / 改密 / 找回 / 管理员重置 / 后台建用户五条路径统一由 DTO 层 `@IsSafePassword` 拦截 |
| 登录失败锁定 | 同一账号 15 分钟内连续失败 5 次锁定 15 分钟，计数存 Redis（多副本一致）。账号不存在也计数，避免被当作用户名枚举器。管理员可在用户列表手动解锁 |
| 初始密码 | 后台新建 / 导入 / 管理员重置的密码统一置 `must_change_password=1`，登录后强制改密（全屏拦截，刷新与直连 URL 都绕不过）；重置后旧会话立即失效 |
| 审计脱敏 | 操作日志的请求体与响应体入库前递归脱敏（password / token / apiKey / secret / signature 等），并截断到 4000 字符 |
| 上传类型 | 扩展名 + MIME 双重白名单，html / svg / js / 可执行文件一律拒收；头像限 2MB、其余 10MB |

## 已知边界

- **支付是 mock 通道**：闭环完整（下单 → 验签回调 → 订阅生效 → 发额度 → 记佣金），但没有真实收款。接 Stripe / 微信支付时新增一个 `PaymentProvider` 实现即可，业务层不用改
- **邮件走 console 通道**：只写日志不发信。接 SMTP / Resend 同样是新增一个 `EmailPort` 实现
- 没有 i18n：文案目前是中文
- 套餐在后台「运营管理 → 套餐管理」维护（改价只影响之后的新订单，生效中的订阅按原价走完本周期）；有历史订单的套餐只允许下架、不允许删除
- AI 能力目前只有后台 Playground 和表单 Schema 生成两个入口，C 端还没有对话界面，也没有多模型路由、工具调用和 RAG
- 支付通道是 mock，`/mock-pay` 收银台点「模拟支付成功」走的是真实回调同一条代码路径；该接口在 `NODE_ENV=production` 下返回 404
- 营销页主包 ~257 kB（gzip 87 kB），大头是 Landing 自身的 JSX，下一步可做预渲染或内容分块
- 表单设计器基于 `fr-generator`（已停止维护），详见 `docs/form-designer.md` 的换型方案
- **监控面板不在本服务内**：服务/缓存监控交给 Prometheus + Grafana（`docker/docker-compose.observability.yml`），应用只负责暴露指标和 trace，不自建一套只能在自家后台看的监控页
- **批量与导入导出目前只覆盖用户模块**。通用 Excel 工具在 `apps/server/src/common/excel`，其他模块接入只需定义列
- **字段级变更审计目前接入 user / role / plan**，其余模块仍需在 service 的 update 里显式调用 `ChangeLogService.record`
- 多租户未实现：一个部署服务一个组织

## License

MIT
