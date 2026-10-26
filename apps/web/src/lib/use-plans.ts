import { useEffect, useState } from 'react';
import { api, type Plan } from './api';

/**
 * 套餐数据来自后端 `/billing/plans`（公开接口），后台改价后前端立刻跟着变。
 *
 * 下面这份 fallback 只在接口不可达时使用（后端没起、网络断、首屏竞态）。
 * 它的存在不是为了「兜底显示假数据」，而是为了让营销页在 API 挂掉时
 * 仍然能正常渲染——定价页白屏比价格旧几小时糟糕得多。
 * 数值与 database/seeds/admin.seed.ts 里的套餐种子保持一致。
 */
export const FALLBACK_PLANS: Plan[] = [
  {
    id: 'fallback-free',
    code: 'free',
    name: '免费版',
    description: '个人试用，够跑通完整流程',
    priceMonthly: 0,
    priceYearly: 0,
    creditsPerCycle: 1_000,
    maxMembers: 1,
    features: ['基础额度', '社区支持'],
    sort: 0,
    status: 0,
  },
  {
    id: 'fallback-pro',
    code: 'pro',
    name: '专业版',
    description: '独立开发者的主力套餐',
    priceMonthly: 3_900,
    priceYearly: 39_000,
    creditsPerCycle: 50_000,
    maxMembers: 5,
    features: ['5 万额度/月', '可观测性接入', '邮件支持'],
    sort: 1,
    status: 0,
  },
  {
    id: 'fallback-team',
    code: 'team',
    name: '团队版',
    description: '多人协作与更高额度',
    priceMonthly: 12_900,
    priceYearly: 129_000,
    creditsPerCycle: 200_000,
    maxMembers: 20,
    features: ['20 万额度/月', '团队成员', '优先支持'],
    sort: 2,
    status: 0,
  },
];

export function usePlans() {
  const [plans, setPlans] = useState<Plan[]>(FALLBACK_PLANS);
  const [loading, setLoading] = useState(true);
  /** true 表示当前展示的是兜底数据，页面可以据此提示「价格为缓存值」 */
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    let alive = true;
    api
      .listPlans()
      .then((data) => {
        if (!alive) return;
        if (Array.isArray(data) && data.length > 0) {
          setPlans(data);
          setOffline(false);
        }
      })
      .catch(() => {
        if (alive) setOffline(true);
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, []);

  return { plans, loading, offline };
}

/** 把套餐的 features jsonb 转成字符串数组，兼容后端返回 null 或非数组 */
export function planFeatures(plan: Plan): string[] {
  if (!Array.isArray(plan.features)) return [];
  return plan.features.filter((item): item is string => typeof item === 'string');
}

/** 数字加千分位，用于额度这类大数 */
export function formatNumber(value: number): string {
  return value.toLocaleString('zh-CN');
}
