/**
 * 业务常量写死在这里 —— 这是刻意的。
 *
 * 品牌名、价格档位、FAQ 这类东西改的频率是「几个月一次」，
 * 放到环境变量里只会让部署多一个必填项、让"为什么线上还是旧价格"多一种解释。
 * 需要动态定价（运营后台改价）时，再把 PLANS 换成接口数据，
 * 那时才需要 config service，而不是现在。
 */

export const BRAND = {
  name: import.meta.env.VITE_APP_NAME || 'Nest Isle',
  tagline: '把产品做出来，别再做脚手架',
  description:
    '账号体系、订阅计费、额度管理、可插拔可观测性 —— 该有的都有，不该有的都不在。',
  email: 'hello@nestisle.dev',
  github: 'https://github.com',
} as const;

export type PlanId = 'free' | 'pro' | 'team';

export interface Plan {
  id: PlanId;
  name: string;
  monthly: number;
  yearly: number;
  description: string;
  features: string[];
  cta: string;
  highlighted?: boolean;
}

export const PLANS: Plan[] = [
  {
    id: 'free',
    name: 'Free',
    monthly: 0,
    yearly: 0,
    description: '验证想法足够用，不绑卡。',
    features: ['1 个成员', '每月 500 次 API 调用', '社区支持', '7 天日志保留'],
    cta: '免费开始',
  },
  {
    id: 'pro',
    name: 'Pro',
    monthly: 39,
    yearly: 390,
    description: '独立开发者的主力档位。',
    features: [
      '5 个成员',
      '每月 50,000 次 API 调用',
      '优先邮件支持',
      '30 天日志保留',
      '自定义域名',
    ],
    cta: '开始 14 天试用',
    highlighted: true,
  },
  {
    id: 'team',
    name: 'Team',
    monthly: 129,
    yearly: 1290,
    description: '多人协作与更长的审计链路。',
    features: [
      '不限成员',
      '每月 500,000 次 API 调用',
      '专属支持渠道',
      '90 天日志保留',
      'SSO 与审计导出',
    ],
    cta: '联系销售',
  },
];

export const FEATURES = [
  {
    title: '账号体系开箱即用',
    body: '注册、登录、会话、刷新令牌、验证码、强制下线全部就绪，双 Token + Redis 会话，多副本部署不会随机掉登录。',
  },
  {
    title: '订阅与额度同源',
    body: '套餐、用量、扣费走同一条账单链路，不会出现"显示已用完但还能调"这种经典的账实不符。',
  },
  {
    title: '可观测性可插拔',
    body: '一个 OBSERVABILITY 开关切换三档：不采集 / 指标+结构化日志 / 加链路追踪。业务代码不感知实现。',
  },
  {
    title: '容器化，也能裸机跑',
    body: '多阶段镜像，启动自动迁移与种子。不想用 Docker 就 pnpm dev，路径一样，不用改任何配置。',
  },
  {
    title: '管理后台不是附赠品',
    body: 'RBAC、菜单权限、操作审计、字典、定时任务，全部可用且有测试，不是截图里的占位页面。',
  },
  {
    title: '能被 AI 接手',
    body: '模块边界、配置分层、命名约定都写成规则文件，AI 改代码时不需要重新猜一遍你的架构。',
  },
] as const;

export const FAQ = [
  {
    q: '和我自己搭一套比，省的是什么？',
    a: '省的是那些"不做不行、做了没成就感"的部分：会话与刷新令牌、权限模型、审计日志、迁移脚本、健康检查、CI。这些东西的坑通常在产品做到一半才踩到。',
  },
  {
    q: '可以只用后端吗？',
    a: '可以。apps/server 是独立的 NestJS 服务，不依赖两个前端；两个前端只是消费 /api 的客户端，删掉任意一个都能正常启动。',
  },
  {
    q: '可观测性一定要接 Grafana 那套吗？',
    a: '不需要。默认 stdout + /metrics，任何日志采集器和 Prometheus 都能用。链路追踪是可选项，接不接 Tempo 由 OBSERVABILITY 决定。',
  },
  {
    q: '数据在哪？会发出去吗？',
    a: '默认全部落自己的 PostgreSQL + Redis + 对象存储。除了你主动配置的 LLM 供应商，不会向任何第三方回传数据。',
  },
] as const;
