# 从「后台底座」到「能收钱的 SaaS」

这份文档回答一个问题：**tinyship 有的那些能力，怎么搬到这套代码里，按什么顺序搬。**

搬运原则只有一条：**每一块都要能独立删除**。模板一旦出现「删掉计费就起不来」的耦合，它就不再是模板了。

---

## 现状盘点

| 能力 | nest-isle 现在 | tinyship 有 | 差距 |
| --- | --- | --- | --- |
| 账号 / 会话 | JWT 双 Token + Redis 会话 + 验证码 + 强制下线 | better-auth（OAuth/2FA/账号关联） | 缺第三方登录、2FA |
| 权限 | 用户-角色-菜单 + 按钮级 | CASL ability + 中间件 | 够用，缺「组织维度」 |
| C 端注册 | ✅ `POST /auth/register`（无邮箱验证） | ✅ 邮箱验证 + OTP | 缺邮件通道 |
| 计费 | ❌ | Stripe / PayPal / 微信 / 支付宝 / Creem | 全缺 |
| 额度 | ❌ | credits 账本 + 流水 | 全缺 |
| 邮件 / 短信 | ❌ | Resend/SMTP/Cloudflare · Twilio/阿里云/腾讯云 | 全缺 |
| 存储 | MinIO（`StorageAdapter` 已抽象） | S3/R2/OSS/COS | 抽象在，实现少 |
| AI | ✅ 供应商/模型/Prompt/日志 + SSE | AI SDK 多模态 | 已有基础，缺计费联动 |
| i18n | ❌ 全中文硬编码 | en / zh-CN | 全缺 |
| 可观测性 | ✅ 三档可插拔 | ❌ console.log | **反向优势，保持住** |

---

## Phase 0 · 让注册闭环（1 周）

没有邮件通道，C 端就是个半成品：改不了密码、找不回账号。

| 任务 | 落点 |
| --- | --- |
| `MailAdapter` 抽象 + SMTP 实现（先用 SMTP，Nodemailer 一把梭） | `core/mail/` |
| `VERIFICATION` / `PASSWORD_RESET` 两类一次性 token（Redis 存，TTL 10min/24h） | `modules/auth/` |
| `POST /auth/forgot-password`、`POST /auth/reset-password`、`GET /auth/verify-email` | auth 控制器 |
| 注册后发验证邮件；未验证账号限制调用（软门槛，别一上来就拦登录） | `auth.service.ts` |
| 前端：`/forgot-password`、`/reset-password` 页 + 注册成功提示 | `apps/web/src/pages/` |

**验收**：注册 → 收到邮件 → 点击链接 → 状态变 verified；忘记密码全流程可走通。

> tinyship 用 MJML 编译模板。这里先上纯文本 + 简单 HTML，等有第二封邮件再抽模板层——过早抽象比硬编码更贵。

---

## Phase 1 · 收钱（2–3 周）

先把数据模型钉死，再谈接哪家支付。**模型错了，接 6 家也白搭。**

### 表设计（新增，不动现有表）

```sql
billing_plan       -- id, code, name, price_cents, currency, interval, features(jsonb), active
billing_customer   -- id, user_id, provider, provider_customer_id
billing_subscription -- id, customer_id, plan_code, status, period_start, period_end,
                       --   cancel_at_period_end, provider_subscription_id
billing_order      -- id, user_id, plan_code, amount, currency, status, provider,
                   --   provider_order_id, idempotency_key (unique)
billing_event      -- id, provider, event_id (unique), type, payload(jsonb), processed_at
```

三个关键约束：

1. `billing_event.event_id` 唯一 —— webhook 会重投，没有这个索引就会重复发货。
2. `billing_order.idempotency_key` 唯一 —— 用户连点两次「购买」不能出两笔单。
3. 权益只从 `billing_subscription.status` 推导，不要在多处复制「是不是会员」。

### 网关抽象

```
modules/billing/
  billing.module.ts
  plan/            -- 套餐 CRUD（后台）
  subscription/    -- 订阅状态机
  order/           -- 下单、查询、退款
  webhook/         -- 各 provider 的验签 + 事件落库 + 幂等分发
  providers/
    payment-provider.interface.ts   createCheckout / verifyWebhook / refund / parseEvent
    stripe.provider.ts
    wechat.provider.ts
    alipay.provider.ts
```

接口只暴露四个动作。**不要**做一个「万能支付 SDK」——每家的退款语义、对账口径都不一样，硬统一最后全是 if。

**先接一家。** 面向国内就微信/支付宝，面向海外就 Stripe。tinyship 六家全上是为了卖模板，你做产品没有这个必要。

### 前端

- `/pricing` 的 `PLANS` 从 `lib/config.ts` 换成 `GET /billing/plans`（保留静态兜底，后端没起来时页面不能白屏）
- 新增 `/billing` 页：当前订阅、发票/订单列表、取消订阅
- 「升级」按钮 → `POST /billing/checkout` → 跳转 provider 收银台

**验收**：测试卡下单 → webhook 到达 → 订阅生效 → 控制台套餐名变化；同一 webhook 重放 3 次不产生重复订单。

---

## Phase 2 · 额度与用量（1–2 周）

tinyship 的 credits 是「AI 时代订阅」的核心，也是这类产品最容易账实不符的地方。

```
credit_ledger  -- id, user_id, delta, balance_after, type(grant/consume/refund/expire),
               --   ref_id, ref_type, created_at   （只增不改，append-only）
```

规则：

- **余额 = 最新一条 `balance_after`**，不要另存一个 `user.balance` 字段（两边一定会漂移）。
- 扣费必须有 `ref_id`（一次 AI 调用 / 一个任务），失败要能按 `ref_id` 冲正。
- 与现有 `sys_ai_log` 打通：`ai_log.tokens` → 扣费时 `ref_id = ai_log.id`。

接入点：`AiService.chat()` 前置检查余额、后置结算。这是唯一需要侵入业务的地方，用拦截器包住，别让每个调用方自己算钱。

**验收**：并发 20 个请求扣同一个账户，余额不出现负数、总扣减 = 总消耗。

---

## Phase 3 · 多租户 / 团队（2 周，可选）

如果产品是「个人工具」，跳过这一阶段；如果卖团队席位，越早做越省事（后补要改所有查询的 where 条件）。

- `org` / `org_member` / `org_invitation` 三张表
- 现有 `sys_user_role` 加 `org_id`（null = 全局角色）
- 所有业务表加 `org_id` + 在 `DatabaseService` 层强制注入过滤，避免漏加 where 导致越权
- 邀请走 Redis token + 邮件

**风险提示**：这一步会动到所有 service 的查询。做之前先把「用户上下文」收成一个 `CurrentUser` 对象（现在已经是），把 `orgId` 塞进去，改造面能小一半。

---

## Phase 4 · i18n 与多区域（1 周）

tinyship 的做法是「先 `en.ts` 后 `zh-CN.ts`，禁止硬编码文案」。抄这个规约，但别抄它三框架并行的维护量。

- 前端：`apps/web` 用 `react-i18next`，`apps/admin` 可以暂不国际化（后台是给运营用的，通常单语言）
- 后端：错误消息集中到 `messages/` 目录，按 `Accept-Language` 返回
- 邮件模板按 locale 分文件
- 币种：`billing_plan.currency`，前端按 Intl.NumberFormat 渲染

---

## Phase 5 · 增长与生态（按需）

| 能力 | 价值 | 成本 | 建议 |
| --- | --- | --- | --- |
| API Key（`api_key` 表 + `x-api-key` 守卫） | 高（B 端客户第一句就问） | 低 | 早做 |
| 出站 webhook（事件 + 重试 + 签名） | 中 | 中 | 有集成需求再做 |
| Affiliate / 邀请返利 | 中 | 中 | 有增长预算再做 |
| 文档站（Fumadocs / VitePress） | 高（省 80% 客服） | 低 | 单独仓库，别塞进 monorepo |
| SEO（sitemap、JSON-LD、og 图） | 高（获客） | 低 | 落地页上线前就做 |

---

## Phase 6 · 工程化（持续）

tinyship 在这块值得整套搬：

1. **测试分层**：`tests/{unit,api,integration,e2e,smoke}` + 一份 `TEST-CATALOG.md`，每个功能一行。
2. **CI 已经有**（`.github/workflows/ci.yml`）：typecheck → 单测 → build → compose 冒烟。后续把 e2e 挂进去。
3. **`AGENTS.md`**：把 `.trae/rules` 里那几条（迁移安全、seed 必须同步菜单、Swagger 必写）整理成给 AI 的硬规则。
4. **发布流程**：镜像打 tag → 数据库迁移前置检查（只允许向前兼容）→ 滚动发布。

---

## 明确不建议抄的

| tinyship 的做法 | 为什么不要 |
| --- | --- |
| Next / Nuxt / TanStack 三框架并行 | 维护量 ×3，收益是「覆盖更多用户口味」。你做产品只需要一套。 |
| 六家支付全接 | 每多一家就是一套签名、退款、对账逻辑。先接你要收钱的那一家。 |
| `console.log` 当日志 | 你现在的结构化日志 + traceId 是优势，别退化。 |
| `COPY .env*` 进镜像 | 密钥进镜像层，推到 registry 就等于泄露。 |
| 静态 config 和 DB 动态定价双轨 | 两套真相，价格迟早对不上。选一套。 |

---

## 建议的执行顺序

```
Phase 0 (邮件)  →  Phase 1 (支付)  →  Phase 2 (额度)
                        ↓
                  Phase 3 (多租户，按需)
                        ↓
                  Phase 4 (i18n)  →  Phase 5 (增长)
```

**不要并行开三个 Phase。** 支付没跑通就做额度，会出现「扣了钱没发货、发了货没扣钱」——这类 bug 定位成本极高，且直接烧钱。
