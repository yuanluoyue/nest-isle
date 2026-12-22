import { BadRequestException, NotFoundException } from '@nestjs/common';
import { CreditService } from './credit.service';

function createService() {
  const tx = {
    query: {
      sysCreditTransaction: { findFirst: jest.fn() },
      sysCreditAccount: { findFirst: jest.fn() },
    },
    execute: jest.fn(),
    insert: jest.fn().mockReturnValue({
      values: jest.fn().mockResolvedValue(undefined),
    }),
  };
  const db = {
    query: {
      sysCreditAccount: { findFirst: jest.fn() },
      sysCreditTransaction: { findFirst: jest.fn(), findMany: jest.fn() },
    },
    insert: jest.fn(),
    select: jest.fn(),
    transaction: jest.fn((cb: (tx: any) => unknown) => cb(tx)),
  };
  const service = new CreditService({ db } as any);
  return { service, db, tx };
}

function mockInsertChain(db: { insert: jest.Mock }) {
  const returning = jest.fn();
  db.insert.mockReturnValue({
    values: jest.fn().mockReturnValue({
      onConflictDoNothing: jest.fn().mockReturnValue({ returning }),
    }),
  });
  return returning;
}

describe('CreditService', () => {
  describe('getAccount / balance', () => {
    it('已有账户直接返回', async () => {
      const { service, db } = createService();
      const account = { userId: 'u1', balance: 100 };
      db.query.sysCreditAccount.findFirst.mockResolvedValue(account);

      await expect(service.getAccount('u1')).resolves.toBe(account);
      expect(db.insert).not.toHaveBeenCalled();
    });

    it('没有账户时懒开户', async () => {
      const { service, db } = createService();
      db.query.sysCreditAccount.findFirst.mockResolvedValue(null);
      const returning = mockInsertChain(db);
      const created = { userId: 'u1', balance: 0 };
      returning.mockResolvedValue([created]);

      await expect(service.getAccount('u1')).resolves.toBe(created);
    });

    it('并发开户冲突时回查已存在的账户', async () => {
      const { service, db } = createService();
      const existing = { userId: 'u1', balance: 5 };
      db.query.sysCreditAccount.findFirst
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce(existing);
      const returning = mockInsertChain(db);
      returning.mockResolvedValue([]);

      await expect(service.getAccount('u1')).resolves.toBe(existing);
    });

    it('balance 转成数字，账户缺失时按 0 处理', async () => {
      const { service, db } = createService();
      db.query.sysCreditAccount.findFirst.mockResolvedValue({
        balance: '250',
      });

      await expect(service.balance('u1')).resolves.toBe(250);

      db.query.sysCreditAccount.findFirst.mockResolvedValue({ balance: null });
      await expect(service.balance('u1')).resolves.toBe(0);
    });
  });

  describe('grant', () => {
    it('金额非正数时抛 400', async () => {
      const { service } = createService();

      await expect(
        service.grant('u1', 0, { type: 'grant' }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('命中幂等键时不再执行加款', async () => {
      const { service, db, tx } = createService();
      db.query.sysCreditAccount.findFirst.mockResolvedValue({
        userId: 'u1',
        balance: 10,
      });
      tx.query.sysCreditTransaction.findFirst.mockResolvedValue({
        id: 't1',
        balanceAfter: '60',
      });

      await expect(
        service.grant('u1', 50, { type: 'grant', idempotencyKey: 'k1' }),
      ).resolves.toEqual({ duplicated: true, balance: 60 });
      expect(tx.execute).not.toHaveBeenCalled();
      expect(tx.insert).not.toHaveBeenCalled();
    });

    it('正常入账并写入流水', async () => {
      const { service, db, tx } = createService();
      db.query.sysCreditAccount.findFirst.mockResolvedValue({
        userId: 'u1',
        balance: 10,
      });
      tx.execute.mockResolvedValue([{ balance: '60' }]);

      await expect(
        service.grant('u1', 50, {
          type: 'grant',
          refType: 'order',
          refId: 'o1',
          idempotencyKey: 'k1',
          remark: '套餐赠送',
        }),
      ).resolves.toEqual({ duplicated: false, balance: 60 });

      expect(tx.insert).toHaveBeenCalled();
      const values = tx.insert.mock.results[0].value.values.mock.calls[0][0];
      expect(values).toMatchObject({
        userId: 'u1',
        amount: 50,
        balanceAfter: 60,
        type: 'grant',
        refType: 'order',
        refId: 'o1',
        idempotencyKey: 'k1',
        remark: '套餐赠送',
      });
    });
  });

  describe('deduct', () => {
    it('金额非正数时抛 400', async () => {
      const { service } = createService();

      await expect(
        service.deduct('u1', -1, { type: 'consume' }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('命中幂等键时直接返回历史余额', async () => {
      const { service, tx } = createService();
      tx.query.sysCreditTransaction.findFirst.mockResolvedValue({
        id: 't1',
        balanceAfter: '20',
      });

      await expect(
        service.deduct('u1', 10, { type: 'consume', idempotencyKey: 'd1' }),
      ).resolves.toEqual({ duplicated: true, balance: 20 });
      expect(tx.execute).not.toHaveBeenCalled();
    });

    it('余额不足时抛 400 并带上当前可用额度', async () => {
      const { service, tx } = createService();
      tx.execute.mockResolvedValue([]);
      tx.query.sysCreditAccount.findFirst.mockResolvedValue({ balance: '3' });

      await expect(
        service.deduct('u1', 10, { type: 'consume' }),
      ).rejects.toThrow('额度不足，当前可用 3');
    });

    it('账户不存在时抛 404', async () => {
      const { service, tx } = createService();
      tx.execute.mockResolvedValue([]);
      tx.query.sysCreditAccount.findFirst.mockResolvedValue(null);

      await expect(
        service.deduct('u1', 10, { type: 'consume' }),
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it('正常扣减并记负数流水', async () => {
      const { service, tx } = createService();
      tx.execute.mockResolvedValue([{ balance: '40' }]);

      await expect(
        service.deduct('u1', 10, {
          type: 'consume',
          refType: 'ai',
          refId: 'req1',
        }),
      ).resolves.toEqual({ duplicated: false, balance: 40 });

      const values = tx.insert.mock.results[0].value.values.mock.calls[0][0];
      expect(values).toMatchObject({
        userId: 'u1',
        amount: -10,
        balanceAfter: 40,
        type: 'consume',
      });
    });

    it('没有幂等键时跳过重复检查', async () => {
      const { service, tx } = createService();
      tx.execute.mockResolvedValue([{ balance: '40' }]);

      await service.deduct('u1', 10, { type: 'consume' });

      expect(tx.query.sysCreditTransaction.findFirst).not.toHaveBeenCalled();
    });
  });

  describe('transactions', () => {
    it('按分页计算 offset 并返回总数', async () => {
      const { service, db } = createService();
      const list = [{ id: 't1' }];
      db.query.sysCreditTransaction.findMany.mockResolvedValue(list);
      db.select.mockReturnValue({
        from: () => ({
          where: () => Promise.resolve([{ total: '12' }]),
        }),
      });

      await expect(service.transactions('u1', 2, 5)).resolves.toEqual({
        list,
        total: 12,
        page: 2,
        pageSize: 5,
      });
      expect(db.query.sysCreditTransaction.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ limit: 5, offset: 5 }),
      );
    });
  });
});
