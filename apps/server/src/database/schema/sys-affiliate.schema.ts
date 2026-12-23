import {
  pgTable,
  uuid,
  varchar,
  bigint,
  integer,
  timestamp,
  index,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { sysUser } from './sys-user.schema';
import { sysOrder } from './sys-billing.schema';

/**
 * 分销账号。每个用户最多一个，code 即对外推广码。
 * commissionRate 用「万分比」存整数：2000 = 20%，避免浮点误差。
 */
export const sysAffiliate = pgTable(
  'sys_affiliate',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => sysUser.id),
    code: varchar('code', { length: 32 }).notNull(),

    commissionRate: integer('commission_rate').default(2000).notNull(),
    /** 0=正常 1=已冻结 */
    status: integer('status').default(0).notNull(),

    totalEarned: bigint('total_earned', { mode: 'number' })
      .default(0)
      .notNull(),
    totalSettled: bigint('total_settled', { mode: 'number' })
      .default(0)
      .notNull(),

    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex('uniq_sys_affiliate_user').on(t.userId),
    uniqueIndex('uniq_sys_affiliate_code').on(t.code),
    index('idx_sys_affiliate_status').on(t.status),
  ],
);

/**
 * 推荐关系。
 * 一个被推荐人只归属一个分销人，且**永久归属**（注册那一刻定死），
 * 否则会出现「换个人再绑一次」来抢佣金的问题。
 */
export const sysAffiliateReferral = pgTable(
  'sys_affiliate_referral',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    affiliateId: uuid('affiliate_id')
      .notNull()
      .references(() => sysAffiliate.id),
    userId: uuid('user_id')
      .notNull()
      .references(() => sysUser.id),
    /** 绑定时用的原始推广码，留档用 */
    code: varchar('code', { length: 32 }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex('uniq_sys_affiliate_referral_user').on(t.userId),
    index('idx_sys_affiliate_referral_affiliate').on(t.affiliateId),
  ],
);

/**
 * 佣金记录。
 * status: 0=待确认 1=已确认 2=已结算 3=已作废
 *
 * 为什么要「待确认」这一态：订单支付后还有退款窗口，
 * 佣金立刻可提现会导致「付了又退、佣金已提走」的套利。
 */
export const sysAffiliateCommission = pgTable(
  'sys_affiliate_commission',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    affiliateId: uuid('affiliate_id')
      .notNull()
      .references(() => sysAffiliate.id),
    orderId: uuid('order_id')
      .notNull()
      .references(() => sysOrder.id),
    userId: uuid('user_id')
      .notNull()
      .references(() => sysUser.id),

    /** 订单金额快照（分） */
    orderAmount: integer('order_amount').notNull(),
    commissionRate: integer('commission_rate').notNull(),
    /** 实际佣金（分） */
    amount: integer('amount').notNull(),

    status: integer('status').default(0).notNull(),
    settledAt: timestamp('settled_at'),

    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [
    // 一个订单只产生一条佣金，重放 webhook 不会重复记
    uniqueIndex('uniq_sys_affiliate_commission_order').on(t.orderId),
    index('idx_sys_affiliate_commission_affiliate').on(t.affiliateId, t.status),
  ],
);
