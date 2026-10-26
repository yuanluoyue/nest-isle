import axios, { type AxiosInstance, type InternalAxiosRequestConfig } from 'axios';
import { useAuthStore } from '@/stores/auth';

interface ApiEnvelope<T> {
  code: number;
  message: string;
  data: T;
  time: string;
}

export interface User {
  id: string;
  username: string;
  nickname?: string | null;
  email?: string | null;
  avatar?: string | null;
}

export interface AuthResult {
  accessToken: string;
  refreshToken: string;
  user: User;
}

// ---------- 计费相关（与后端 /billing 接口对齐） ----------

export interface Plan {
  id: string;
  code: string;
  name: string;
  description?: string | null;
  /** 单位都是「分」，展示时除以 100 */
  priceMonthly: number;
  priceYearly: number;
  creditsPerCycle: number;
  maxMembers: number;
  features?: string[] | null;
  sort: number;
  status: number;
}

export interface Subscription {
  id: string;
  planId: string;
  /** 0=待生效 1=生效中 2=已取消 3=已过期 */
  status: number;
  billingCycle: string;
  currentPeriodStart: string;
  currentPeriodEnd: string;
  cancelAtPeriodEnd: number;
}

export interface SubscriptionInfo {
  plan: Plan | null;
  subscription: Subscription | null;
  credits: number;
}

export interface Order {
  id: string;
  orderNo: string;
  planId: string;
  billingCycle: string;
  /** 单位：分 */
  amount: number;
  currency: string;
  /** 0=待支付 1=已支付 2=已取消 3=已退款 */
  status: number;
  provider: string;
  paidAt?: string | null;
  expiresAt?: string | null;
  createdAt: string;
}

export interface CreatedOrder {
  order: Order;
  payUrl: string | null;
  provider: string;
}

export interface CreditTransaction {
  id: string;
  /** 正数为入账，负数为消耗 */
  amount: number;
  balanceAfter: number;
  /** grant / recharge / consume / refund / expire */
  type: string;
  refType?: string | null;
  refId?: string | null;
  remark?: string | null;
  createdAt: string;
}

export interface AffiliateCommission {
  id: string;
  orderAmount: number;
  commissionRate: number;
  amount: number;
  /** 0=待确认 1=已确认 2=已结算 3=已作废 */
  status: number;
  createdAt: string;
}

export interface AffiliateStats {
  code: string;
  /** 万分比：2000 = 20% */
  commissionRate: number;
  totalEarned: number;
  totalSettled: number;
  referralCount: number;
  commissionCount: number;
  recent: AffiliateCommission[];
}

/** 分 → 展示用金额，去掉多余的小数位 */
export function formatCny(cents: number): string {
  const yuan = cents / 100;
  return Number.isInteger(yuan) ? String(yuan) : yuan.toFixed(2);
}

const http: AxiosInstance = axios.create({
  baseURL: '/api/v1',
  timeout: 15_000,
});

http.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  const token = useAuthStore.getState().accessToken;
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

let refreshing = false;
let waiters: Array<(token: string) => void> = [];

http.interceptors.response.use(
  (response) => {
    const envelope = response.data as ApiEnvelope<unknown>;
    if (envelope && typeof envelope === 'object' && 'code' in envelope) {
      if (envelope.code !== 200) throw new Error(envelope.message || '请求失败');
      return envelope.data as never;
    }
    return response.data as never;
  },
  async (error) => {
    const original = error.config as InternalAxiosRequestConfig & {
      _retry?: boolean;
    };
    const status = error.response?.status;

    if (status === 401 && !original?._retry) {
      const refreshToken = useAuthStore.getState().refreshToken;
      if (!refreshToken) {
        useAuthStore.getState().clear();
        return Promise.reject(new Error('登录已过期，请重新登录'));
      }

      if (refreshing) {
        return new Promise((resolve) => {
          waiters.push((token: string) => {
            original.headers.Authorization = `Bearer ${token}`;
            resolve(http(original));
          });
        });
      }

      original._retry = true;
      refreshing = true;
      try {
        const { data } = await axios.post<ApiEnvelope<AuthResult>>(
          '/api/v1/auth/refresh',
          { refreshToken },
        );
        const tokens = data.data;
        useAuthStore.getState().setTokens(tokens.accessToken, tokens.refreshToken);
        waiters.forEach((fn) => fn(tokens.accessToken));
        waiters = [];
        original.headers.Authorization = `Bearer ${tokens.accessToken}`;
        return http(original);
      } catch {
        useAuthStore.getState().clear();
        return Promise.reject(new Error('登录已过期，请重新登录'));
      } finally {
        refreshing = false;
      }
    }

    const message =
      error.response?.data?.message ?? error.message ?? '网络异常，请稍后重试';
    return Promise.reject(new Error(message));
  },
);

export const api = {
  getCaptcha: () =>
    http.get<never, { captchaId: string; svg: string }>('/auth/captcha'),

  login: (payload: { username: string; password: string }) =>
    http.post<never, AuthResult>('/auth/login', payload),

  register: (payload: {
    username: string;
    password: string;
    email?: string;
    nickname?: string;
    affiliateCode?: string;
  }) => http.post<never, AuthResult>('/auth/register', payload),

  logout: () => http.post<never, void>('/auth/logout'),

  profile: () => http.get<never, User>('/auth/profile'),

  updateProfile: (payload: Partial<Pick<User, 'nickname' | 'email'>>) =>
    http.put<never, User>('/auth/profile', payload),

  // ---------- 计费 ----------
  listPlans: () => http.get<never, Plan[]>('/billing/plans'),

  createOrder: (payload: {
    planCode: string;
    billingCycle: 'month' | 'year';
    affiliateCode?: string;
  }) => http.post<never, CreatedOrder>('/billing/orders', payload),

  subscription: () => http.get<never, SubscriptionInfo>('/billing/subscription'),

  orders: () => http.get<never, Order[]>('/billing/orders'),

  credits: () => http.get<never, { balance: number }>('/billing/credits'),

  creditTransactions: (page = 1, pageSize = 20) =>
    http.get<
      never,
      { list: CreditTransaction[]; total: number; page: number; pageSize: number }
    >('/billing/credits/transactions', { params: { page, pageSize } }),

  affiliate: () => http.get<never, AffiliateStats>('/billing/affiliate'),

  /** 仅 mock 通道 + 非生产可用；生产环境后端返回 404 */
  mockPay: (orderNo: string) =>
    http.post<never, { handled: boolean }>(
      `/billing/dev/pay/${encodeURIComponent(orderNo)}`,
    ),
};

export default http;
