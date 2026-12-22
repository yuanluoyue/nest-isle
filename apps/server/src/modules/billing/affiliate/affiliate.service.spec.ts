import { BadRequestException, NotFoundException } from '@nestjs/common';
import { AffiliateService } from './affiliate.service';

function createService() {
  const db = {
    query: {
      sysAffiliate: { findFirst: jest.fn(), findMany: jest.fn() },
      sysAffiliateReferral: { findFirst: jest.fn(), findMany: jest.fn() },
      sysAffiliateCommission: { findFirst: jest.fn(), findMany: jest.fn() },
    },
    select: jest.fn(),
    insert: jest.fn(),
    update: jest.fn(),
    execute: jest.fn().mockResolvedValue(undefined),
  };
  const service = new AffiliateService({ db } as any);
  return { service, db };
}

const baseAffiliate = {
  id: 'a1',
  userId: 'u1',
  code: 'ABCDEFG',
  status: 0,
  commissionRate: 1000,
  totalEarned: '0',
  totalSettled: '0',
};

describe('AffiliateService', () => {
  describe('getOrCreate', () => {
    it('已有分销账号直接返回', async () => {
      const { service, db } = createService();
      db.query.sysAffiliate.findFirst.mockResolvedValue(baseAffiliate);

      await expect(service.getOrCreate('u1')).resolves.toBe(baseAffiliate);
      expect(db.insert).not.toHaveBeenCalled();
    });

    it('没有账号时生成推广码并创建', async () => {
      const { service, db } = createService();
      db.query.sysAffiliate.findFirst.mockResolvedValue(null);
      const created = { ...baseAffiliate, code: 'NEWCODE' };
      db.insert.mockReturnValue({
        values: jest.fn().mockReturnValue({
          onConflictDoNothing: jest.fn().mockReturnValue({
            returning: jest.fn().mockResolvedValue([created]),
          }),
        }),
      });

      await expect(service.getOrCreate('u1')).resolves.toBe(created);
      const values = db.insert.mock.results[0].value.values.mock.calls[0][0];
      expect(values.userId).toBe('u1');
      expect(values.code).toMatch(/^[A-HJ-NP-Z2-9]{7}$/);
    });

    it('并发冲突时回查已存在的账号', async () => {
      const { service, db } = createService();
      db.query.sysAffiliate.findFirst
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce(baseAffiliate);
      db.insert.mockReturnValue({
        values: jest.fn().mockReturnValue({
          onConflictDoNothing: jest.fn().mockReturnValue({
            returning: jest.fn().mockResolvedValue([]),
          }),
        }),
      });

      await expect(service.getOrCreate('u1')).resolves.toBe(baseAffiliate);
    });
  });

  describe('bindOnRegister', () => {
    it('没有推广码返回 false', async () => {
      const { service } = createService();
      await expect(service.bindOnRegister('u1')).resolves.toBe(false);
    });

    it('推广码无效或已停用返回 false', async () => {
      const { service, db } = createService();
      db.query.sysAffiliate.findFirst.mockResolvedValue(null);

      await expect(service.bindOnRegister('u1', 'BAD')).resolves.toBe(false);
    });

    it('不能绑定自己的推广码', async () => {
      const { service, db } = createService();
      db.query.sysAffiliate.findFirst
        .mockResolvedValueOnce({ id: 'a1' })
        .mockResolvedValueOnce({ userId: 'u1' });

      await expect(service.bindOnRegister('u1', 'abc')).resolves.toBe(false);
      expect(db.insert).not.toHaveBeenCalled();
    });

    it('绑定成功写入推荐关系并返回 true', async () => {
      const { service, db } = createService();
      db.query.sysAffiliate.findFirst
        .mockResolvedValueOnce({ id: 'a1' })
        .mockResolvedValueOnce({ userId: 'other' });
      db.insert.mockReturnValue({
        values: jest.fn().mockReturnValue({
          onConflictDoNothing: jest.fn().mockResolvedValue(undefined),
        }),
      });

      await expect(service.bindOnRegister('u1', ' abc ')).resolves.toBe(true);
      const values = db.insert.mock.results[0].value.values.mock.calls[0][0];
      expect(values).toEqual({
        affiliateId: 'a1',
        userId: 'u1',
        code: 'ABC',
      });
    });
  });

  describe('recordCommission', () => {
    const order = { id: 'o1', orderNo: 'N1', userId: 'u1', amount: 9900 };

    it('没有推荐关系返回 null', async () => {
      const { service, db } = createService();
      db.query.sysAffiliateReferral.findFirst.mockResolvedValue(null);

      await expect(service.recordCommission(order)).resolves.toBeNull();
    });

    it('分销账号不存在或已停用返回 null', async () => {
      const { service, db } = createService();
      db.query.sysAffiliateReferral.findFirst.mockResolvedValue({
        affiliateId: 'a1',
      });
      db.query.sysAffiliate.findFirst.mockResolvedValue({
        ...baseAffiliate,
        status: 1,
      });

      await expect(service.recordCommission(order)).resolves.toBeNull();
    });

    it('佣金不足 1 分时返回 null', async () => {
      const { service, db } = createService();
      db.query.sysAffiliateReferral.findFirst.mockResolvedValue({
        affiliateId: 'a1',
      });
      db.query.sysAffiliate.findFirst.mockResolvedValue({
        ...baseAffiliate,
        commissionRate: 1,
      });

      await expect(
        service.recordCommission({ ...order, amount: 50 }),
      ).resolves.toBeNull();
      expect(db.insert).not.toHaveBeenCalled();
    });

    it('写入待确认佣金并累计收益', async () => {
      const { service, db } = createService();
      db.query.sysAffiliateReferral.findFirst.mockResolvedValue({
        affiliateId: 'a1',
      });
      db.query.sysAffiliate.findFirst.mockResolvedValue(baseAffiliate);
      const record = { id: 'c1', amount: 990, status: 0 };
      db.insert.mockReturnValue({
        values: jest.fn().mockReturnValue({
          onConflictDoNothing: jest.fn().mockReturnValue({
            returning: jest.fn().mockResolvedValue([record]),
          }),
        }),
      });

      await expect(service.recordCommission(order)).resolves.toBe(record);
      const values = db.insert.mock.results[0].value.values.mock.calls[0][0];
      expect(values).toMatchObject({
        affiliateId: 'a1',
        orderId: 'o1',
        orderAmount: 9900,
        commissionRate: 1000,
        amount: 990,
        status: 0,
      });
      expect(db.execute).toHaveBeenCalled();
    });

    it('订单重复（唯一索引冲突）时不累计收益', async () => {
      const { service, db } = createService();
      db.query.sysAffiliateReferral.findFirst.mockResolvedValue({
        affiliateId: 'a1',
      });
      db.query.sysAffiliate.findFirst.mockResolvedValue(baseAffiliate);
      db.insert.mockReturnValue({
        values: jest.fn().mockReturnValue({
          onConflictDoNothing: jest.fn().mockReturnValue({
            returning: jest.fn().mockResolvedValue([]),
          }),
        }),
      });

      await expect(service.recordCommission(order)).resolves.toBeNull();
      expect(db.execute).not.toHaveBeenCalled();
    });
  });

  describe('settle', () => {
    it('没有可结算佣金时抛 400', async () => {
      const { service, db } = createService();
      db.query.sysAffiliateCommission.findMany.mockResolvedValue([]);

      await expect(service.settle('a1')).rejects.toBeInstanceOf(
        BadRequestException,
      );
    });

    it('汇总待结算佣金并标记已结算', async () => {
      const { service, db } = createService();
      db.query.sysAffiliateCommission.findMany.mockResolvedValue([
        { id: 'c1', amount: '300' },
        { id: 'c2', amount: 200 },
      ]);
      const set = jest.fn().mockReturnValue({
        where: jest.fn().mockResolvedValue(undefined),
      });
      db.update.mockReturnValue({ set });

      await expect(service.settle('a1')).resolves.toEqual({
        settled: 2,
        amount: 500,
      });
      expect(set).toHaveBeenCalledWith(expect.objectContaining({ status: 2 }));
      expect(db.execute).toHaveBeenCalled();
    });
  });

  it('confirmCommission 把待确认佣金改为已确认', async () => {
    const { service, db } = createService();
    const set = jest.fn().mockReturnValue({
      where: jest.fn().mockResolvedValue(undefined),
    });
    db.update.mockReturnValue({ set });

    await service.confirmCommission('o1');

    expect(set).toHaveBeenCalledWith(expect.objectContaining({ status: 1 }));
  });

  describe('myStats', () => {
    it('分销账号创建失败时抛 404', async () => {
      const { service, db } = createService();
      db.query.sysAffiliate.findFirst.mockResolvedValue(null);
      db.insert.mockReturnValue({
        values: jest.fn().mockReturnValue({
          onConflictDoNothing: jest.fn().mockReturnValue({
            returning: jest.fn().mockResolvedValue([]),
          }),
        }),
      });

      await expect(service.myStats('u1')).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });

    it('返回推广统计与最近佣金记录', async () => {
      const { service, db } = createService();
      db.query.sysAffiliate.findFirst.mockResolvedValue({
        ...baseAffiliate,
        totalEarned: '1200',
        totalSettled: '300',
      });
      const chain: any = {
        from: () => chain,
        where: () => chain,
        then: (resolve: (v: unknown) => void) => resolve([{ total: '4' }]),
      };
      db.select.mockReturnValue(chain);
      db.query.sysAffiliateCommission.findMany.mockResolvedValue([
        { id: 'c1' },
      ]);

      await expect(service.myStats('u1')).resolves.toEqual({
        code: 'ABCDEFG',
        commissionRate: 1000,
        totalEarned: 1200,
        totalSettled: 300,
        referralCount: 4,
        commissionCount: 4,
        recent: [{ id: 'c1' }],
      });
    });
  });
});
