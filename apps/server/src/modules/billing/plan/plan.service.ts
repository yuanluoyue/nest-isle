import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  and,
  asc,
  count,
  eq,
  ilike,
  isNotNull,
  isNull,
  or,
  SQL,
  sql,
} from 'drizzle-orm';
import { DatabaseService } from '../../../database/database.service';
import { sysOrder, sysPlan, sysSubscription } from '../../../database/schema';
import { CreatePlanDto } from './dto/create-plan.dto';
import { UpdatePlanDto } from './dto/update-plan.dto';
import { QueryPlanDto } from './dto/query-plan.dto';
import { ChangeLogService } from '../../../core/audit/change-log.service';

@Injectable()
export class PlanService {
  constructor(
    private readonly databaseService: DatabaseService,
    private readonly changeLog: ChangeLogService,
  ) {}

  private get db() {
    return this.databaseService.db;
  }

  /**
   * 后台列表。比公开的 `GET /billing/plans` 多三样：
   * 能看到已下架套餐、能分页搜索、能带出「当前有多少生效订阅」。
   * 最后一项决定了运营改价前敢不敢直接改。
   */
  async findAll(query: QueryPlanDto) {
    const { page = 1, pageSize = 10, keyword, status } = query;
    const offset = (page - 1) * pageSize;

    const conditions: SQL[] = [isNull(sysPlan.deletedAt)];
    if (status !== undefined) conditions.push(eq(sysPlan.status, status));
    if (keyword) {
      const like = `%${keyword}%`;
      const matched = or(ilike(sysPlan.name, like), ilike(sysPlan.code, like));
      if (matched) conditions.push(matched);
    }
    const where = and(...conditions);

    const [rows, countResult, activeRows] = await Promise.all([
      this.db.query.sysPlan.findMany({
        where,
        limit: pageSize,
        offset,
        orderBy: [asc(sysPlan.sort), asc(sysPlan.createdAt)],
      }),
      this.db.select({ total: count() }).from(sysPlan).where(where),
      // 一次 group by 拿全量生效订阅数，避免逐行查（N+1）
      this.db
        .select({
          planId: sysSubscription.planId,
          total: count(),
        })
        .from(sysSubscription)
        .where(sql`${sysSubscription.status} in (0, 1)`)
        .groupBy(sysSubscription.planId),
    ]);

    const activeMap = new Map(
      activeRows.map((r) => [r.planId, Number(r.total)]),
    );

    return {
      list: rows.map((row) => ({
        ...row,
        activeSubscriptions: activeMap.get(row.id) ?? 0,
      })),
      total: Number(countResult[0]?.total ?? 0),
      page,
      pageSize,
    };
  }

  async findOne(id: string) {
    const plan = await this.db.query.sysPlan.findFirst({
      where: and(eq(sysPlan.id, id), isNull(sysPlan.deletedAt)),
    });
    if (!plan) throw new NotFoundException('套餐不存在');

    const [activeResult, orderResult] = await Promise.all([
      this.db
        .select({ total: count() })
        .from(sysSubscription)
        .where(
          and(
            eq(sysSubscription.planId, id),
            sql`${sysSubscription.status} in (0, 1)`,
          ),
        ),
      this.db
        .select({ total: count() })
        .from(sysOrder)
        .where(eq(sysOrder.planId, id)),
    ]);

    return {
      ...plan,
      activeSubscriptions: Number(activeResult[0]?.total ?? 0),
      orderCount: Number(orderResult[0]?.total ?? 0),
    };
  }

  async create(dto: CreatePlanDto) {
    await this.assertCodeAvailable(dto.code);

    if (
      dto.priceMonthly !== undefined &&
      dto.priceYearly !== undefined &&
      dto.priceMonthly > 0 &&
      dto.priceYearly > 0 &&
      dto.priceYearly < dto.priceMonthly
    ) {
      throw new BadRequestException('年付价格不应低于月付价格');
    }

    const [created] = await this.db
      .insert(sysPlan)
      .values({
        code: dto.code,
        name: dto.name,
        description: dto.description,
        priceMonthly: dto.priceMonthly ?? 0,
        priceYearly: dto.priceYearly ?? 0,
        creditsPerCycle: dto.creditsPerCycle ?? 0,
        maxMembers: dto.maxMembers ?? 1,
        features: dto.features ?? [],
        sort: dto.sort ?? 0,
        status: dto.status ?? 0,
      })
      .returning();

    return created;
  }

  /**
   * 改价只影响之后创建的订单，已在生效期内的订阅按原价走完本周期。
   * 这是刻意的：中途涨价不能追溯已付费用户。
   */
  async update(id: string, dto: UpdatePlanDto) {
    const current = await this.findOne(id);

    if (
      dto.priceMonthly !== undefined &&
      dto.priceYearly !== undefined &&
      dto.priceMonthly > 0 &&
      dto.priceYearly > 0 &&
      dto.priceYearly < dto.priceMonthly
    ) {
      throw new BadRequestException('年付价格不应低于月付价格');
    }

    const updateData: Record<string, unknown> = { updatedAt: new Date() };
    for (const key of [
      'name',
      'description',
      'priceMonthly',
      'priceYearly',
      'creditsPerCycle',
      'maxMembers',
      'features',
      'sort',
      'status',
    ] as const) {
      if (dto[key] !== undefined) updateData[key] = dto[key];
    }

    const [updated] = await this.db
      .update(sysPlan)
      .set(updateData)
      .where(eq(sysPlan.id, id))
      .returning();

    // 改价、改额度都属于「事后要能说清是谁改的」的变更
    await this.changeLog.record({
      tableName: 'sys_plan',
      recordId: id,
      recordLabel: updated.name,
      action: 'update',
      before: current,
      after: updated,
      fields: [
        { key: 'name', label: '名称' },
        { key: 'description', label: '描述' },
        { key: 'priceMonthly', label: '月付价(分)' },
        { key: 'priceYearly', label: '年付价(分)' },
        { key: 'creditsPerCycle', label: '周期额度' },
        { key: 'maxMembers', label: '最大成员数' },
        { key: 'features', label: '功能点' },
        { key: 'sort', label: '排序' },
        { key: 'status', label: '状态' },
      ],
    });

    return { ...updated, activeSubscriptions: current.activeSubscriptions };
  }

  /**
   * 清理 seed 写入的演示套餐。
   * 有生效订阅/历史订单的套餐跳过并返回原因，不影响其余演示套餐清理。
   */
  async clearSeedData() {
    const seedPlans = await this.db.query.sysPlan.findMany({
      where: and(isNotNull(sysPlan.seedKey), isNull(sysPlan.deletedAt)),
    });
    const skipped: Array<{ code: string; name: string; reason: string }> = [];
    let deleted = 0;
    for (const plan of seedPlans) {
      try {
        await this.remove(plan.id);
        deleted += 1;
      } catch (error) {
        skipped.push({
          code: plan.code,
          name: plan.name,
          reason: error instanceof Error ? error.message : '删除失败',
        });
      }
    }
    return { deleted, skipped };
  }

  /**
   * 软删除。
   * 只要还有订单引用就不让删——订单详情、对账报表、佣金结算都要回查套餐名，
   * 删掉会留下一堆指向空气的历史账单。这种情况只允许下架（status=1）。
   */
  async remove(id: string) {
    const plan = await this.findOne(id);

    if (plan.activeSubscriptions > 0) {
      throw new BadRequestException(
        `该套餐还有 ${plan.activeSubscriptions} 个生效中的订阅，请先下架，等订阅到期后再删除`,
      );
    }
    if (plan.orderCount > 0) {
      throw new BadRequestException(
        `该套餐有 ${plan.orderCount} 笔历史订单，删除后账单将无法回查，请改为下架`,
      );
    }

    await this.db
      .update(sysPlan)
      .set({ deletedAt: new Date(), status: 1, updatedAt: new Date() })
      .where(eq(sysPlan.id, id));

    return { deleted: true };
  }

  /**
   * code 检查范围包含已软删的套餐。
   * 唯一索引本身只约束未删除的行，但历史订单是按 planId 回查 code 的，
   * 复用同一个 code 会让「同一个标识对应两段不相干的历史」。
   */
  private async assertCodeAvailable(code: string) {
    const existing = await this.db.query.sysPlan.findFirst({
      where: eq(sysPlan.code, code),
      columns: { id: true, deletedAt: true },
    });
    if (existing) {
      throw new ConflictException(
        existing.deletedAt
          ? `标识 ${code} 曾被已删除的套餐使用，请换一个`
          : `标识 ${code} 已存在`,
      );
    }
  }
}
