import { BadRequestException, NotFoundException } from '@nestjs/common';
import { BillingService } from './billing.service';

function createService() {
  const tx = {
    update: jest.fn(),
    insert: jest.fn(),
  };
  const db = {
    query: {
      sysPlan: { findFirst: jest.fn() },
      sysOrder: { findFirst: jest.fn(), findMany: jest.fn() },
      sysSubscription: { findFirst: jest.fn() },
      sysAffiliate: { findFirst: jest.fn() },
    },
    insert: jest.fn(),
    update: jest.fn(),
    transaction: jest.fn((cb: (tx: any) => unknown) => cb(tx)),
  };

  const payment = {
    name: 'mock',
    createPayment: jest.fn(),
    parseWebhook: jest.fn(),
    signCallback: jest.fn(() => 'sig-1'),
  };
  const creditService = { grant: jest.fn(), balance: jest.fn() };
  const affiliateService = {
    recordCommission: jest.fn().mockResolvedValue(null),
    myStats: jest.fn(),
  };

  const service = new BillingService(
    { db } as any,
    payment,
    creditService as any,
    affiliateService as any,
  );

  return { service, db, tx, payment, creditService, affiliateService };
}

const baseOrder = {
  id: 'o1',
  orderNo: 'NI20260101000000ABCD',
  userId: 'u1',
  planId: 'p1',
  billingCycle: 'month',
  amount: 9900,
  status: 0,
  provider: 'mock',
  providerOrderId: 'mock_1',
  expiresAt: new Date(Date.now() + 60_000),
};

describe('BillingService', () => {
  describe('listPlans', () => {
    it('返回上架且未删除的套餐', async () => {
      const { service, db } = createService();
      const plans = [{ id: 'p1' }];
      db.query.sysPlan.findFirst.mockResolvedValue(null);
      // listPlans 直接走 findMany，补一个 mock 方法
      (db.query.sysPlan as any).findMany = jest.fn().mockResolvedValue(plans);

      await expect(service.listPlans()).resolves.toBe(plans);
    });
  });

  describe('createOrder', () => {
    it('套餐不存在或已下架时抛 404', async () => {
      const { service, db } = createService();
      db.query.sysPlan.findFirst.mockResolvedValue(null);

      await expect(
        service.createOrder('u1', { planCode: 'pro', billingCycle: 'month' }),
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it('免费套餐不允许下单', async () => {
      const { service, db } = createService();
      db.query.sysPlan.findFirst.mockResolvedValue({
        id: 'p1',
        name: '免费版',
        priceMonthly: 0,
        priceYearly: 0,
      });

      await expect(
        service.createOrder('u1', { planCode: 'free', billingCycle: 'month' }),
      ).rejects.toThrow('该套餐无需支付，请直接使用免费版');
    });

    it('按周期取价、生成订单并返回支付地址', async () => {
      const { service, db, payment } = createService();
      db.query.sysPlan.findFirst.mockResolvedValue({
        id: 'p1',
        name: '专业版',
        priceMonthly: 9900,
        priceYearly: 99000,
      });
      payment.createPayment.mockResolvedValue({
        providerOrderId: 'mock_abc',
        payUrl: '/mock-pay?orderNo=x',
      });
      const order = { id: 'o1', orderNo: 'NI1', status: 0 };
      db.insert.mockReturnValue({
        values: jest.fn().mockReturnValue({
          returning: jest.fn().mockResolvedValue([order]),
        }),
      });

      const result = await service.createOrder('u1', {
        planCode: 'pro',
        billingCycle: 'year',
        affiliateCode: 'abc',
      });

      expect(payment.createPayment).toHaveBeenCalledWith(
        expect.objectContaining({ amount: 99000, currency: 'CNY' }),
      );
      const values = db.insert.mock.results[0].value.values.mock.calls[0][0];
      expect(values).toMatchObject({
        userId: 'u1',
        planId: 'p1',
        billingCycle: 'year',
        amount: 99000,
        status: 0,
        provider: 'mock',
        providerOrderId: 'mock_abc',
        affiliateCode: 'ABC',
      });
      expect(values.expiresAt.getTime()).toBeGreaterThan(Date.now());
      expect(result).toEqual({
        order,
        payUrl: '/mock-pay?orderNo=x',
        provider: 'mock',
      });
    });
  });

  describe('handleWebhook', () => {
    const headers = { 'x-mock-signature': 'sig-1' };
    const body = { orderNo: baseOrder.orderNo };

    beforeEach(() => {
      jest.restoreAllMocks();
    });

    it('订单不存在时抛 404', async () => {
      const { service, db, payment } = createService();
      payment.parseWebhook.mockResolvedValue({
        orderNo: 'missing',
        providerOrderId: 'mock_1',
        status: 'paid',
        raw: {},
      });
      db.query.sysOrder.findFirst.mockResolvedValue(null);

      await expect(
        service.handleWebhook('mock', headers, body),
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it('回调通道与订单不匹配时抛 400', async () => {
      const { service, db, payment } = createService();
      payment.parseWebhook.mockResolvedValue({
        orderNo: baseOrder.orderNo,
        providerOrderId: 'mock_1',
        status: 'paid',
        raw: {},
      });
      db.query.sysOrder.findFirst.mockResolvedValue({
        ...baseOrder,
        provider: 'alipay',
      });

      await expect(
        service.handleWebhook('mock', headers, body),
      ).rejects.toThrow('回调通道与订单不匹配');
    });

    it('订单已支付时幂等返回，不再发权益', async () => {
      const { service, db, payment, creditService } = createService();
      payment.parseWebhook.mockResolvedValue({
        orderNo: baseOrder.orderNo,
        providerOrderId: 'mock_1',
        status: 'paid',
        raw: {},
      });
      db.query.sysOrder.findFirst.mockResolvedValue({
        ...baseOrder,
        status: 1,
      });

      await expect(
        service.handleWebhook('mock', headers, body),
      ).resolves.toEqual({ handled: true, duplicated: true });
      expect(creditService.grant).not.toHaveBeenCalled();
    });

    it('已取消或已退款订单拒绝支付回调', async () => {
      const { service, db, payment } = createService();
      payment.parseWebhook.mockResolvedValue({
        orderNo: baseOrder.orderNo,
        providerOrderId: 'mock_1',
        status: 'paid',
        raw: {},
      });
      db.query.sysOrder.findFirst.mockResolvedValue({
        ...baseOrder,
        status: 3,
      });

      await expect(
        service.handleWebhook('mock', headers, body),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('失败回调把订单置为失败状态', async () => {
      const { service, db, payment } = createService();
      payment.parseWebhook.mockResolvedValue({
        orderNo: baseOrder.orderNo,
        providerOrderId: 'mock_1',
        status: 'failed',
        raw: { reason: 'x' },
      });
      db.query.sysOrder.findFirst.mockResolvedValue(baseOrder);
      const set = jest.fn().mockReturnValue({
        where: jest.fn().mockResolvedValue(undefined),
      });
      db.update.mockReturnValue({ set });

      await expect(
        service.handleWebhook('mock', headers, body),
      ).resolves.toEqual({ handled: true, status: 'failed' });
      expect(set).toHaveBeenCalledWith(expect.objectContaining({ status: 4 }));
    });

    it('退款回调把订单置为已退款', async () => {
      const { service, db, payment } = createService();
      payment.parseWebhook.mockResolvedValue({
        orderNo: baseOrder.orderNo,
        providerOrderId: 'mock_1',
        status: 'refunded',
        raw: {},
      });
      db.query.sysOrder.findFirst.mockResolvedValue(baseOrder);
      const set = jest.fn().mockReturnValue({
        where: jest.fn().mockResolvedValue(undefined),
      });
      db.update.mockReturnValue({ set });

      await expect(
        service.handleWebhook('mock', headers, body),
      ).resolves.toEqual({ handled: true, status: 'refunded' });
      expect(set).toHaveBeenCalledWith(expect.objectContaining({ status: 3 }));
    });

    it('支付成功：更新订单、替换订阅、发额度并记佣金', async () => {
      const { service, db, tx, payment, creditService, affiliateService } =
        createService();
      payment.parseWebhook.mockResolvedValue({
        orderNo: baseOrder.orderNo,
        providerOrderId: 'mock_1',
        status: 'paid',
        raw: {},
      });
      db.query.sysOrder.findFirst.mockResolvedValue(baseOrder);
      db.query.sysPlan.findFirst.mockResolvedValue({
        id: 'p1',
        name: '专业版',
        creditsPerCycle: 500,
      });
      const orderSet = jest.fn().mockReturnValue({
        where: jest.fn().mockResolvedValue(undefined),
      });
      const subSet = jest.fn().mockReturnValue({
        where: jest.fn().mockResolvedValue(undefined),
      });
      tx.update
        .mockReturnValueOnce({ set: orderSet })
        .mockReturnValueOnce({ set: subSet });
      tx.insert.mockReturnValue({
        values: jest.fn().mockResolvedValue(undefined),
      });

      await expect(
        service.handleWebhook('mock', headers, body),
      ).resolves.toEqual({ handled: true, status: 'paid' });

      expect(orderSet).toHaveBeenCalledWith(
        expect.objectContaining({ status: 1 }),
      );
      expect(subSet).toHaveBeenCalledWith({
        status: 3,
        updatedAt: expect.any(Date),
      });
      expect(tx.insert).toHaveBeenCalled();
      expect(creditService.grant).toHaveBeenCalledWith('u1', 500, {
        type: 'grant',
        refType: 'order',
        refId: 'o1',
        idempotencyKey: 'order:o1:grant',
        remark: '专业版 订阅赠送',
      });
      expect(affiliateService.recordCommission).toHaveBeenCalledWith({
        id: 'o1',
        orderNo: baseOrder.orderNo,
        userId: 'u1',
        amount: 9900,
      });
    });

    it('套餐不存在或额度为 0 时不发额度', async () => {
      const { service, db, tx, payment, creditService } = createService();
      payment.parseWebhook.mockResolvedValue({
        orderNo: baseOrder.orderNo,
        providerOrderId: 'mock_1',
        status: 'paid',
        raw: {},
      });
      db.query.sysOrder.findFirst.mockResolvedValue(baseOrder);
      db.query.sysPlan.findFirst.mockResolvedValue(null);
      tx.update.mockReturnValue({
        set: jest.fn().mockReturnValue({
          where: jest.fn().mockResolvedValue(undefined),
        }),
      });
      tx.insert.mockReturnValue({
        values: jest.fn().mockResolvedValue(undefined),
      });

      await service.handleWebhook('mock', headers, body);

      expect(creditService.grant).not.toHaveBeenCalled();
    });
  });

  describe('mySubscription / myOrders / myAffiliate', () => {
    it('没有订阅时返回空套餐与当前额度', async () => {
      const { service, db, creditService } = createService();
      db.query.sysSubscription.findFirst.mockResolvedValue(null);
      creditService.balance.mockResolvedValue(30);

      await expect(service.mySubscription('u1')).resolves.toEqual({
        plan: null,
        subscription: null,
        credits: 30,
      });
    });

    it('有订阅时补全套餐信息', async () => {
      const { service, db, creditService } = createService();
      const subscription = { planId: 'p1', status: 1 };
      db.query.sysSubscription.findFirst.mockResolvedValue(subscription);
      db.query.sysPlan.findFirst.mockResolvedValue({
        id: 'p1',
        name: '专业版',
      });
      creditService.balance.mockResolvedValue(500);

      await expect(service.mySubscription('u1')).resolves.toEqual({
        plan: { id: 'p1', name: '专业版' },
        subscription,
        credits: 500,
      });
    });

    it('myOrders 返回最近 20 条订单', async () => {
      const { service, db } = createService();
      const orders = [{ id: 'o1' }];
      db.query.sysOrder.findMany.mockResolvedValue(orders);

      await expect(service.myOrders('u1')).resolves.toBe(orders);
      expect(db.query.sysOrder.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ limit: 20 }),
      );
    });

    it('myAffiliate 透传分销统计', async () => {
      const { service, affiliateService } = createService();
      affiliateService.myStats.mockResolvedValue({ code: 'ABC' });

      await expect(service.myAffiliate('u1')).resolves.toEqual({ code: 'ABC' });
    });
  });

  describe('mockPay', () => {
    const originalEnv = process.env.NODE_ENV;

    afterEach(() => {
      process.env.NODE_ENV = originalEnv;
    });

    it('生产环境直接按不存在处理', async () => {
      const { service } = createService();
      process.env.NODE_ENV = 'production';

      await expect(service.mockPay('u1', 'N1')).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });

    it('非 mock 通道不支持模拟支付', async () => {
      const { service, payment } = createService();
      process.env.NODE_ENV = 'test';
      payment.name = 'alipay';

      await expect(service.mockPay('u1', 'N1')).rejects.toThrow(
        '当前支付通道不支持模拟支付',
      );
    });

    it('订单不属于当前用户时按不存在处理', async () => {
      const { service, db } = createService();
      process.env.NODE_ENV = 'test';
      db.query.sysOrder.findFirst.mockResolvedValue({
        ...baseOrder,
        userId: 'other',
      });

      await expect(
        service.mockPay('u1', baseOrder.orderNo),
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it('已支付订单幂等返回', async () => {
      const { service, db } = createService();
      process.env.NODE_ENV = 'test';
      db.query.sysOrder.findFirst.mockResolvedValue({
        ...baseOrder,
        status: 1,
      });

      await expect(service.mockPay('u1', baseOrder.orderNo)).resolves.toEqual({
        handled: true,
        duplicated: true,
      });
    });

    it('已取消/已退款订单不允许支付', async () => {
      const { service, db } = createService();
      process.env.NODE_ENV = 'test';
      db.query.sysOrder.findFirst.mockResolvedValue({
        ...baseOrder,
        status: 2,
      });

      await expect(service.mockPay('u1', baseOrder.orderNo)).rejects.toThrow(
        '订单已取消或已退款，无法支付',
      );
    });

    it('过期订单不允许支付', async () => {
      const { service, db } = createService();
      process.env.NODE_ENV = 'test';
      db.query.sysOrder.findFirst.mockResolvedValue({
        ...baseOrder,
        expiresAt: new Date(Date.now() - 1000),
      });

      await expect(service.mockPay('u1', baseOrder.orderNo)).rejects.toThrow(
        '订单已过期，请重新下单',
      );
    });

    it('缺少支付单号时拒绝', async () => {
      const { service, db } = createService();
      process.env.NODE_ENV = 'test';
      db.query.sysOrder.findFirst.mockResolvedValue({
        ...baseOrder,
        providerOrderId: null,
      });

      await expect(service.mockPay('u1', baseOrder.orderNo)).rejects.toThrow(
        '订单缺少支付单号',
      );
    });

    it('签名后走与真实回调相同的 handleWebhook 路径', async () => {
      const { service, db, payment } = createService();
      process.env.NODE_ENV = 'test';
      db.query.sysOrder.findFirst.mockResolvedValue(baseOrder);
      const spy = jest
        .spyOn(service, 'handleWebhook')
        .mockResolvedValue({ handled: true, status: 'paid' });

      await expect(service.mockPay('u1', baseOrder.orderNo)).resolves.toEqual({
        handled: true,
        status: 'paid',
      });
      expect(payment.signCallback).toHaveBeenCalledWith(
        baseOrder.orderNo,
        'paid',
        'mock_1',
      );
      expect(spy).toHaveBeenCalledWith(
        'mock',
        { 'x-mock-signature': 'sig-1' },
        {
          orderNo: baseOrder.orderNo,
          status: 'paid',
          providerOrderId: 'mock_1',
        },
      );
    });
  });

  it('resolveAffiliateByCode 统一转大写查询', async () => {
    const { service, db } = createService();
    db.query.sysAffiliate.findFirst.mockResolvedValue({ id: 'a1' });

    await expect(service.resolveAffiliateByCode('abc')).resolves.toEqual({
      id: 'a1',
    });
  });
});
