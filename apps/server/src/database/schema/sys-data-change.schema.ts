import {
  pgTable,
  uuid,
  varchar,
  timestamp,
  jsonb,
  index,
} from 'drizzle-orm/pg-core';

/**
 * 数据变更明细。
 *
 * 和 sys_operate_log 的分工：
 *   - operate_log 记「谁在什么时候对哪个接口做了什么」，是行为流水；
 *   - data_change 记「哪条业务记录的哪个字段从什么改成了什么」，是数据账本。
 *
 * 只靠 operate_log 的请求/响应快照是查不出改前值的——它只有改完之后的样子。
 * 出了「谁把张三的部门改错了」这类问题，必须靠这张表。
 */
export const sysDataChange = pgTable(
  'sys_data_change',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    /** 业务表名，如 sys_user */
    tableName: varchar('table_name', { length: 64 }).notNull(),
    /** 业务记录主键 */
    recordId: varchar('record_id', { length: 64 }).notNull(),
    /** 便于人看的标识，如用户名、部门名 */
    recordLabel: varchar('record_label', { length: 200 }),

    /** create | update | delete */
    action: varchar('action', { length: 16 }).notNull(),
    /**
     * 字段级差异：[{ field, before, after }]
     * 只存变化过的字段，避免整行快照把表撑大。
     */
    changes: jsonb('changes'),

    /** 操作人。员工离职后账号会被软删，所以额外存一份名字 */
    operatorId: uuid('operator_id'),
    operatorName: varchar('operator_name', { length: 50 }),
    ip: varchar('ip', { length: 50 }),

    /** 备注，如「管理员重置密码」 */
    remark: varchar('remark', { length: 500 }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [
    index('idx_sys_data_change_record').on(t.tableName, t.recordId),
    index('idx_sys_data_change_created_at').on(t.createdAt),
    index('idx_sys_data_change_operator').on(t.operatorId),
  ],
);

export type DataChangeItem = {
  field: string;
  label?: string;
  before: unknown;
  after: unknown;
};

export type SysDataChangeRow = typeof sysDataChange.$inferSelect;
