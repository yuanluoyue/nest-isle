import { useState } from 'react';
import { PLANS } from '@/lib/config';
import { Badge, Container } from '@/components/ui/Primitives';
import { ButtonLink } from '@/components/ui/Button';

const COMPARISON = [
  { label: '成员数', free: '1', pro: '5', team: '不限' },
  { label: '每月 API 调用', free: '500', pro: '50,000', team: '500,000' },
  { label: '日志保留', free: '7 天', pro: '30 天', team: '90 天' },
  { label: '链路追踪', free: '—', pro: '✓', team: '✓' },
  { label: '自定义域名', free: '—', pro: '✓', team: '✓' },
  { label: 'SSO / 审计导出', free: '—', pro: '—', team: '✓' },
  { label: '支持', free: '社区', pro: '邮件优先', team: '专属渠道' },
];

export function Pricing() {
  const [yearly, setYearly] = useState(false);

  return (
    <Container className="py-16 sm:py-20">
      <div className="mx-auto max-w-2xl text-center">
        <Badge>定价</Badge>
        <h1 className="mt-5 text-[34px] leading-tight font-semibold tracking-tight text-white sm:text-[42px]">
          先免费跑起来，再决定付多少
        </h1>
        <p className="mt-4 text-sm leading-relaxed text-slate-400">
          所有档位都包含完整功能，区别只在用量与协作规模。年付省两个月。
        </p>

        <div className="mt-8 inline-flex items-center rounded-full border border-white/10 bg-white/[0.03] p-1">
          <button
            onClick={() => setYearly(false)}
            className={`rounded-full px-4 py-1.5 text-sm transition ${
              yearly ? 'text-slate-400' : 'bg-white/10 text-white'
            }`}
          >
            月付
          </button>
          <button
            onClick={() => setYearly(true)}
            className={`rounded-full px-4 py-1.5 text-sm transition ${
              yearly ? 'bg-white/10 text-white' : 'text-slate-400'
            }`}
          >
            年付
            <span className="ml-1.5 text-xs text-mint-400">省 17%</span>
          </button>
        </div>
      </div>

      <div className="mt-14 grid gap-5 md:grid-cols-3">
        {PLANS.map((plan) => {
          const price = yearly ? Math.round(plan.yearly / 12) : plan.monthly;
          return (
            <div
              key={plan.id}
              className={`relative flex flex-col rounded-2xl p-6 ${
                plan.highlighted ? 'glass glow-brand border-brand-500/30' : 'glass'
              }`}
            >
              {plan.highlighted ? (
                <span className="absolute -top-3 left-6 rounded-full bg-brand-500 px-2.5 py-1 text-[11px] font-medium text-white">
                  最受欢迎
                </span>
              ) : null}

              <p className="text-sm font-medium text-white">{plan.name}</p>
              <p className="mt-1 text-xs text-slate-500">{plan.description}</p>

              <p className="mt-6 flex items-baseline gap-1">
                <span className="text-4xl font-semibold tracking-tight text-white">
                  ¥{price}
                </span>
                <span className="text-sm text-slate-500">/月</span>
              </p>
              <p className="mt-1 h-4 text-xs text-slate-500">
                {yearly && plan.yearly > 0 ? `年付 ¥${plan.yearly}，一次付清` : null}
              </p>

              <ul className="mt-6 flex-1 space-y-2.5">
                {plan.features.map((item) => (
                  <li key={item} className="flex gap-2 text-sm text-slate-300">
                    <svg
                      viewBox="0 0 20 20"
                      className="mt-0.5 h-4 w-4 shrink-0 text-mint-400"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.8"
                    >
                      <path d="M4 10.5l4 4 8-9" strokeLinecap="round" />
                    </svg>
                    {item}
                  </li>
                ))}
              </ul>

              <ButtonLink
                to="/register"
                variant={plan.highlighted ? 'primary' : 'outline'}
                className="mt-7 w-full"
              >
                {plan.cta}
              </ButtonLink>
            </div>
          );
        })}
      </div>

      <div className="mt-20">
        <h2 className="text-lg font-medium text-white">逐项对比</h2>
        <div className="mt-5 overflow-x-auto rounded-2xl border border-white/8">
          <table className="w-full min-w-[560px] text-sm">
            <thead>
              <tr className="border-b border-white/8 bg-white/[0.02] text-left text-xs text-slate-500">
                <th className="px-5 py-3 font-normal">能力</th>
                <th className="px-5 py-3 font-normal">Free</th>
                <th className="px-5 py-3 font-normal">Pro</th>
                <th className="px-5 py-3 font-normal">Team</th>
              </tr>
            </thead>
            <tbody>
              {COMPARISON.map((row) => (
                <tr key={row.label} className="border-b border-white/6 last:border-0">
                  <td className="px-5 py-3 text-slate-300">{row.label}</td>
                  <td className="px-5 py-3 text-slate-400">{row.free}</td>
                  <td className="px-5 py-3 text-slate-200">{row.pro}</td>
                  <td className="px-5 py-3 text-slate-200">{row.team}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-4 text-xs text-slate-500">
          表格与上方卡片共用 <code className="text-slate-400">src/lib/config.ts</code> 里的常量，
          改一处两边同步 —— 这是刻意的设计，避免「落地页和后台价格对不上」。
        </p>
      </div>
    </Container>
  );
}
