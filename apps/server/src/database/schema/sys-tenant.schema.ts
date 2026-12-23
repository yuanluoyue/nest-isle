import {
  pgTable,
  uuid,
  varchar,
  timestamp,
  integer,
  jsonb,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { isNull } from 'drizzle-orm';

/**
 * 组织（租户）主表。
 *
 * 为什么现在就要这张表：
 *   1. 单组织模式下它是「部署级白标配置」的落点（系统名、logo、品牌色）。
 *      这类需求每个小项目都会提，之前只能塞 sys_config 的 KV 里，语义是错的。
 *   2. 将来真正的多租户需要给业务表加 tenant_id，那时这张表是所有外键的落点。
 *      先有它，加列只是加列；没有它，等于重做一遍。
 *
 * 单组织模式下这张表恒定只有一行（code = TENANT_CODE，默认 default）。
 * 不承载"组织切换"功能，前端也不展示，对使用者是完全无感的。
 *
 * status: 0=正常 1=停用 2=欠费冻结（2 供将来计费冻结用，当前不用）
 */
export const sysTenant = pgTable(
  'sys_tenant',
  {
    id: uuid('id').defaultRandom().primaryKey(),

    /** 部署/组织标识，未来可作为子域名前缀 */
    code: varchar('code', { length: 50 }).notNull(),

    /** 展示名：侧边栏、登录页、邮件抬头都用它 */
    name: varchar('name', { length: 100 }).notNull(),

    /** 方形 logo 的 URL，为空则前端退化为首字母图标 */
    logo: varchar('logo', { length: 500 }),

    /** 品牌主色（hex），为空则用前端主题默认值 */
    brandColor: varchar('brand_color', { length: 20 }),

    contactName: varchar('contact_name', { length: 50 }),

    contactPhone: varchar('contact_phone', { length: 20 }),

    contactEmail: varchar('contact_email', { length: 100 }),

    /** 备用扩展位：这里放零散配置，不要放需要查询/索引的字段 */
    config: jsonb('config').$type<TenantConfig>(),

    status: integer('status').default(0).notNull(),

    remark: varchar('remark', { length: 500 }),

    /** 种子数据标记（如 tenant:default）；业务自建组织留空 */
    seedKey: varchar('seed_key', { length: 100 }),

    createdAt: timestamp('created_at').defaultNow().notNull(),

    updatedAt: timestamp('updated_at').defaultNow().notNull(),

    deletedAt: timestamp('deleted_at'),
  },
  (t) => [
    // 部分唯一索引：软删除后允许复用 code，与其它表保持一致
    uniqueIndex('uniq_sys_tenant_code').on(t.code).where(isNull(t.deletedAt)),
  ],
);

export interface TenantConfig {
  /**
   * 登录页/页脚的自定义文案。
   * 没有明确的字段归属，放这里比再开一张表划算。
   */
  footerText?: string;
  /** 是否在登录页展示备案号/公司信息 */
  showContact?: boolean;
}

export type TenantRow = typeof sysTenant.$inferSelect;
export type NewTenant = typeof sysTenant.$inferInsert;
