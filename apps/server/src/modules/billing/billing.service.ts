import {
  Injectable,
  NotFoundException,
  BadRequestException,
  Inject,
  Logger,
} from '@nestjs/common';
import { eq, and, isNull, asc, inArray, desc } from 'drizzle-orm';
import { randomBytes } from 'node:crypto';
import { DatabaseService } from '../../database/database.service';
import {
  sysPlan,
  sysOrder,
  sysSubscription,
  sysAffiliate,
} from '../../database/schema';
import {
  PAYMENT_PROVIDER,
  type PaymentProvider,
} from '../../core/payment/payment.port';
import { CreditService } from './credit/credit.service';
import { AffiliateService } from './affiliate/affiliate.service';
import { CreateOrderDto } from './order/dto/create-order.dto';

@Injectable()
export class BillingService {
  private readonly logger = new Logger(BillingService.name);

  constructor(
    private readonly databaseService: DatabaseService,
    @Inject(PAYMENT_PROVIDER) private readonly payment: PaymentProvider,
    private readonly creditService: CreditService,
    private readonly affiliateService: AffiliateService,
  ) {}

  private get db() {
    return this.databaseService.db;
  }

  async listPlans() {
    return this.db.query.sysPlan.findMany({
      where: and(isNull(sysPlan.deletedAt), eq(sysPlan.status, 0)),
      orderBy: [asc(sysPlan.sort)],
    });
  }

  async createOrder(userId: string, dto: CreateOrderDto) {
    const plan = await this.db.query.sysPlan.findFirst({
      where: and(
        eq(sysPlan.code, dto.planCode),
        isNull(sysPlan.deletedAt),
        eq(sysPlan.status, 0),
      ),
    });
    if (!plan) throw new NotFoundException('套餐不存在或已下架');

    const amount =
      dto.billingCycle === 'year' ? plan.priceYearly : plan.priceMonthly;
    if (amount <= 0) {
      throw new BadRequestException('该套餐无需支付，请直接使用免费版');
    }

    const orderNo = this.generateOrderNo();
    const payment = await this.payment.createPayment({
      orderNo,
      amount,
      currency: 'CNY',
      subject: `${plan.name} · ${dto.billingCycle === 'year' ? '年付' : '月付'}`,
    });

    const [order] = await this.db
      .insert(sysOrder)
      .values({
        orderNo,
        userId,
        planId: plan.id,
        billingCycle: dto.billingCycle,
        amount,
        currency: 'CNY',
        status: 0,
        provider: this.payment.name,
        providerOrderId: payment.providerOrderId,
        affiliateCode: dto.affiliateCode?.toUpperCase() ?? null,
        // 未支付订单 30 分钟后自动作废，避免垃圾单长期占着「待支付」
        expiresAt: new Date(Date.now() + 30 * 60 * 1000),
      })
      .returning();

    return { order, payUrl: payment.payUrl, provider: this.payment.name };
  }

  /**
   * 支付回调。
   *
   * 这里做四件事，顺序不能乱：验签 → 幂等 → 落订单 → 发权益。
   * 幂等判断必须在发权益之前，否则通道重试会把额度发两次。
   */
  async handleWebhook(
    providerName: string,
    headers: Record<string, string | string[] | undefined>,
    body: unknown,
  ) {
    const parsed = await this.payment.parseWebhook(headers, body);

    const order = await this.db.query.sysOrder.findFirst({
      where: eq(sysOrder.orderNo, parsed.orderNo),
    });
    if (!order) throw new NotFoundException('订单不存在');
    if (order.provider !== providerName) {
      throw new BadRequestException('回调通道与订单不匹配');
    }

    // 已支付：直接返回成功，让通道停止重试
    if (order.status === 1) {
      return { handled: true, duplicated: true };
    }
    if (order.status === 2 || order.status === 3) {
      throw new BadRequestException('订单已取消或已退款，不接受支付回调');
    }

    if (parsed.status === 'failed') {
      await this.db
        .update(sysOrder)
        .set({ status: 4, rawPayload: parsed.raw, updatedAt: new Date() })
        .where(eq(sysOrder.id, order.id));
      return { handled: true, status: 'failed' };
    }

    if (parsed.status === 'refunded') {
      await this.db
        .update(sysOrder)
        .set({ status: 3, rawPayload: parsed.raw, updatedAt: new Date() })
        .where(eq(sysOrder.id, order.id));
      return { handled: true, status: 'refunded' };
    }

    const plan = await this.db.query.sysPlan.findFirst({
      where: eq(sysPlan.id, order.planId),
    });

    const { start, end } = this.computePeriod(order.billingCycle);

    await this.db.transaction(async (tx) => {
      await tx
        .update(sysOrder)
        .set({
          status: 1,
          paidAt: new Date(),
          rawPayload: parsed.raw,
          updatedAt: new Date(),
        })
        .where(eq(sysOrder.id, order.id));

      // 同一用户只能有一条生效中的订阅，旧的置为已过期
      await tx
        .update(sysSubscription)
        .set({ status: 3, updatedAt: new Date() })
        .where(
          and(
            eq(sysSubscription.userId, order.userId),
            inArray(sysSubscription.status, [0, 1]),
          ),
        );

      await tx.insert(sysSubscription).values({
        userId: order.userId,
        planId: order.planId,
        orderId: order.id,
        status: 1,
        billingCycle: order.billingCycle,
        currentPeriodStart: start,
        currentPeriodEnd: end,
      });
    });

    // 发套餐额度。幂等键绑订单，回调重放不会重复发放。
    if (plan && Number(plan.creditsPerCycle) > 0) {
      await this.creditService.grant(
        order.userId,
        Number(plan.creditsPerCycle),
        {
          type: 'grant',
          refType: 'order',
          refId: order.id,
          idempotencyKey: `order:${order.id}:grant`,
          remark: `${plan.name} 订阅赠送`,
        },
      );
    }

    // 佣金：先记「待确认」，过了退款窗口再确认，避免付了又退还能拿佣金
    await this.affiliateService.recordCommission({
      id: order.id,
      orderNo: order.orderNo,
      userId: order.userId,
      amount: order.amount,
    });

    this.logger.log(`订单 ${order.orderNo} 支付成功，订阅已生效`);

    return { handled: true, status: 'paid' };
  }

  async mySubscription(userId: string) {
    const subscription = await this.db.query.sysSubscription.findFirst({
      where: and(
        eq(sysSubscription.userId, userId),
        inArray(sysSubscription.status, [0, 1]),
      ),
      orderBy: [desc(sysSubscription.currentPeriodStart)],
    });

    if (!subscription) {
      return {
        plan: null,
        subscription: null,
        credits: await this.creditService.balance(userId),
      };
    }

    const plan = await this.db.query.sysPlan.findFirst({
      where: eq(sysPlan.id, subscription.planId),
    });

    return {
      plan,
      subscription,
      credits: await this.creditService.balance(userId),
    };
  }

  async myOrders(userId: string) {
    return this.db.query.sysOrder.findMany({
      where: eq(sysOrder.userId, userId),
      orderBy: [desc(sysOrder.createdAt)],
      limit: 20,
    });
  }

  /** 我的推广信息（含推广链接） */
  async myAffiliate(userId: string) {
    const stats = await this.affiliateService.myStats(userId);
    return stats;
  }

  /**
   * 模拟收银台：本地把一笔待支付订单推到「已支付」。
   *
   * 走的是和真实回调**完全相同**的路径（签名 → handleWebhook → 发权益），
   * 唯一区别是签名由服务端代签。所以它能验证整条链路，不会出现
   * 「测试环境好好的，接真实通道就炸」那种假阳性。
   *
   * 三重闸门：非生产 + mock 通道 + 订单必须属于当前用户。
   */
  async mockPay(userId: string, orderNo: string) {
    if (process.env.NODE_ENV === 'production') {
      throw new NotFoundException('接口不存在');
    }
    if (this.payment.name !== 'mock' || !this.payment.signCallback) {
      throw new NotFoundException('当前支付通道不支持模拟支付');
    }

    const order = await this.db.query.sysOrder.findFirst({
      where: eq(sysOrder.orderNo, orderNo),
    });
    if (!order || order.userId !== userId) {
      throw new NotFoundException('订单不存在');
    }
    if (order.status === 1) {
      return { handled: true, duplicated: true };
    }
    if (order.status !== 0) {
      throw new BadRequestException('订单已取消或已退款，无法支付');
    }
    if (order.expiresAt && order.expiresAt.getTime() < Date.now()) {
      throw new BadRequestException('订单已过期，请重新下单');
    }
    if (!order.providerOrderId) {
      throw new BadRequestException('订单缺少支付单号');
    }

    const signature = this.payment.signCallback(
      orderNo,
      'paid',
      order.providerOrderId,
    );

    return this.handleWebhook(
      this.payment.name,
      { 'x-mock-signature': signature },
      {
        orderNo,
        status: 'paid',
        providerOrderId: order.providerOrderId,
      },
    );
  }

  async resolveAffiliateByCode(code: string) {
    return this.db.query.sysAffiliate.findFirst({
      where: eq(sysAffiliate.code, code.toUpperCase()),
      columns: { id: true, userId: true },
    });
  }

  private computePeriod(cycle: string) {
    const start = new Date();
    const end = new Date(start);
    if (cycle === 'year') {
      end.setFullYear(end.getFullYear() + 1);
    } else {
      end.setMonth(end.getMonth() + 1);
    }
    return { start, end };
  }

  private generateOrderNo(): string {
    const ts = new Date()
      .toISOString()
      .replace(/[-:TZ.]/g, '')
      .slice(0, 14);
    return `NI${ts}${randomBytes(4).toString('hex').toUpperCase()}`;
  }
}
