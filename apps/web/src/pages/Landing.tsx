import { Link } from 'react-router-dom';
import { BRAND, FAQ, FEATURES } from '@/lib/config';
import { formatCny } from '@/lib/api';
import { usePlans, planFeatures, formatNumber } from '@/lib/use-plans';
import { Badge, Card, Container } from '@/components/ui/Primitives';
import { ButtonLink } from '@/components/ui/Button';

const STACK = ['NestJS 11', 'React 19', 'PostgreSQL 16', 'Redis', 'MinIO', 'OpenTelemetry'];

export function Landing() {
  return (
    <>
      <Hero />
      <StackStrip />
      <Features />
      <HowItWorks />
      <PricingPreview />
      <Faq />
      <FinalCta />
    </>
  );
}

function Hero() {
  return (
    <section className="relative overflow-hidden">
      {/* 背景光效 */}
      <div className="pointer-events-none absolute inset-0 grid-bg opacity-40" />
      <div className="pointer-events-none absolute -top-40 left-1/2 h-[420px] w-[820px] -translate-x-1/2 rounded-full bg-brand-600/25 blur-[140px]" />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-40 bg-gradient-to-b from-transparent to-ink-950" />

      <Container className="relative pt-20 pb-16 sm:pt-28">
        <div className="grid items-center gap-14 lg:grid-cols-[1.05fr_0.95fr]">
          <div className="animate-fade-up">
            <Badge>
              <span className="h-1.5 w-1.5 rounded-full bg-mint-400" />
              开箱即用的 SaaS 底座
            </Badge>

            <h1 className="mt-6 text-[42px] leading-[1.08] font-semibold tracking-tight text-white sm:text-[56px]">
              把产品做出来，
              <br />
              <span className="bg-gradient-to-r from-brand-400 via-violet-400 to-mint-400 bg-clip-text text-transparent">
                别再做脚手架
              </span>
            </h1>

            <p className="mt-6 max-w-xl text-[17px] leading-relaxed text-slate-400">
              账号、订阅、额度、审计、可观测性都已经就位。
              你打开仓库的第一天，写的就是业务代码。
            </p>

            <div className="mt-9 flex flex-wrap items-center gap-3">
              <ButtonLink to="/register" size="lg">
                免费开始
              </ButtonLink>
              <ButtonLink to="/pricing" variant="outline" size="lg">
                看看定价
              </ButtonLink>
            </div>

            <p className="mt-4 text-xs text-slate-500">
              无需信用卡 · 一条命令启动 · 数据全部在你自己库里
            </p>
          </div>

          <HeroMockup />
        </div>
      </Container>
    </section>
  );
}

function HeroMockup() {
  return (
    <div className="relative animate-fade-up [animation-delay:120ms]">
      <div className="absolute -inset-4 rounded-[28px] bg-gradient-to-br from-brand-500/20 via-transparent to-mint-400/10 blur-2xl" />
      <div className="glass relative rounded-2xl p-5 shadow-2xl">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs text-slate-500">本月用量</p>
            <p className="mt-1 text-2xl font-semibold tracking-tight text-white">
              42,180
              <span className="ml-1 text-sm font-normal text-slate-500">/ 50,000</span>
            </p>
          </div>
          <Badge tone="mint">Pro 生效中</Badge>
        </div>

        <div className="mt-4 h-2 w-full overflow-hidden rounded-full bg-white/8">
          <div className="h-full w-[84%] rounded-full bg-gradient-to-r from-brand-500 to-mint-400" />
        </div>

        <div className="mt-6 grid grid-cols-3 gap-3">
          {[
            { label: '请求', value: '12.4k' },
            { label: 'P95', value: '86ms' },
            { label: '5xx', value: '0.02%' },
          ].map((item) => (
            <div key={item.label} className="rounded-xl border border-white/8 bg-white/[0.02] p-3">
              <p className="text-[11px] text-slate-500">{item.label}</p>
              <p className="mt-1 text-sm font-medium text-slate-100">{item.value}</p>
            </div>
          ))}
        </div>

        <div className="mt-5 space-y-2.5">
          {[
            { name: 'POST /api/v1/chat', ms: '96ms', ok: true },
            { name: 'POST /api/v1/forms', ms: '41ms', ok: true },
            { name: 'GET /api/v1/usage', ms: '12ms', ok: true },
          ].map((row) => (
            <div
              key={row.name}
              className="flex items-center justify-between rounded-lg bg-white/[0.02] px-3 py-2 font-mono text-[11px] text-slate-400"
            >
              <span className="flex items-center gap-2">
                <span
                  className={`h-1.5 w-1.5 rounded-full ${row.ok ? 'bg-mint-400' : 'bg-rose-400'}`}
                />
                {row.name}
              </span>
              <span>{row.ms}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function StackStrip() {
  return (
    <section className="border-y border-white/6 bg-ink-900/40">
      <Container className="flex flex-col items-center gap-4 py-8 sm:flex-row sm:justify-between">
        <p className="text-xs tracking-wide text-slate-500 uppercase">Built on</p>
        <div className="flex flex-wrap items-center justify-center gap-x-7 gap-y-2">
          {STACK.map((item) => (
            <span key={item} className="text-sm text-slate-500">
              {item}
            </span>
          ))}
        </div>
      </Container>
    </section>
  );
}

function Features() {
  return (
    <section id="features" className="scroll-mt-24 py-24">
      <Container>
        <SectionHeading
          eyebrow="功能"
          title="该有的都有，不该有的都不在"
          body="模板最容易犯的错是「什么都有」，于是你花三天删掉不需要的模块。这里只保留 SaaS 第一天就绕不过去的东西。"
        />

        <div className="mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((feature, index) => (
            <Card
              key={feature.title}
              className="group transition-colors hover:border-white/16"
            >
              <div className="mb-4 flex h-9 w-9 items-center justify-center rounded-lg border border-brand-500/25 bg-brand-500/10 text-sm font-semibold text-brand-400">
                {String(index + 1).padStart(2, '0')}
              </div>
              <h3 className="text-[15px] font-medium text-white">{feature.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-400">{feature.body}</p>
            </Card>
          ))}
        </div>
      </Container>
    </section>
  );
}

function HowItWorks() {
  const steps = [
    {
      title: '克隆并启动',
      body: 'cp .env.example .env，docker compose up。迁移与种子自动执行，浏览器直接登录。',
      code: 'docker compose up -d --build',
    },
    {
      title: '换成你的品牌',
      body: 'APP_NAME 和业务常量集中在一个文件里，改完即生效，没有隐藏的命名推导。',
      code: 'apps/server/src/config/app.constants.ts',
    },
    {
      title: '开始写业务',
      body: '照着现有模块的结构加 controller / service / schema，菜单与权限写进 seed。',
      code: 'apps/server/src/modules/<your-domain>',
    },
  ];

  return (
    <section className="border-y border-white/6 bg-ink-900/30 py-24">
      <Container>
        <SectionHeading
          eyebrow="上手"
          title="三步进入业务代码"
          body="没有向导、没有交互式脚手架、没有 20 个需要填的配置项。"
        />

        <div className="mt-14 grid gap-5 md:grid-cols-3">
          {steps.map((step, index) => (
            <div key={step.title} className="relative">
              <div className="glass h-full rounded-2xl p-6">
                <span className="text-xs font-medium text-brand-400">
                  STEP {index + 1}
                </span>
                <h3 className="mt-3 text-[15px] font-medium text-white">{step.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-400">{step.body}</p>
                <code className="mt-4 block overflow-x-auto rounded-lg border border-white/8 bg-black/40 px-3 py-2 font-mono text-[11px] text-slate-400">
                  {step.code}
                </code>
              </div>
            </div>
          ))}
        </div>
      </Container>
    </section>
  );
}

function PricingPreview() {
  // 与定价页共用同一个数据源：后台改价，落地页和定价页同时变
  const { plans } = usePlans();

  return (
    <section className="py-24">
      <Container>
        <SectionHeading
          eyebrow="定价"
          title="按用量付费，不按坐席挖坑"
          body="套餐与价格来自后端配置表，改价不用发版；额度随订阅自动到账。"
        />

        <div className="mt-14 grid gap-5 md:grid-cols-3">
          {plans.map((plan) => {
            const highlighted = plan.code === 'pro';
            const free = plan.priceMonthly === 0;
            return (
              <div
                key={plan.id}
                className={`relative rounded-2xl p-6 ${
                  highlighted
                    ? 'glass glow-brand border-brand-500/30'
                    : 'glass'
                }`}
              >
                {highlighted ? (
                  <span className="absolute -top-3 left-6 rounded-full bg-brand-500 px-2.5 py-1 text-[11px] font-medium text-white">
                    最受欢迎
                  </span>
                ) : null}
                <p className="text-sm font-medium text-white">{plan.name}</p>
                <p className="mt-4 flex items-baseline gap-1">
                  <span className="text-3xl font-semibold tracking-tight text-white">
                    ¥{formatCny(plan.priceMonthly)}
                  </span>
                  <span className="text-sm text-slate-500">/月</span>
                </p>
                <p className="mt-2 text-sm text-slate-400">{plan.description}</p>

                <ul className="mt-6 space-y-2.5">
                  <li className="flex gap-2 text-sm text-slate-300">
                    <CheckIcon />
                    每月 {formatNumber(plan.creditsPerCycle)} 额度
                  </li>
                  <li className="flex gap-2 text-sm text-slate-300">
                    <CheckIcon />
                    {plan.maxMembers} 名成员
                  </li>
                  {planFeatures(plan).map((item) => (
                    <li key={item} className="flex gap-2 text-sm text-slate-300">
                      <CheckIcon />
                      {item}
                    </li>
                  ))}
                </ul>

                <ButtonLink
                  to={free ? '/register' : '/pricing'}
                  variant={highlighted ? 'primary' : 'outline'}
                  className="mt-7 w-full"
                >
                  {free ? '免费开始' : `选择 ${plan.name}`}
                </ButtonLink>
              </div>
            );
          })}
        </div>

        <p className="mt-6 text-center text-xs text-slate-500">
          价格是模板里的示例值 —— <Link to="/pricing" className="text-brand-400 hover:underline">定价页</Link> 支持月付/年付切换。
        </p>
      </Container>
    </section>
  );
}

function Faq() {
  return (
    <section id="faq" className="scroll-mt-24 border-t border-white/6 py-24">
      <Container className="grid gap-12 lg:grid-cols-[0.8fr_1.2fr]">
        <SectionHeading
          eyebrow="常见问题"
          title="先说清楚不是什么"
          body="它不是万能后台，也不承诺帮你做增长。它只负责把地基打好。"
          align="left"
        />

        <div className="divide-y divide-white/8">
          {FAQ.map((item) => (
            <details key={item.q} className="group py-5">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-[15px] font-medium text-slate-100">
                {item.q}
                <span className="text-slate-500 transition group-open:rotate-45">+</span>
              </summary>
              <p className="mt-3 text-sm leading-relaxed text-slate-400">{item.a}</p>
            </details>
          ))}
        </div>
      </Container>
    </section>
  );
}

function FinalCta() {
  return (
    <section className="relative overflow-hidden py-24">
      <div className="pointer-events-none absolute inset-x-0 top-1/2 h-[300px] -translate-y-1/2 bg-brand-600/15 blur-[120px]" />
      <Container className="relative">
        <div className="glass rounded-3xl px-8 py-14 text-center">
          <h2 className="text-3xl font-semibold tracking-tight text-white sm:text-4xl">
            今天就把第一个用户注册进来
          </h2>
          <p className="mx-auto mt-4 max-w-xl text-sm leading-relaxed text-slate-400">
            {BRAND.name} 的默认配置已经能跑通注册、登录、控制台和计费展示，
            剩下的只是你的产品逻辑。
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <ButtonLink to="/register" size="lg">
              创建账号
            </ButtonLink>
            <ButtonLink to="/pricing" variant="outline" size="lg">
              了解定价
            </ButtonLink>
          </div>
        </div>
      </Container>
    </section>
  );
}

function SectionHeading({
  eyebrow,
  title,
  body,
  align = 'center',
}: {
  eyebrow: string;
  title: string;
  body?: string;
  align?: 'center' | 'left';
}) {
  return (
    <div className={align === 'center' ? 'mx-auto max-w-2xl text-center' : 'max-w-xl'}>
      <p className="text-xs font-medium tracking-[0.16em] text-brand-400 uppercase">
        {eyebrow}
      </p>
      <h2 className="mt-3 text-[28px] leading-tight font-semibold tracking-tight text-white sm:text-[34px]">
        {title}
      </h2>
      {body ? (
        <p className="mt-4 text-sm leading-relaxed text-slate-400">{body}</p>
      ) : null}
    </div>
  );
}

function CheckIcon() {
  return (
    <svg
      viewBox="0 0 20 20"
      className="mt-0.5 h-4 w-4 shrink-0 text-mint-400"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
    >
      <path d="M4 10.5l4 4 8-9" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
