import {
  pgTable,
  uuid,
  varchar,
  integer,
  bigint,
  timestamp,
  jsonb,
  index,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { isNull, inArray } from 'drizzle-orm';
import { sysUser } from './sys-user.schema';

/**
 * 套餐。
 * 价格一律用「分」存整数，不用浮点——钱不能用 0.1 + 0.2 的方式算。
 * 展示时前端自己除以 100。
 */
export const sysPlan = pgTable(
  'sys_plan',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    code: varchar('code', { length: 50 }).notNull(),
    name: varchar('name', { length: 100 }).notNull(),
    description: varchar('description', { length: 500 }),

    priceMonthly: integer('price_monthly').default(0).notNull(),
    priceYearly: integer('price_yearly').default(0).notNull(),

    /** 每个计费周期赠送的额度，0 表示不限量 */
    creditsPerCycle: bigint('credits_per_cycle', { mode: 'number' })
      .default(0)
      .notNull(),
    maxMembers: integer('max_members').default(1).notNull(),
    /** 功能开关，前端只读展示、后端按 key 做门禁 */
    features: jsonb('features'),

    sort: integer('sort').default(0).notNull(),
    /** 0=上架 1=下架 */
    status: integer('status').default(0).notNull(),
    /** 种子数据标记（如 plan:pro）；业务自建套餐留空 */
    seedKey: varchar('seed_key', { length: 100 }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
    deletedAt: timestamp('deleted_at'),
  },
  (t) => [
    uniqueIndex('uniq_sys_plan_code').on(t.code).where(isNull(t.deletedAt)),
    index('idx_sys_plan_status_sort').on(t.status, t.sort),
  ],
);

/**
 * 订单。
 * status: 0=待支付 1=已支付 2=已取消 3=已退款 4=支付失败
 * provider 记录这笔单由哪个支付通道处理，便于后续对账与切换。
 */
export const sysOrder = pgTable(
  'sys_order',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    orderNo: varchar('order_no', { length: 64 }).notNull(),
    userId: uuid('user_id')
      .notNull()
      .references(() => sysUser.id),
    planId: uuid('plan_id')
      .notNull()
      .references(() => sysPlan.id),

    /** month | year */
    billingCycle: varchar('billing_cycle', { length: 16 }).notNull(),
    amount: integer('amount').notNull(),
    currency: varchar('currency', { length: 8 }).default('CNY').notNull(),

    status: integer('status').default(0).notNull(),
    provider: varchar('provider', { length: 32 }).default('mock').notNull(),
    providerOrderId: varchar('provider_order_id', { length: 128 }),

    /** 下单时带的推广码，支付成功后据此算佣金 */
    affiliateCode: varchar('affiliate_code', { length: 32 }),

    paidAt: timestamp('paid_at'),
    expiresAt: timestamp('expires_at'),
    /** 通道返回的原始报文，排查对账问题时唯一可信来源 */
    rawPayload: jsonb('raw_payload'),

    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex('uniq_sys_order_no').on(t.orderNo),
    index('idx_sys_order_user_created').on(t.userId, t.createdAt),
    index('idx_sys_order_status').on(t.status),
    index('idx_sys_order_provider_order').on(t.providerOrderId),
  ],
);

/**
 * 订阅。一个用户同时只有一条「当前订阅」，靠部分唯一索引保证。
 *
 * 为什么不是直接改用户表上的 planId：订阅有周期、有取消态、有到期时间，
 * 挂在用户表上会让「历史订阅」无处安放，也无法做续费与升降级。
 */
export const sysSubscription = pgTable(
  'sys_subscription',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => sysUser.id),
    planId: uuid('plan_id')
      .notNull()
      .references(() => sysPlan.id),
    orderId: uuid('order_id').references(() => sysOrder.id),

    /** 0=待生效 1=生效中 2=已取消（到期末失效） 3=已过期 */
    status: integer('status').default(1).notNull(),
    billingCycle: varchar('billing_cycle', { length: 16 }).notNull(),

    currentPeriodStart: timestamp('current_period_start').notNull(),
    currentPeriodEnd: timestamp('current_period_end').notNull(),
    /** 1=本期结束后不再续费，但仍可用到期末 */
    cancelAtPeriodEnd: integer('cancel_at_period_end').default(0).notNull(),

    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [
    // 同一用户只能有一条「待生效 / 生效中」的订阅。
    // 用部分索引而不是普通唯一索引：历史订阅（已取消/已过期）要能留着做记录。
    uniqueIndex('uniq_sys_subscription_active')
      .on(t.userId)
      .where(inArray(t.status, [0, 1])),
    index('idx_sys_subscription_user').on(t.userId),
    index('idx_sys_subscription_period_end').on(t.currentPeriodEnd),
  ],
);
