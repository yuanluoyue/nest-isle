import {
  pgTable,
  uuid,
  varchar,
  bigint,
  timestamp,
  index,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { sysUser } from './sys-user.schema';

/**
 * 额度账户。一个用户一条，余额是冗余的当前值，
 * 真正的账在 sys_credit_transaction 里，两者必须在同一个事务内更新。
 */
export const sysCreditAccount = pgTable(
  'sys_credit_account',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => sysUser.id),

    /** 当前可用余额 */
    balance: bigint('balance', { mode: 'number' }).default(0).notNull(),
    totalGranted: bigint('total_granted', { mode: 'number' })
      .default(0)
      .notNull(),
    totalConsumed: bigint('total_consumed', { mode: 'number' })
      .default(0)
      .notNull(),

    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [uniqueIndex('uniq_sys_credit_account_user').on(t.userId)],
);

/**
 * 额度流水。
 * amount 带符号：正数入账、负数消耗。
 * type: grant=套餐赠送 recharge=充值 consume=消耗 refund=退还 expire=过期回收
 *
 * idempotencyKey 是防重复扣费的关键：同一个业务请求（比如一次 AI 调用）
 * 重试时带同一个 key，唯一索引直接挡住第二次写入。
 */
export const sysCreditTransaction = pgTable(
  'sys_credit_transaction',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => sysUser.id),

    amount: bigint('amount', { mode: 'number' }).notNull(),
    balanceAfter: bigint('balance_after', { mode: 'number' }).notNull(),
    type: varchar('type', { length: 16 }).notNull(),

    /** 关联业务对象，如 ai_call / order / subscription */
    refType: varchar('ref_type', { length: 32 }),
    refId: varchar('ref_id', { length: 64 }),

    idempotencyKey: varchar('idempotency_key', { length: 128 }),
    remark: varchar('remark', { length: 200 }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex('uniq_sys_credit_tx_idempotency').on(t.idempotencyKey),
    index('idx_sys_credit_tx_user_created').on(t.userId, t.createdAt),
    index('idx_sys_credit_tx_ref').on(t.refType, t.refId),
  ],
);
