import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, formatCny, type Plan } from '@/lib/api';
import { usePlans, planFeatures, formatNumber } from '@/lib/use-plans';
import { useAuthStore } from '@/stores/auth';
import { Container } from '@/components/ui/Primitives';
import { Button, ButtonLink } from '@/components/ui/Button';
import { Skeleton } from '@/components/ui/Skeleton';

const CHECKOUT_ERROR = '下单失败，请稍后重试';

export function Pricing() {
  const [yearly, setYearly] = useState(false);
  const [pendingCode, setPendingCode] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const navigate = useNavigate();
  const { plans, loading, offline } = usePlans();
  const accessToken = useAuthStore((state) => state.accessToken);

  const cycle: 'month' | 'year' = yearly ? 'year' : 'month';

  /** 免费档直接开通（跳注册）；付费档登录后下单，未登录先把选择带到注册页 */
  const handleChoose = async (plan: Plan) => {
    setError(null);

    if (plan.priceMonthly === 0 && plan.priceYearly === 0) {
      navigate(accessToken ? '/dashboard' : '/register');
      return;
    }

    if (!accessToken) {
      navigate(`/register?plan=${plan.code}&cycle=${cycle}`);
      return;
    }

    setPendingCode(plan.code);
    try {
      const created = await api.createOrder({
        planCode: plan.code,
        billingCycle: cycle,
      });
      // payUrl 由支付通道给出（mock 通道指向内置收银台）
      if (created.payUrl) {
        navigate(created.payUrl);
      } else {
        navigate('/settings?tab=billing');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : CHECKOUT_ERROR);
    } finally {
      setPendingCode(null);
    }
  };

  return (
    <Container className="py-16 sm:py-20">
      <div className="mx-auto max-w-2xl text-center">
        <h1 className="text-[34px] leading-tight font-semibold tracking-tight text-white sm:text-[42px]">
          先免费跑起来，再决定付多少
        </h1>
        <p className="mt-4 text-sm leading-relaxed text-slate-400">
          所有档位都包含完整功能，区别只在用量与协作规模。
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

      {error ? (
        <p className="mx-auto mt-8 max-w-md rounded-xl border border-rose-400/30 bg-rose-400/10 px-4 py-3 text-center text-sm text-rose-200">
          {error}
        </p>
      ) : null}

      <div className="mt-14 grid gap-5 md:grid-cols-3">
        {loading
          ? [0, 1, 2].map((index) => (
              <div key={index} className="glass flex flex-col rounded-2xl p-6">
                <Skeleton className="h-4 w-20" />
                <Skeleton className="mt-3 h-3 w-32" />
                <Skeleton className="mt-6 h-10 w-24" />
                <div className="mt-6 flex-1 space-y-2.5">
                  <Skeleton className="h-3 w-full" />
                  <Skeleton className="h-3 w-4/5" />
                  <Skeleton className="h-3 w-3/5" />
                </div>
                <Skeleton className="mt-7 h-10 w-full" />
              </div>
            ))
          : plans.map((plan) => {
              const highlighted = plan.code === 'pro';
              const free = plan.priceMonthly === 0 && plan.priceYearly === 0;
              const monthly = yearly
                ? Math.round(plan.priceYearly / 12)
                : plan.priceMonthly;
              const features = planFeatures(plan);
              const pending = pendingCode === plan.code;

              return (
                <div
                  key={plan.id}
                  className={`relative flex flex-col rounded-2xl p-6 ${
                    highlighted ? 'glass glow-brand border-brand-500/30' : 'glass'
                  }`}
                >
                  {highlighted ? (
                    <span className="absolute -top-3 left-6 rounded-full bg-brand-500 px-2.5 py-1 text-[11px] font-medium text-white">
                      最受欢迎
                    </span>
                  ) : null}

                  <p className="text-sm font-medium text-white">{plan.name}</p>
                  <p className="mt-1 text-xs text-slate-500">
                    {plan.description ?? ''}
                  </p>

                  <p className="mt-6 flex items-baseline gap-1">
                    <span className="text-4xl font-semibold tracking-tight text-white">
                      ¥{formatCny(monthly)}
                    </span>
                    <span className="text-sm text-slate-500">/月</span>
                  </p>
                  <p className="mt-1 h-4 text-xs text-slate-500">
                    {yearly && plan.priceYearly > 0
                      ? `年付 ¥${formatCny(plan.priceYearly)}，一次付清`
                      : null}
                  </p>

                  <ul className="mt-6 flex-1 space-y-2.5">
                    <li className="flex gap-2 text-sm text-slate-300">
                      <Check />
                      每月 {formatNumber(plan.creditsPerCycle)} 额度
                    </li>
                    <li className="flex gap-2 text-sm text-slate-300">
                      <Check />
                      {plan.maxMembers} 名成员
                    </li>
                    {features.map((item) => (
                      <li key={item} className="flex gap-2 text-sm text-slate-300">
                        <Check />
                        {item}
                      </li>
                    ))}
                  </ul>

                  {free ? (
                    <ButtonLink
                      to={accessToken ? '/dashboard' : '/register'}
                      variant={highlighted ? 'primary' : 'outline'}
                      className="mt-7 w-full"
                    >
                      {accessToken ? '进入控制台' : '免费开始'}
                    </ButtonLink>
                  ) : (
                    <Button
                      variant={highlighted ? 'primary' : 'outline'}
                      className="mt-7 w-full"
                      disabled={pending}
                      onClick={() => void handleChoose(plan)}
                    >
                      {pending
                        ? '正在创建订单…'
                        : accessToken
                          ? `升级到 ${plan.name}`
                          : `选择 ${plan.name}`}
                    </Button>
                  )}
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
                {plans.map((plan) => (
                  <th key={plan.id} className="px-5 py-3 font-normal">
                    {plan.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              <tr className="border-b border-white/6">
                <td className="px-5 py-3 text-slate-300">每月额度</td>
                {plans.map((plan) => (
                  <td key={plan.id} className="px-5 py-3 text-slate-200">
                    {formatNumber(plan.creditsPerCycle)}
                  </td>
                ))}
              </tr>
              <tr className="border-b border-white/6">
                <td className="px-5 py-3 text-slate-300">成员数</td>
                {plans.map((plan) => (
                  <td key={plan.id} className="px-5 py-3 text-slate-200">
                    {plan.maxMembers}
                  </td>
                ))}
              </tr>
              <tr className="border-b border-white/6">
                <td className="px-5 py-3 text-slate-300">月付价格</td>
                {plans.map((plan) => (
                  <td key={plan.id} className="px-5 py-3 text-slate-200">
                    {plan.priceMonthly === 0 ? '免费' : `¥${formatCny(plan.priceMonthly)}`}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="px-5 py-3 text-slate-300">年付价格</td>
                {plans.map((plan) => (
                  <td key={plan.id} className="px-5 py-3 text-slate-200">
                    {plan.priceYearly === 0 ? '免费' : `¥${formatCny(plan.priceYearly)}`}
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
        {offline ? (
          <p className="mt-4 text-xs text-slate-500">
            暂时连不上后端，当前显示的是缓存价格。
          </p>
        ) : null}
      </div>
    </Container>
  );
}

function Check() {
  return (
    <svg
      viewBox="0 0 20 20"
      className="mt-0.5 h-4 w-4 shrink-0 text-mint-400"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
    >
      <path d="M4 10.5l4 4 8-9" strokeLinecap="round" />
    </svg>
  );
}
