# 表单设计器：现状诊断与选型

## 1. 现状

| 位置 | 实现 |
| --- | --- |
| 设计器 | `fr-generator`（form-render 官方生成器） |
| 渲染 | `form-render@2.5.6` |
| Schema 类型 | `@formily/json-schema@2.3.7`（只用了类型，没跑 Formily 运行时） |
| 代码量 | `designer.tsx` 288 行（全是壳，真正 UI 在 `fr-generator` 内部） |

### 具体问题（都有代码证据）

**① 与 antd 5 的样式冲突，靠 hack 绕过**

`apps/admin/vite.config.ts` 里有一段：

```ts
build.onResolve({ filter: /^antd\/es\/.*\/style(\/index)?$/ }, () => ({ path: emptyStyle }))
```

这是把 `antd/es/*/style` 全部指向空模块。**为什么需要这个**：form-render 2.x 按 antd 4 的 Less 样式体系写死了 `import 'antd/es/xxx/style'`，而 antd 5 改成了 CSS-in-JS，这些导入要么报错要么把样式打回 antd 4 的样子。

这个 hack 是全局生效的——它会悄悄影响所有 antd 组件的样式加载路径。属于「能跑但根上不对」。

**② `fr-generator` 已停止维护**

最后发版 2022 年。它内部持有自己的组件库定义（`defaultSettings`），项目只能通过遍历 `defaultSettings` 去改 placeholder——也就是现在 `designer.tsx` 前 40 行在做的事。想加一个自定义组件，得反着它的数据结构改。

**③ 能力缺口**

| 能力 | fr-generator | 说明 |
| --- | --- | --- |
| 基础字段 | ✅ | |
| 栅格布局 | ⚠️ | 只有 1/2 列 |
| 条件显示（当 A=1 时显示 B） | ❌ | 表单引擎最常见的诉求 |
| 字段联动（选 A 清空 B） | ❌ | |
| 子表单 / 明细行 | ❌ | |
| 校验规则可视化 | ⚠️ | 只能填正则 |
| 字典 / 远程数据源 | ⚠️ | 需要侵入式改造 |
| 分步表单 | ❌ | |
| Schema 可迁移 | ❌ | 绑定 form-render 私有格式 |

**④ Schema 没有版本语义**

`sys_form.schema` 是 jsonb，存的正是 form-render 的格式。一旦换渲染器，**存量表单数据全部失效**。这是当前最大的隐性成本——越晚换越贵。

## 2. 三个候选

### A. 自研 DSL + antd 渲染器（推荐）

自定义一份扁平、可读的 Schema，渲染器用 antd 5 直接实现。

```ts
interface FormField {
  id: string;              // 稳定 id，联动表达式引用它
  type: 'input' | 'textarea' | 'number' | 'select' | 'radio' | 'checkbox'
      | 'switch' | 'date' | 'dateRange' | 'upload' | 'rate'
      | 'divider' | 'group' | 'array';
  name: string;            // 提交字段名
  label: string;
  placeholder?: string;
  required?: boolean;
  rules?: { pattern?: string; min?: number; max?: number; message?: string }[];
  options?: { label: string; value: string }[];
  /** 数据源：静态 | 字典 | 远程 API */
  dataSource?: { kind: 'static' | 'dict' | 'api'; ref?: string };
  /** 条件显示：表达式求值，不引入完整 JS 沙箱 */
  visibleWhen?: { field: string; op: 'eq' | 'neq' | 'in' | 'empty'; value?: unknown };
  /** 栅格占位 1-24 */
  span?: number;
  disabled?: boolean;
  defaultValue?: unknown;
}

interface FormSchema {
  version: 2;
  fields: FormField[];
  layout: 'vertical' | 'horizontal';
  labelWidth?: number;
}
```

**优点**
- 依赖归零：删掉 `form-render`、`fr-generator`、`@formily/json-schema`，vite 里那段 style hack 可以一起删
- 设计器完全可控，UI 与后台其余页面统一（都是 antd 5）
- Schema 是自己的，将来换渲染器不用动数据

**成本**
- 设计器三个面板：组件库 / 画布（拖拽 + 选中）/ 属性面板，约 800–1200 行
- 渲染器约 300–400 行
- 拖拽用 `@dnd-kit/core`（8 KB，维护活跃），不建议自己写

**风险**：`visibleWhen` 若做成任意表达式会变成一个小型规则引擎，容易失控。建议**只支持单字段单条件的比较**，多条件叠加就上 `conditions: [...]` + `mode: 'all' | 'any'`，不做表达式求值。

### B. Formily 2.x

**优点**：字段联动、反应式、子表单、分步这些「难做」的能力它全有，是这一代最完整的选择。

**缺点**
- 学习曲线陡：`@formily/core` 的 observable 模型 + `@formily/react` 的 SchemaField，团队要有人真的懂
- 设计器还是要自己搭（Formily 提供的是运行时，不是设计器）
- 包体明显更大
- 已经装了 `@formily/json-schema` 但没用起来，说明当时就没走通

**结论**：如果需求明确要「复杂联动 + 子表单 + 分步」，选它；否则是为 20% 的场景付 200% 的成本。

### C. ProComponents `SchemaForm`

**优点**：antd 官方，和现有后台组件体系天然一致，改动最小。

**缺点**：它解决的是「用 schema 渲染表单」，**不解决设计器**。而且 SchemaForm 长期处于 Beta。

**结论**：适合替换**渲染器**，不能替换设计器。可以当作 A 方案的一个实现选项。

## 3. 建议路线

```
第 1 步  定义 FormSchema v2 + 写渲染器（不碰设计器）
         → sys_form.schema 加版本字段，新旧并存
第 2 步  写设计器（dnd-kit + 三面板）
第 3 步  存量表单迁移：写一个 fr-schema → v2 的转换器，读旧格式、写新格式
第 4 步  删依赖：form-render / fr-generator / @formily/json-schema + vite style hack
```

**关键决策点在「第 1 步之前」**：现在就定 `FormSchema v2` 的结构，后面所有工作都围着它转。如果这个结构定错，第 3 步的迁移器会变得极其难写。

## 4. 为什么不建议继续修补现状

- 修补 `fr-generator` 意味着要读一个停止维护的库的内部数据结构（现在 `designer.tsx` 已经在这么干了）
- antd 5 的 style hack 是全局性的，迟早要在某个新组件上炸
- 条件显示/子表单这两项不是「加个属性」能解决的，需要 schema 层面重新设计

**结论：现在换的成本是「一个设计器」，继续用的成本是「一个设计器 + 一堆历史包袱 + 不可迁移的数据」。**
