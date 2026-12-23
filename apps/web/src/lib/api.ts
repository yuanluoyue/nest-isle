import { createApiHttpClient, formatCny } from '@nest-isle/shared';
import type {
  AffiliateCommission,
  AffiliateStats,
  AuthResult,
  CreatedOrder,
  CreditTransaction,
  Order,
  Plan,
  Subscription,
  SubscriptionInfo,
  User,
} from '@nest-isle/shared';
import { useAuthStore } from '@/stores/auth';

export { formatCny };
export type {
  AffiliateCommission,
  AffiliateStats,
  AuthResult,
  CreatedOrder,
  CreditTransaction,
  Order,
  Plan,
  Subscription,
  SubscriptionInfo,
  User,
};

const http = createApiHttpClient({
  baseURL: '/api/v1',
  timeout: 15_000,
  getAccessToken: () => useAuthStore.getState().accessToken,
  getRefreshToken: () => useAuthStore.getState().refreshToken,
  setTokens: (accessToken, refreshToken) =>
    useAuthStore.getState().setTokens(accessToken, refreshToken),
  clearAuth: () => useAuthStore.getState().clear(),
});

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
