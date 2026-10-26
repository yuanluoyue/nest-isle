/** 支付通道端口。接 Stripe / 微信支付时新增实现，订单与订阅逻辑不用改。 */

export interface CreatePaymentParams {
  orderNo: string;
  /** 单位：分 */
  amount: number;
  currency: string;
  subject: string;
  returnUrl?: string;
}

export interface CreatePaymentResult {
  providerOrderId: string;
  /** 前端需要跳转/调起支付的地址；null 表示无需跳转 */
  payUrl: string | null;
  /** 通道原始返回，落库备查 */
  payload: Record<string, unknown>;
}

export type WebhookOrderStatus = 'paid' | 'failed' | 'refunded';

export interface ParsedWebhook {
  orderNo: string;
  providerOrderId: string;
  status: WebhookOrderStatus;
  raw: Record<string, unknown>;
}

export interface PaymentProvider {
  readonly name: string;
  createPayment(params: CreatePaymentParams): Promise<CreatePaymentResult>;
  /**
   * 解析并**验签**回调。
   * 验签必须在 provider 内部完成：把未验签的报文交给业务层是最常见的资损来源。
   */
  parseWebhook(
    headers: Record<string, string | string[] | undefined>,
    body: unknown,
  ): Promise<ParsedWebhook>;

  /**
   * 仅模拟通道实现：为本地「模拟收银台」生成一份合法签名的回调。
   *
   * 真实通道（Stripe / 微信）不可能在客户端自己签出回调，所以这个方法必须保持可选，
   * 并且业务层只允许在非生产 + mock 通道下调用（见 BillingService.mockPay）。
   */
  signCallback?(
    orderNo: string,
    status: WebhookOrderStatus,
    providerOrderId: string,
  ): string;
}

export const PAYMENT_PROVIDER = Symbol('PAYMENT_PROVIDER');
