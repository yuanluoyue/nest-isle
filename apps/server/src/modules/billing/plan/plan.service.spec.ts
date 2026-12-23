import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { PlanService } from './plan.service';

function createService() {
  const db = {
    query: {
      sysPlan: { findFirst: jest.fn(), findMany: jest.fn() },
    },
    select: jest.fn(),
    insert: jest.fn(),
    update: jest.fn(),
  };
  const changeLog = { record: jest.fn().mockResolvedValue(undefined) };
  const service = new PlanService({ db } as any, changeLog as any);
  return { service, db, changeLog };
}

function selectChain(rows: unknown[]) {
  const chain: any = {
    from: () => chain,
    where: () => chain,
    groupBy: () => chain,
    then: (resolve: (v: unknown) => void) => resolve(rows),
  };
  return chain;
}

const basePlan = {
  id: 'p1',
  code: 'pro',
  name: '专业版',
  description: null,
  priceMonthly: 9900,
  priceYearly: 99000,
  creditsPerCycle: 500,
  maxMembers: 5,
  features: [],
  sort: 0,
  status: 0,
  deletedAt: null,
};

describe('PlanService', () => {
  describe('findAll', () => {
    it('返回分页列表并合并生效订阅数', async () => {
      const { service, db } = createService();
      db.query.sysPlan.findMany.mockResolvedValue([basePlan]);
      db.select
        .mockReturnValueOnce(selectChain([{ total: '1' }]))
        .mockReturnValueOnce(selectChain([{ planId: 'p1', total: '3' }]));

      const result = await service.findAll({ page: 2, pageSize: 1 });

      expect(result).toEqual({
        list: [{ ...basePlan, activeSubscriptions: 3 }],
        total: 1,
        page: 2,
        pageSize: 1,
      });
      expect(db.query.sysPlan.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ limit: 1, offset: 1 }),
      );
    });

    it('没有订阅记录时生效订阅数按 0 处理', async () => {
      const { service, db } = createService();
      db.query.sysPlan.findMany.mockResolvedValue([basePlan]);
      db.select
        .mockReturnValueOnce(selectChain([{ total: '1' }]))
        .mockReturnValueOnce(selectChain([]));

      const result = await service.findAll({
        page: 1,
        pageSize: 10,
        keyword: 'pro',
        status: 0,
      });

      expect(result.list[0].activeSubscriptions).toBe(0);
    });
  });

  describe('findOne', () => {
    it('不存在时抛 404', async () => {
      const { service, db } = createService();
      db.query.sysPlan.findFirst.mockResolvedValue(null);

      await expect(service.findOne('missing')).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });

    it('返回生效订阅数与历史订单数', async () => {
      const { service, db } = createService();
      db.query.sysPlan.findFirst.mockResolvedValue(basePlan);
      db.select
        .mockReturnValueOnce(selectChain([{ total: '2' }]))
        .mockReturnValueOnce(selectChain([{ total: '8' }]));

      await expect(service.findOne('p1')).resolves.toMatchObject({
        id: 'p1',
        activeSubscriptions: 2,
        orderCount: 8,
      });
    });
  });

  describe('create', () => {
    it('标识已被使用时报 409', async () => {
      const { service, db } = createService();
      db.query.sysPlan.findFirst.mockResolvedValue({
        id: 'p1',
        deletedAt: null,
      });

      await expect(
        service.create({ code: 'pro', name: '专业版' } as any),
      ).rejects.toThrow('标识 pro 已存在');
    });

    it('标识被已删除套餐占用时也报 409 并说明原因', async () => {
      const { service, db } = createService();
      db.query.sysPlan.findFirst.mockResolvedValue({
        id: 'p1',
        deletedAt: new Date(),
      });

      await expect(
        service.create({ code: 'pro', name: '专业版' } as any),
      ).rejects.toBeInstanceOf(ConflictException);
    });

    it('年付价格低于月付价格时拒绝', async () => {
      const { service, db } = createService();
      db.query.sysPlan.findFirst.mockResolvedValue(null);

      await expect(
        service.create({
          code: 'pro',
          name: '专业版',
          priceMonthly: 100,
          priceYearly: 50,
        } as any),
      ).rejects.toThrow('年付价格不应低于月付价格');
    });

    it('缺省字段使用默认值并返回创建结果', async () => {
      const { service, db } = createService();
      db.query.sysPlan.findFirst.mockResolvedValue(null);
      db.insert.mockReturnValue({
        values: jest.fn().mockReturnValue({
          returning: jest.fn().mockResolvedValue([basePlan]),
        }),
      });

      await expect(
        service.create({ code: 'pro', name: '专业版' } as any),
      ).resolves.toBe(basePlan);

      const values = db.insert.mock.results[0].value.values.mock.calls[0][0];
      expect(values).toMatchObject({
        code: 'pro',
        name: '专业版',
        priceMonthly: 0,
        priceYearly: 0,
        creditsPerCycle: 0,
        maxMembers: 1,
        features: [],
        sort: 0,
        status: 0,
      });
    });
  });

  describe('update', () => {
    it('年付价格低于月付价格时拒绝', async () => {
      const { service, db } = createService();
      db.query.sysPlan.findFirst.mockResolvedValue(basePlan);
      db.select
        .mockReturnValueOnce(selectChain([{ total: '0' }]))
        .mockReturnValueOnce(selectChain([{ total: '0' }]));

      await expect(
        service.update('p1', { priceMonthly: 100, priceYearly: 50 } as any),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('只更新传入字段并记录变更日志', async () => {
      const { service, db, changeLog } = createService();
      db.query.sysPlan.findFirst.mockResolvedValue(basePlan);
      db.select
        .mockReturnValueOnce(selectChain([{ total: '2' }]))
        .mockReturnValueOnce(selectChain([{ total: '5' }]));
      const updated = { ...basePlan, name: '专业版 Plus' };
      db.update.mockReturnValue({
        set: jest.fn().mockReturnValue({
          where: jest.fn().mockReturnValue({
            returning: jest.fn().mockResolvedValue([updated]),
          }),
        }),
      });

      const result = await service.update('p1', { name: '专业版 Plus' });

      expect(result).toMatchObject({
        name: '专业版 Plus',
        activeSubscriptions: 2,
      });
      const setArg = db.update.mock.results[0].value.set.mock.calls[0][0];
      expect(setArg).toMatchObject({ name: '专业版 Plus' });
      expect(setArg.priceMonthly).toBeUndefined();
      expect(changeLog.record).toHaveBeenCalledWith(
        expect.objectContaining({
          tableName: 'sys_plan',
          recordId: 'p1',
          action: 'update',
        }),
      );
    });
  });

  describe('remove', () => {
    it('还有生效订阅时拒绝删除', async () => {
      const { service, db } = createService();
      db.query.sysPlan.findFirst.mockResolvedValue(basePlan);
      db.select
        .mockReturnValueOnce(selectChain([{ total: '1' }]))
        .mockReturnValueOnce(selectChain([{ total: '0' }]));

      await expect(service.remove('p1')).rejects.toThrow(
        /还有 1 个生效中的订阅/,
      );
    });

    it('有历史订单时拒绝删除并提示改为下架', async () => {
      const { service, db } = createService();
      db.query.sysPlan.findFirst.mockResolvedValue(basePlan);
      db.select
        .mockReturnValueOnce(selectChain([{ total: '0' }]))
        .mockReturnValueOnce(selectChain([{ total: '3' }]));

      await expect(service.remove('p1')).rejects.toThrow(/3 笔历史订单/);
    });

    it('无引用时软删除并下架', async () => {
      const { service, db } = createService();
      db.query.sysPlan.findFirst.mockResolvedValue(basePlan);
      db.select
        .mockReturnValueOnce(selectChain([{ total: '0' }]))
        .mockReturnValueOnce(selectChain([{ total: '0' }]));
      const set = jest.fn().mockReturnValue({
        where: jest.fn().mockResolvedValue(undefined),
      });
      db.update.mockReturnValue({ set });

      await expect(service.remove('p1')).resolves.toEqual({ deleted: true });
      expect(set).toHaveBeenCalledWith(expect.objectContaining({ status: 1 }));
    });
  });

  describe('clearSeedData', () => {
    it('逐个清理演示套餐，被订阅/订单拦截的收集原因返回', async () => {
      const { service, db } = createService();
      db.query.sysPlan.findMany.mockResolvedValue([
        { id: 'p1', code: 'free', name: '免费版' },
        { id: 'p2', code: 'pro', name: '专业版' },
      ]);
      const removeSpy = jest
        .spyOn(service, 'remove')
        .mockResolvedValueOnce({ deleted: true })
        .mockRejectedValueOnce(new Error('还有 1 个生效中的订阅'));

      await expect(service.clearSeedData()).resolves.toEqual({
        deleted: 1,
        skipped: [
          {
            code: 'pro',
            name: '专业版',
            reason: '还有 1 个生效中的订阅',
          },
        ],
      });
      expect(removeSpy).toHaveBeenCalledTimes(2);
    });

    it('没有演示套餐时返回 0', async () => {
      const { service, db } = createService();
      db.query.sysPlan.findMany.mockResolvedValue([]);

      await expect(service.clearSeedData()).resolves.toEqual({
        deleted: 0,
        skipped: [],
      });
    });
  });
});
