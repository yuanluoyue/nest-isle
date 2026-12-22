import { describe, it, expect } from 'vitest';
import { FALLBACK_PLANS, planFeatures, formatNumber } from './use-plans';
import type { Plan } from './api';

describe('planFeatures', () => {
  it('过滤掉非字符串项，保留字符串数组', () => {
    const plan = {
      features: ['额度', 123, null, '支持', { a: 1 }],
    } as unknown as Plan;

    expect(planFeatures(plan)).toEqual(['额度', '支持']);
  });

  it('features 非数组（null/undefined）时返回空数组', () => {
    expect(planFeatures({ features: null } as Plan)).toEqual([]);
    expect(planFeatures({} as Plan)).toEqual([]);
    expect(planFeatures({ features: 'x' } as unknown as Plan)).toEqual([]);
  });
});

describe('formatNumber', () => {
  it('按千分位格式化', () => {
    expect(formatNumber(1000)).toBe('1,000');
    expect(formatNumber(50000)).toBe('50,000');
    expect(formatNumber(0)).toBe('0');
  });
});

describe('FALLBACK_PLANS', () => {
  it('套餐编码唯一且按 sort 升序排列', () => {
    const codes = FALLBACK_PLANS.map((p) => p.code);
    expect(new Set(codes).size).toBe(codes.length);

    const sorts = FALLBACK_PLANS.map((p) => p.sort);
    expect([...sorts].sort((a, b) => a - b)).toEqual(sorts);
  });

  it('付费套餐年付价格不低于月付，免费套餐价格为 0', () => {
    for (const plan of FALLBACK_PLANS) {
      if (plan.code === 'free') {
        expect(plan.priceMonthly).toBe(0);
        expect(plan.priceYearly).toBe(0);
      } else {
        expect(plan.priceMonthly).toBeGreaterThan(0);
        expect(plan.priceYearly).toBeGreaterThanOrEqual(plan.priceMonthly);
      }
    }
  });
});
