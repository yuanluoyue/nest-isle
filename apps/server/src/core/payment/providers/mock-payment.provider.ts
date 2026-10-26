import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import type {
  CreatePaymentParams,
  CreatePaymentResult,
  ParsedWebhook,
  PaymentProvider,
  WebhookOrderStatus,
} from '../payment.port';

/**
 * 模拟支付通道。
 *
 * 它的用途不是「假支付」，而是让订阅闭环在没有真实商户号的情况下
 * 也能端到端跑通并写进集成测试：下单 → 回调 → 开始订阅 → 发额度 → 记佣金。
 *
 * 关键点：**回调仍然要验签**。如果 mock 通道跳过验签，
 * 接入真实通道时这段代码路径就从没被验证过，线上第一笔就可能被伪造回调白嫖。
 */
@Injectable()
export class MockPaymentProvider implements PaymentProvider {
  readonly name = 'mock';
  private readonly logger = new Logger(MockPaymentProvider.name);

  constructor(private readonly secret: string) {}

  async createPayment(
    params: CreatePaymentParams,
  ): Promise<CreatePaymentResult> {
    const providerOrderId = `mock_${randomUUID().replace(/-/g, '')}`;

    this.logger.log(
      `[mock] 创建支付单 ${params.orderNo} 金额 ${params.amount} 分 → ${providerOrderId}`,
    );

    return {
      providerOrderId,
      // 指向前端的模拟收银台，方便手动点「支付成功」
      payUrl: `/mock-pay?orderNo=${encodeURIComponent(params.orderNo)}`,
      payload: {
        providerOrderId,
        amount: params.amount,
        currency: params.currency,
      },
    };
  }

  async parseWebhook(
    headers: Record<string, string | string[] | undefined>,
    body: unknown,
  ): Promise<ParsedWebhook> {
    const payload = (body ?? {}) as Record<string, unknown>;
    const signature = this.header(headers, 'x-mock-signature');

    if (!signature) {
      throw new BadRequestException('缺少回调签名');
    }

    const orderNo = String(payload.orderNo ?? '');
    const status = String(payload.status ?? '');
    const providerOrderId = String(payload.providerOrderId ?? '');

    if (!orderNo || !providerOrderId) {
      throw new BadRequestException('回调缺少必要字段');
    }

    const expected = this.sign(orderNo, status, providerOrderId);
    if (!this.safeEqual(signature, expected)) {
      throw new BadRequestException('回调签名校验失败');
    }

    if (status !== 'paid' && status !== 'failed' && status !== 'refunded') {
      throw new BadRequestException(`未知的支付状态: ${status}`);
    }

    return { orderNo, providerOrderId, status, raw: payload };
  }

  /** 测试与前端模拟收银台用，生产通道不会暴露这个 */
  sign(orderNo: string, status: string, providerOrderId: string): string {
    return createHmac('sha256', this.secret)
      .update(`${orderNo}.${status}.${providerOrderId}`)
      .digest('hex');
  }

  /** 供 BillingService 的模拟收银台使用，签名逻辑与真实回调完全同一条路径 */
  signCallback(
    orderNo: string,
    status: WebhookOrderStatus,
    providerOrderId: string,
  ): string {
    return this.sign(orderNo, status, providerOrderId);
  }

  private header(
    headers: Record<string, string | string[] | undefined>,
    key: string,
  ): string | undefined {
    const value = headers[key];
    return Array.isArray(value) ? value[0] : value;
  }

  private safeEqual(a: string, b: string): boolean {
    const bufA = Buffer.from(a);
    const bufB = Buffer.from(b);
    // 长度不同直接返回 false，避免 timingSafeEqual 抛错
    if (bufA.length !== bufB.length) return false;
    return timingSafeEqual(bufA, bufB);
  }
}
