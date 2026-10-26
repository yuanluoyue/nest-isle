import {
  Injectable,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import { count, desc, eq, sql } from 'drizzle-orm';
import { DatabaseService } from '../../../database/database.service';
import {
  sysCreditAccount,
  sysCreditTransaction,
} from '../../../database/schema';

export type CreditTxType =
  | 'grant'
  | 'recharge'
  | 'consume'
  | 'refund'
  | 'expire';

export interface CreditMutationOptions {
  type: CreditTxType;
  refType?: string;
  refId?: string;
  /** 同一业务动作必须带同一个 key，重试时不会扣两次 */
  idempotencyKey?: string;
  remark?: string;
}

export interface CreditMutationResult {
  /** 命中幂等键、本次没有真正执行 */
  duplicated: boolean;
  balance: number;
}

@Injectable()
export class CreditService {
  constructor(private readonly databaseService: DatabaseService) {}

  private get db() {
    return this.databaseService.db;
  }

  async getAccount(userId: string) {
    const account = await this.db.query.sysCreditAccount.findFirst({
      where: eq(sysCreditAccount.userId, userId),
    });
    if (account) return account;

    // 懒开户：注册流程不该为了「可能永远用不到的余额表」多一次写
    const [created] = await this.db
      .insert(sysCreditAccount)
      .values({ userId })
      .onConflictDoNothing({ target: sysCreditAccount.userId })
      .returning();

    if (created) return created;
    return this.db.query.sysCreditAccount.findFirst({
      where: eq(sysCreditAccount.userId, userId),
    });
  }

  async balance(userId: string): Promise<number> {
    const account = await this.getAccount(userId);
    return Number(account?.balance ?? 0);
  }

  async grant(
    userId: string,
    amount: number,
    options: CreditMutationOptions,
  ): Promise<CreditMutationResult> {
    if (amount <= 0) {
      throw new BadRequestException('入账额度必须大于 0');
    }

    await this.getAccount(userId);

    return this.db.transaction(async (tx) => {
      if (options.idempotencyKey) {
        const existing = await tx.query.sysCreditTransaction.findFirst({
          where: eq(
            sysCreditTransaction.idempotencyKey,
            options.idempotencyKey,
          ),
          columns: { id: true, balanceAfter: true },
        });
        if (existing) {
          return {
            duplicated: true,
            balance: Number(existing.balanceAfter),
          };
        }
      }

      const rows = (await tx.execute(sql`
        UPDATE sys_credit_account
        SET balance = balance + ${amount},
            total_granted = total_granted + ${amount},
            updated_at = now()
        WHERE user_id = ${userId}
        RETURNING balance
      `)) as unknown as { balance: string | number }[];

      const balanceAfter = Number(rows[0]?.balance ?? 0);

      await tx.insert(sysCreditTransaction).values({
        userId,
        amount,
        balanceAfter,
        type: options.type,
        refType: options.refType ?? null,
        refId: options.refId ?? null,
        idempotencyKey: options.idempotencyKey ?? null,
        remark: options.remark ?? null,
      });

      return { duplicated: false, balance: balanceAfter };
    });
  }

  /**
   * 扣减额度。
   *
   * 用 `WHERE balance >= amount` 做条件更新，把「检查余额」和「扣减」合成一条原子语句。
   * 如果先 SELECT 再 UPDATE，两个并发请求会读到同一个余额，双双扣成功，余额变负。
   */
  async deduct(
    userId: string,
    amount: number,
    options: CreditMutationOptions,
  ): Promise<CreditMutationResult> {
    if (amount <= 0) {
      throw new BadRequestException('扣减额度必须大于 0');
    }

    return this.db.transaction(async (tx) => {
      if (options.idempotencyKey) {
        const existing = await tx.query.sysCreditTransaction.findFirst({
          where: eq(
            sysCreditTransaction.idempotencyKey,
            options.idempotencyKey,
          ),
          columns: { id: true, balanceAfter: true },
        });
        if (existing) {
          return {
            duplicated: true,
            balance: Number(existing.balanceAfter),
          };
        }
      }

      const rows = (await tx.execute(sql`
        UPDATE sys_credit_account
        SET balance = balance - ${amount},
            total_consumed = total_consumed + ${amount},
            updated_at = now()
        WHERE user_id = ${userId} AND balance >= ${amount}
        RETURNING balance
      `)) as unknown as { balance: string | number }[];

      if (rows.length === 0) {
        const account = await tx.query.sysCreditAccount.findFirst({
          where: eq(sysCreditAccount.userId, userId),
          columns: { balance: true },
        });
        if (!account) {
          throw new NotFoundException('额度账户不存在');
        }
        throw new BadRequestException(
          `额度不足，当前可用 ${Number(account.balance)}`,
        );
      }

      const balanceAfter = Number(rows[0].balance);

      await tx.insert(sysCreditTransaction).values({
        userId,
        amount: -amount,
        balanceAfter,
        type: options.type,
        refType: options.refType ?? null,
        refId: options.refId ?? null,
        idempotencyKey: options.idempotencyKey ?? null,
        remark: options.remark ?? null,
      });

      return { duplicated: false, balance: balanceAfter };
    });
  }

  async transactions(userId: string, page = 1, pageSize = 20) {
    const offset = (page - 1) * pageSize;

    const [list, totalResult] = await Promise.all([
      this.db.query.sysCreditTransaction.findMany({
        where: eq(sysCreditTransaction.userId, userId),
        orderBy: [desc(sysCreditTransaction.createdAt)],
        limit: pageSize,
        offset,
      }),
      this.db
        .select({ total: count() })
        .from(sysCreditTransaction)
        .where(eq(sysCreditTransaction.userId, userId)),
    ]);

    return {
      list,
      total: Number(totalResult[0]?.total ?? 0),
      page,
      pageSize,
    };
  }
}
