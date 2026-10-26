# 代码生成器方案

> 目标：读一张已有的 PostgreSQL 表，生成「能直接跑」的一套 CRUD 代码，包含后端与后台页面。
> 本文只给设计，不含实现。

## 1. 为什么不能直接照抄若依

若依的生成器是**覆盖式**：点一次生成，同名文件直接覆盖。这带来一个已知痛点——生成完手改过的代码，下次重生成就没了。

工业级做法应该是**首次生成 + 增量保护**：

```
生成 → 写入前先做 diff → 用户确认 → 只覆盖「未修改过」的文件
```

判断「是否修改过」靠生成时写一份 `.gen-manifest.json` 记录每个文件的 hash。hash 与当前文件一致才允许覆盖，否则提示冲突。

## 2. 输入

两类来源，缺一不可：

| 来源 | 用途 |
| --- | --- |
| `information_schema` / `pg_catalog` | 列名、类型、是否可空、默认值、主键、注释 |
| `sys_gen_table` / `sys_gen_column` | 数据库里没有的「业务元数据」：是否进列表、查询方式、控件类型、字典绑定 |

第二张表是关键。数据库只知道 `status` 是 `int4`，不知道它应该渲染成 Switch、应该查字典 `sys_status`、应该只读。

```sql
-- 生成元数据（草稿）
create table sys_gen_table (
  id uuid primary key default gen_random_uuid(),
  table_name   varchar(100) not null unique,
  module_name  varchar(50)  not null,   -- 路由前缀，如 system
  business_name varchar(50) not null,   -- 业务名，如 dept
  class_name   varchar(100) not null,   -- Dept
  function_name varchar(50)  not null,  -- 部门
  template_type varchar(20)  not null default 'crud',
  created_at timestamptz default now()
);

create table sys_gen_column (
  id uuid primary key default gen_random_uuid(),
  table_id uuid not null references sys_gen_table(id) on delete cascade,
  column_name  varchar(100) not null,
  column_type  varchar(50)  not null,
  ts_type      varchar(50)  not null,   -- string / number / boolean / Date
  ts_property  varchar(100) not null,   -- 驼峰后的字段名
  is_pk        boolean default false,
  is_required  boolean default false,
  is_insert    boolean default true,
  is_edit      boolean default true,
  is_list      boolean default true,
  is_query     boolean default false,
  query_type   varchar(20) default 'EQ', -- EQ / LIKE / BETWEEN / IN
  html_type    varchar(20) default 'input', -- input / textarea / select / radio / datetime / switch
  dict_type    varchar(50),
  sort         int default 0
);
```

## 3. 类型映射

| PG 类型 | TS 类型 | 查询控件 | 表单控件 |
| --- | --- | --- | --- |
| `uuid` / `varchar` / `text` | `string` | input | input / textarea |
| `int2` / `int4` | `number` | input | input-number |
| `int8` / `numeric` | `number`（注意 bigint 精度） | input | input-number |
| `bool` | `boolean` | switch | switch |
| `timestamptz` | `Date` | date-range | date-picker |
| `jsonb` | `unknown` | — | 自定义 |
| `*_id` 且存在同名表 | `string` | select | 远程 select |

## 4. 产物

以 `sys_notice` 为例，`moduleName=system`、`businessName=notice`：

```
apps/server/src/modules/system/notice/
├── dto/create-notice.dto.ts      带 class-validator + ApiProperty
├── dto/update-notice.dto.ts      PartialType
├── dto/query-notice.dto.ts       只含 is_query 的列
├── notice.service.ts             分页 + CRUD + 软删除
├── notice.controller.ts          @RequirePermission + @OperateLog
└── notice.module.ts

apps/admin/src/pages/system/notice/
├── index.tsx                     列表：分页、搜索、操作列
└── components/NoticeForm.tsx      新建/编辑弹窗
```

**刻意不生成**：数据库迁移（表已经存在，再生成迁移就是重复建表）、路由与菜单（这是两处独立配置，生成器乱改会导致路由冲突）。

## 5. 模板引擎

推荐 `ejs`：语法最接近输出结果，条件分支直观，不需要学新的 DSL。

```
templates/
├── server/
│   ├── service.ts.ejs
│   ├── controller.ts.ejs
│   └── dto.ts.ejs
└── admin/
    ├── list.tsx.ejs
    └── form.tsx.ejs
```

模板里可用的上下文：

```ts
interface TemplateContext {
  table: GenTable;
  columns: GenColumn[];
  pk: GenColumn;
  listColumns: GenColumn[];
  queryColumns: GenColumn[];
  requiredColumns: GenColumn[];
  permissionPrefix: string; // system:notice
}
```

## 6. 接口设计

```
GET  /system/gen/tables             已导入的表列表
GET  /system/gen/tables/import      扫描 PG 里的业务表（排除 sys_* 与 drizzle 元数据表）
POST /system/gen/tables/import      把选中的表写入元数据
PUT  /system/gen/tables/:id         改表级配置（模块名、类名）
PUT  /system/gen/columns/:id        改列级配置（控件、查询方式、字典）
POST /system/gen/preview/:id        返回「文件路径 → 内容」的预览（不落盘）
POST /system/gen/apply/:id          落盘，按 manifest 判断冲突
```

`preview` 必须先做：让用户在拿到 20 个文件之前能先看一眼生成结果，比生成完再删更省事。

## 7. 落地顺序

1. 元数据表 + 导入接口 + 列配置界面（没有它，生成器就是瞎猜）
2. `service` / `controller` / `dto` 三个模板（纯后端，风险最低）
3. `preview` + `apply` + manifest 冲突检测
4. 前端列表页模板
5. 前端表单模板（依赖表单设计器的 DSL，见 `form-designer.md`）

## 8. 已知边界

- 不做「表结构反向变更」：改完表结构要重新导入元数据
- 不生成关联查询（一对多的 `with`）：关系没法从表结构可靠推断，硬猜必错
- 不生成权限点：`@RequirePermission('system:notice:list')` 里的字符串需要人工去菜单表里建对应记录
