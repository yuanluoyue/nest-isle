# 多租户方案

> 结论先说：**当前不做**。等确认「一个部署要服务多个客户」再做，因为它是唯一一个改下去就难以回退的结构性变更。
> 这份文档是给那一天的自己看的：三种隔离模式的取舍、落到这个代码库的具体改法、以及一条能分阶段上线且每步可回滚的路径。

## 一、先判断要不要做

| 场景 | 需要多租户吗 |
| --- | --- |
| 卖给一家公司，私有化部署 | 不需要。一个部署一个组织，现在的模型就是对的 |
| 卖 SaaS，每个客户一套部署（客户不介意独立域名/独立库） | 不需要。用「部署脚本 + 配置」就能循环交付 |
| 卖 SaaS，一个域名服务所有客户，客户自助注册即开通 | **需要** |

第二种和第三种的成本差一个量级：前者是运维自动化，后者是产品架构。不要为了"看起来更像 SaaS"提前做。

## 二、三种隔离模式

| 模式 | 隔离强度 | 单库租户上限 | 运维成本 | 适用 |
| --- | --- | --- | --- | --- |
| 独立数据库 `database-per-tenant` | 最强（物理隔离） | 几十 | 高：备份/迁移/连接池都按租户翻倍 | 大客户、有合规要求 |
| 独立 schema `schema-per-tenant` | 强（逻辑隔离，误查不到别人的表） | 几百 | 中：迁移要遍历所有 schema | 中型客户群 |
| 共享表 + `tenant_id` | 弱（靠应用和 RLS 兜） | 万级 | 低：一套迁移、一套备份 | 自助注册的标准 SaaS |

**选第三种**，理由：这个项目的客户形态是自助注册、按月付费、租户规模不确定；前两种在租户数上百后会先把运维压垮。

代价必须认：隔离靠代码纪律。所以下面会用 PostgreSQL 的 RLS 做底线，而不是只靠 `where tenant_id = ?`。

## 三、落到这个代码库的改法

### 3.1 表结构

新增平台级表：

```sql
create table sys_tenant (
  id uuid primary key default gen_random_uuid(),
  code varchar(50) not null,          -- 子域名 / 登录标识
  name varchar(100) not null,
  status integer not null default 0,  -- 0 正常 1 停用 2 欠费冻结
  owner_user_id uuid,
  expires_at timestamp,               -- 试用到期
  config jsonb,                       -- 租户级配置覆盖（logo、主题色等）
  created_at timestamp default now() not null,
  deleted_at timestamp
);
create unique index uniq_sys_tenant_code on sys_tenant (code) where deleted_at is null;
```

给业务表加列。**哪些表加，是关键决策**：

| 表 | 加 `tenant_id` | 说明 |
| --- | --- | --- |
| `sys_user` / `sys_role` / `sys_dept` | 是 | 组织数据，天然按租户隔离 |
| `sys_role_menu` / `sys_user_role` / `sys_role_dept` | 是 | 关联表必须跟着走，否则交叉授权会越权 |
| `sys_order` / `sys_subscription` / `sys_credit_*` / `sys_affiliate` | 是 | 钱按租户算，额度是团队共享而非个人 |
| `sys_file` / `sys_notification` / `sys_form*` / `sys_ai_log` | 是 | 业务数据 |
| `sys_operate_log` / `sys_login_log` / `sys_data_change` | 是 | 审计必须能按租户切，但平台管理员要能跨租户看 |
| `sys_menu` | **否** | 菜单是产品定义，全平台同一套 |
| `sys_config` | 分两类 | 系统级配置（如 SMTP）平台级；业务开关（如是否允许注册）租户级 → 加 `scope` 字段区分 |
| `sys_plan` | **否** | 套餐是平台定价 |
| `sys_ai_provider` / `sys_ai_model` | 分两类 | 平台统一供模型（多数 SaaS 如此）→ 平台级；若允许租户自带 Key → 加 nullable `tenant_id`（null 表示平台级） |
| `sys_job` / `sys_dict` | 分两类 | 同 config，用 `scope` 区分 |

唯一索引全部改成复合。这是最容易漏的一步：

```sql
-- 原来
create unique index uniq_sys_user_username on sys_user (username) where deleted_at is null;
-- 改为
create unique index uniq_sys_user_username on sys_user (tenant_id, username) where deleted_at is null;
```

⚠️ 邮箱要不要全局唯一要先定产品：全局唯一 = 一个邮箱只能注册一次，跨租户复用需先解绑；租户内唯一 = 同一个邮箱可以在多个租户下各有一个账号，登录时还要选租户。**建议全局唯一**，登录体验简单得多。

索引前缀也要跟着改：`idx_sys_user_dept_id` → `idx_sys_user_tenant_dept`，否则查询走不到索引。

### 3.2 租户上下文怎么传

复用现有的 `AsyncLocalStorage`（`core/observability/context/async-context.ts`），加一个字段：

```ts
export interface RequestContext {
  // ...
  tenantId?: string;
}
```

来源按优先级：

1. **登录用户的 `sys_user.tenant_id`** —— 唯一可信来源，JWT 校验通过后写入
2. **子域名**（`acme.example.com`）—— 只用于登录页、注册页这些没有登录态的入口
3. **JWT 里的 `tid`** —— 可以带，但必须与第 1 项一致，不一致直接拒绝（防止改 token 越权）

**明确禁止**：从 `X-Tenant-Id` 请求头、query 参数、body 里取 `tenantId`。只要留了这个口子，越权就是时间问题。

### 3.3 数据访问层：RLS 做底线

只靠每个 service 手写 `where tenantId` 一定会漏。这个项目现在有 20+ 个 service、上百个查询点，靠 review 保证不了。

用 PostgreSQL 行级安全策略兜底：

```sql
alter table sys_user enable row level security;

create policy tenant_isolation on sys_user
  using (tenant_id = current_setting('app.tenant_id', true)::uuid);
```

每个请求进入业务逻辑前，在同一事务里设置：

```ts
await db.transaction(async (tx) => {
  await tx.execute(sql`select set_config('app.tenant_id', ${tenantId}, true)`);
  return handler(tx);
});
```

关键细节，踩过才知道：

- `set_config(..., true)` 的作用域是**当前事务**。用连接池时如果不包事务，这个设置会残留到下一条借出的连接上——等于把 A 租户的数据暴露给 B。
- 所以 `DatabaseService` 需要提供一个 `runInTenant(tenantId, fn)` 的封装，禁止裸用 `db`。
- 平台管理员的跨租户查询，用一个显式的 `runAsPlatformAdmin(fn)`，内部 `set_config('app.tenant_id', '', true)` 配合表的 `bypass` 策略，且必须写审计。不要图省事直接 `alter table ... disable row level security`。

RLS 和显式 where **同时保留**：RLS 是底线，显式 where 让查询计划更优（否则 PG 有时会选错索引）。

### 3.4 登录与注册

产品形态变了，不只是加个字段：

- 注册 = 创建租户 + 创建该租户的管理员，两步在一个事务里
- 登录 = 用户名 + 密码 → 若该账号属于多个租户，返回租户列表让用户选；或直接按当前域名确定租户
- 邀请加入 = 邀请码里带 `tenantId` + 角色，注册时不再创建租户而是加入
- 密码策略、登录锁定这些继续按 `username` 做，不受租户影响（锁定是人的维度）

### 3.5 计费归属要改

现在 `sys_credit_account` 和 `sys_subscription` 挂在 `user_id` 上。多租户下必须挂 `tenant_id`：

- 额度是团队共享的，不能因为换了个成员就归零
- 订阅到期影响整个租户，不是某个人
- 分销佣金仍然挂 `user_id`（推广人是自然人）

这是**改动量最大的一块业务逻辑**，`CreditService.deduct/grant` 的入参要从 `userId` 变成 `tenantId + operatorUserId`，且流水里两个都记。

### 3.6 迁移路径（分三步，每步可回滚）

**阶段 1：加字段，不动逻辑**
- 所有业务表加 `tenant_id uuid`（nullable）
- 种子创建 `default` 租户，把所有存量数据的 `tenant_id` 回填成它
- 代码里所有写入点开始写 `tenant_id`，读取仍然不过滤
- 此时系统行为和现在完全一致，可随时回滚

**阶段 2：上 RLS，读路径开始隔离**
- 开启 RLS，策略用 `tenant_id = current_setting(...)`
- 加 `DB_TENANT_STRICT` 开关，先灰度：只有白名单内的租户走严格模式
- 观察日志里有没有跨租户查询被拒的记录，逐个修

**阶段 3：收紧约束**
- `tenant_id` 改 `not null`
- 唯一索引改复合
- 删掉 `DB_TENANT_STRICT` 开关

**不要一步到位**。这套改动一旦全量推开又出问题，回滚意味着数据回填，比第一次做还贵。

### 3.7 验证方式

多租户最怕的不是功能缺失，是「B 租户看到了 A 的数据」。所以必须有自动化测试：

- 一个 e2e 用例：造两个租户各若干数据，用 A 的 token 遍历所有列表接口，断言不出现 B 的任何 id
- 一个新接口的 checklist：有没有走 `runInTenant`
- 上线前用脚本扫一遍所有 `db.query.*` 调用点，人工确认没有绕开封装

## 四、工作量与顺序

| 阶段 | 内容 | 相对成本 |
| --- | --- | --- |
| 1 | 加字段 + 回填 + 写入点 | 中（机械但量大，改动分散在所有 service） |
| 2 | RLS + 上下文封装 + 灰度 | 高（一处写错就是数据泄露，需要 review 和测试覆盖） |
| 3 | 唯一索引/约束收紧 + 计费改造 | 中 |
| 4 | 注册/登录/邀请的产品流程 | 中（前端也要改） |

粗略量级：上述四步合计相当于把当前这套系统再写一遍的四成左右，其中第三、四步涉及业务语义变更，不能纯靠改代码提速。

## 五、如果只是「看起来像 SaaS」

有些需求其实不需要多租户，别被词带偏：

- 客户要独立域名 → 用 nginx 泛域名 + 一个部署，配置里按 Host 换 logo 和名称即可
- 客户要数据隔离的证明 → 独立部署 + 独立库，签补充协议，比 RLS 更好解释
- 客户要"团队"概念 → 现在已经有部门 + 数据权限，够用

真要做多租户，触发条件应该是一条具体的商业需求（"下个月要接 20 个自助注册的客户，一套部署"），而不是"我们要做 SaaS"。
