/** 后端统一响应包装 */
export interface ApiEnvelope<T = unknown> {
  code: number;
  message: string;
  data: T;
  time: string;
}

export interface PageResult<T> {
  list: T[];
  total: number;
  page: number;
  pageSize: number;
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
