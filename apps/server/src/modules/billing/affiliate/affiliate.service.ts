import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { eq, and, desc, count, sql } from 'drizzle-orm';
import { randomBytes } from 'node:crypto';
import { DatabaseService } from '../../../database/database.service';
import {
  sysAffiliate,
  sysAffiliateReferral,
  sysAffiliateCommission,
} from '../../../database/schema';

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

@Injectable()
export class AffiliateService {
  constructor(private readonly databaseService: DatabaseService) {}

  private get db() {
    return this.databaseService.db;
  }

  /** 取或创建自己的分销账号 */
  async getOrCreate(userId: string) {
    const existing = await this.db.query.sysAffiliate.findFirst({
      where: eq(sysAffiliate.userId, userId),
    });
    if (existing) return existing;

    const [created] = await this.db
      .insert(sysAffiliate)
      .values({ userId, code: this.generateCode() })
      .onConflictDoNothing({ target: sysAffiliate.userId })
      .returning();

    if (created) return created;

    return this.db.query.sysAffiliate.findFirst({
      where: eq(sysAffiliate.userId, userId),
    });
  }

  /**
   * 注册时绑定推荐关系。
   * 失败不影响注册：推广码写错不该让用户注册不了，最多是佣金归不到人。
   */
  async bindOnRegister(userId: string, code?: string): Promise<boolean> {
    if (!code) return false;

    const affiliate = await this.db.query.sysAffiliate.findFirst({
      where: and(
        eq(sysAffiliate.code, code.trim().toUpperCase()),
        eq(sysAffiliate.status, 0),
      ),
      columns: { id: true },
    });
    if (!affiliate) return false;

    // 不能自己推荐自己
    const owner = await this.db.query.sysAffiliate.findFirst({
      where: eq(sysAffiliate.id, affiliate.id),
      columns: { userId: true },
    });
    if (owner?.userId === userId) return false;

    await this.db
      .insert(sysAffiliateReferral)
      .values({
        affiliateId: affiliate.id,
        userId,
        code: code.trim().toUpperCase(),
      })
      .onConflictDoNothing({ target: sysAffiliateReferral.userId });

    return true;
  }

  /**
   * 订单支付成功后记佣金。
   * 订单号上有唯一索引兜底，回调重放不会记两次佣金。
   */
  async recordCommission(order: {
    id: string;
    orderNo: string;
    userId: string;
    amount: number;
  }) {
    const referral = await this.db.query.sysAffiliateReferral.findFirst({
      where: eq(sysAffiliateReferral.userId, order.userId),
      columns: { affiliateId: true },
    });
    if (!referral?.affiliateId) return null;

    const affiliate = await this.db.query.sysAffiliate.findFirst({
      where: eq(sysAffiliate.id, referral.affiliateId),
    });
    if (!affiliate || affiliate.status !== 0) return null;

    const commission = Math.floor(
      (order.amount * affiliate.commissionRate) / 10_000,
    );
    if (commission <= 0) return null;

    const [record] = await this.db
      .insert(sysAffiliateCommission)
      .values({
        affiliateId: affiliate.id,
        orderId: order.id,
        userId: order.userId,
        orderAmount: order.amount,
        commissionRate: affiliate.commissionRate,
        amount: commission,
        status: 0,
      })
      .onConflictDoNothing({
        target: sysAffiliateCommission.orderId,
      })
      .returning();

    if (!record) return null;

    // 累计收益用 SQL 自增，避免「读-改-写」丢更新
    await this.db.execute(sql`
      UPDATE sys_affiliate
      SET total_earned = total_earned + ${commission}, updated_at = now()
      WHERE id = ${affiliate.id}
    `);

    return record;
  }

  /** 我的推广面板 */
  async myStats(userId: string) {
    const affiliate = await this.getOrCreate(userId);
    if (!affiliate) throw new NotFoundException('分销账号不存在');

    const [referralCount, commissionTotal, recent] = await Promise.all([
      this.db
        .select({ total: count() })
        .from(sysAffiliateReferral)
        .where(eq(sysAffiliateReferral.affiliateId, affiliate.id)),
      this.db
        .select({ total: count() })
        .from(sysAffiliateCommission)
        .where(eq(sysAffiliateCommission.affiliateId, affiliate.id)),
      this.db.query.sysAffiliateCommission.findMany({
        where: eq(sysAffiliateCommission.affiliateId, affiliate.id),
        orderBy: [desc(sysAffiliateCommission.createdAt)],
        limit: 10,
      }),
    ]);

    return {
      code: affiliate.code,
      commissionRate: affiliate.commissionRate,
      totalEarned: Number(affiliate.totalEarned),
      totalSettled: Number(affiliate.totalSettled),
      referralCount: Number(referralCount[0]?.total ?? 0),
      commissionCount: Number(commissionTotal[0]?.total ?? 0),
      recent,
    };
  }

  /** 结算：把「已确认」的佣金标记为已结算 */
  async settle(affiliateId: string) {
    const pending = await this.db.query.sysAffiliateCommission.findMany({
      where: and(
        eq(sysAffiliateCommission.affiliateId, affiliateId),
        eq(sysAffiliateCommission.status, 1),
      ),
      columns: { id: true, amount: true },
    });

    if (pending.length === 0) {
      throw new BadRequestException('没有可结算的佣金');
    }

    const total = pending.reduce((sum, item) => sum + Number(item.amount), 0);

    await this.db
      .update(sysAffiliateCommission)
      .set({ status: 2, settledAt: new Date() })
      .where(
        and(
          eq(sysAffiliateCommission.affiliateId, affiliateId),
          eq(sysAffiliateCommission.status, 1),
        ),
      );

    await this.db.execute(sql`
      UPDATE sys_affiliate
      SET total_settled = total_settled + ${total}, updated_at = now()
      WHERE id = ${affiliateId}
    `);

    return { settled: pending.length, amount: total };
  }

  /** 订单维度：确认佣金（过了退款窗口才调用） */
  async confirmCommission(orderId: string) {
    await this.db
      .update(sysAffiliateCommission)
      .set({ status: 1, updatedAt: new Date() })
      .where(
        and(
          eq(sysAffiliateCommission.orderId, orderId),
          eq(sysAffiliateCommission.status, 0),
        ),
      );
  }

  private generateCode(): string {
    const bytes = randomBytes(7);
    let code = '';
    for (const byte of bytes) {
      code += CODE_ALPHABET[byte % CODE_ALPHABET.length];
    }
    return code;
  }
}
