# 组织与多租户

> 结论：**默认单组织（single）**。一个部署服务一个组织，数据全库共享，没有任何租户过滤。
> 多租户不是"以后再说"，而是"现在预留接口、将来只加列不改架构"。
> 本文说明开关语义、单组织模式的边界，以及真正要切多组织时按什么顺序改。

## 一、先判断要不要多组织

| 场景 | 需要多租户吗 |
| --- | --- |
| 卖给一家公司，私有化部署 | 不需要。一个部署一个组织，现在的模型就是对的 |
| 卖 SaaS，每个客户一套部署（客户不介意独立域名/独立库） | 不需要。用「部署脚本 + 配置」就能循环交付 |
| 卖 SaaS，一个域名服务所有客户，客户自助注册即开通 | **需要** |

第二种和第三种的成本差一个量级：前者是运维自动化，后者是产品架构。
**小项目的主场景是第一种和第二种**，所以默认值必须是 single。

## 二、开关：`TENANT_MODE`

```bash
TENANT_MODE=single   # 默认。一个部署一个组织，全功能可用
TENANT_MODE=multi    # 预留。当前打开会「拒绝启动」并给出缺失项
```

### 为什么 multi 现在是拒绝启动，而不是"能跑但是空的"

因为业务表还没有 `tenant_id`，查询也没有租户条件。此时若放行：

- 系统看起来完全正常，接口 200，页面能开
- 但 A 组织能看到 B 组织的所有数据
- 这种问题不会报错，只会在某天被客户发现

**一个能打开却悄悄越权的开关，比没有开关危险得多。**
所以这里选择启动即失败，把问题暴露在部署阶段，而不是运行阶段。

启动报错信息会直接告诉你还差什么：

```
TENANT_MODE=multi 暂不可用：业务表尚无 tenant_id 列，也没有行级隔离，
此时启动会导致所有组织共享同一份数据。
请保持 TENANT_MODE=single；若要真正启用，先按 docs/multi-tenant.md
完成「阶段 1（加列 + 回填）」和「阶段 2（RLS + 上下文封装）」。
```

### 开关真正的价值

不在"今天能切"，而在**升级路径已经固化**：

| 已经就位的东西 | 将来省掉的工作 |
| --- | --- |
| `sys_tenant` 表 + 默认组织 | 不用再设计租户主表、不用补数据回填的落点 |
| `TenantService`（@Global） | 业务代码注入即用，不用逐模块传上下文 |
| `TenantProfile` 接口 + 白标配置 | 组织维度已有 DB 落点，加列时不用改表结构设计 |
| 本文档的三阶段路径 | 不用在动手前重新论证一遍隔离模式 |

## 三、单组织模式到底做了什么

### 3.1 一张表，恒定一行

```sql
create table sys_tenant (
  id uuid primary key default gen_random_uuid(),
  code varchar(50) not null,          -- 部署标识，将来可做子域名前缀
  name varchar(100) not null,         -- 侧边栏 / 登录页 / 邮件抬头
  logo varchar(500),
  brand_color varchar(20),
  contact_name varchar(50),
  contact_phone varchar(20),
  contact_email varchar(100),
  config jsonb,
  status integer not null default 0,
  remark varchar(500),
  created_at timestamp default now() not null,
  updated_at timestamp default now() not null,
  deleted_at timestamp
);
create unique index uniq_sys_tenant_code on sys_tenant (code) where deleted_at is null;
```

启动时 `TenantService` 会保证这一行存在（幂等）。已存在时**不覆盖** ——
后台改过的名称/Logo 不会被环境变量冲掉。

### 3.2 它现在就有用，不是空预留

这是判断"该不该提前做"的关键：一张只在未来有用的表是负债，一张现在就能用的表是资产。

`sys_tenant` 现在承担的是**部署级白标**：

- 交付给不同客户时改名称/Logo，不用改代码、不用重新打包
- 不用再往 `sys_config` 的 KV 里塞 `app.name` 这种语义错位的数据

入口：后台 → 系统管理 → 组织信息（`/system/tenant`）。

### 3.3 明确不做的

单组织模式下**没有**这些东西，也不需要：

- 用户表没有 `tenant_id`，登录不选组织
- 没有"组织切换器"，没有组织管理 CRUD
- 没有 RLS，没有租户上下文中间件
- 注册不需要邀请码绑定组织

这些如果现在做了，每个新接口都要多回答一次"要不要带组织条件"，
对小项目是纯负担。

## 四、真要切多组织：三阶段

前提：先确认商业需求是「一个部署要接 20 个以上自助注册的客户」。
否则优先考虑「一个客户一套部署」，成本低一个量级。

### 4.1 三种隔离模式

| 模式 | 隔离强度 | 单库租户上限 | 运维成本 | 适用 |
| --- | --- | --- | --- | --- |
| 独立数据库 `database-per-tenant` | 最强（物理隔离） | 几十 | 高：备份/迁移/连接池都按租户翻倍 | 大客户、有合规要求 |
| 独立 schema `schema-per-tenant` | 强（逻辑隔离，误查不到别人的表） | 几百 | 中：迁移要遍历所有 schema | 中型客户群 |
| 共享表 + `tenant_id` | 弱（靠应用和 RLS 兜） | 万级 | 低：一套迁移、一套备份 | 自助注册的标准 SaaS |

**自助注册选第三种**。前两种在租户数上百后会先把运维压垮。

代价必须认：隔离靠代码纪律。所以下面用 PostgreSQL 的 RLS 做底线，而不是只靠 `where tenant_id = ?`。

### 4.2 阶段 1：加字段，不动逻辑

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
| `sys_tenant` | — | 本身就是租户表，不用加 |

唯一索引全部改成复合。这是最容易漏的一步：

```sql
-- 原来
create unique index uniq_sys_user_username on sys_user (username) where deleted_at is null;
-- 改为
create unique index uniq_sys_user_username on sys_user (tenant_id, username) where deleted_at is null;
```

⚠️ 邮箱要不要全局唯一要先定产品：全局唯一 = 一个邮箱只能注册一次，跨租户复用需先解绑；
租户内唯一 = 同一个邮箱可以在多个租户下各有一个账号，登录时还要选租户。
**建议全局唯一**，登录体验简单得多。

索引前缀也要跟着改：`idx_sys_user_dept_id` → `idx_sys_user_tenant_dept`，否则查询走不到索引。

回填：

```sql
insert into sys_tenant (code, name) values ('default', '默认组织') on conflict do nothing;
update sys_user set tenant_id = (select id from sys_tenant where code = 'default') where tenant_id is null;
-- 其余表同理
```

此阶段代码里所有写入点开始写 `tenant_id`，读取仍然不过滤 —— 系统行为和现在完全一致，可随时回滚。

### 4.3 阶段 2：上 RLS，读路径开始隔离

只靠每个 service 手写 `where tenantId` 一定会漏。这个项目现在有 20+ 个 service、上百个查询点，靠 review 保证不了。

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

- `set_config(..., true)` 的作用域是**当前事务**。用连接池时如果不包事务，这个设置会残留到下一条借出的连接上 —— 等于把 A 租户的数据暴露给 B。
- 所以 `DatabaseService` 需要提供 `runInTenant(tenantId, fn)`，禁止裸用 `db`。
- 平台管理员的跨租户查询用显式的 `runAsPlatformAdmin(fn)`，内部清空 `app.tenant_id` 配合 `bypass` 策略，且必须写审计。不要图省事 `alter table ... disable row level security`。

RLS 和显式 where **同时保留**：RLS 是底线，显式 where 让查询计划更优（否则 PG 有时会选错索引）。

### 4.4 阶段 3：收紧约束

- `tenant_id` 改 `not null`
- 唯一索引改复合（阶段 1 加列时就要一起做，这里只是校验）
- 删掉灰度开关
- `TenantService` 增加 `resolveForUser(userId)`，`current()` 按登录用户返回

**不要一步到位。** 这套改动全量推开后出问题，回滚意味着数据回填，比第一次做还贵。

## 五、租户上下文怎么传（阶段 2 之后）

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

## 六、登录与计费的连带改动

### 6.1 登录与注册

产品形态变了，不只是加个字段：

- 注册 = 创建组织 + 创建该组织的管理员，两步在一个事务里
- 登录 = 用户名 + 密码 → 若该账号属于多个组织，返回组织列表让用户选；或直接按当前域名确定组织
- 邀请加入 = 邀请码里带 `tenant_id` + 角色，注册时不再创建组织而是加入
- 密码策略、登录锁定继续按 `username` 做（锁定是人的维度，不受组织影响）

### 6.2 计费归属

现在 `sys_credit_account` 和 `sys_subscription` 挂在 `user_id` 上。多组织下必须挂 `tenant_id`：

- 额度是团队共享的，不能因为换了个成员就归零
- 订阅到期影响整个组织，不是某个人
- 分销佣金仍然挂 `user_id`（推广人是自然人）

这是**改动量最大的一块业务逻辑**，`CreditService.deduct/grant` 的入参要从 `userId` 变成 `tenantId + operatorUserId`，且流水里两个都记。

## 七、验证方式

多租户最怕的不是功能缺失，是「B 组织看到了 A 的数据」。所以必须有自动化测试：

- 一个 e2e 用例：造两个组织各若干数据，用 A 的 token 遍历所有列表接口，断言不出现 B 的任何 id
- 一个新接口的 checklist：有没有走 `runInTenant`
- 上线前用脚本扫一遍所有 `db.query.*` 调用点，人工确认没有绕开封装

## 八、如果只是「看起来像 SaaS」

有些需求其实不需要多租户，别被词带偏：

| 需求 | 不需要多租户的做法 |
| --- | --- |
| 客户要独立域名 | nginx 泛域名 + 一个部署，按 Host 换 `sys_tenant` 的配置 |
| 客户要独立品牌 | 后台改「组织信息」的名称/Logo/品牌色 |
| 客户要数据隔离的证明 | 独立部署 + 独立库，签补充协议，比 RLS 更好解释 |
| 客户要"团队"概念 | 现在已经有部门 + 数据权限，够用 |

真要做多租户，触发条件应该是一条具体的商业需求（"下个月要接 20 个自助注册的客户，一套部署"），而不是"我们要做 SaaS"。

## 九、工作量参考

| 阶段 | 内容 | 相对成本 |
| --- | --- | --- |
| 1 | 加字段 + 回填 + 写入点 | 中（机械但量大，改动分散在所有 service） |
| 2 | RLS + 上下文封装 + 灰度 | 高（一处写错就是数据泄露，需要 review 和测试覆盖） |
| 3 | 唯一索引/约束收紧 + 计费改造 | 中 |
| 4 | 注册/登录/邀请的产品流程 | 中（前端也要改） |

粗略量级：四步合计相当于把当前这套系统再写一遍的四成左右，其中第三、四步涉及业务语义变更，不能纯靠改代码提速。
