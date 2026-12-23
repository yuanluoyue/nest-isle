import {
  pgTable,
  uuid,
  varchar,
  integer,
  timestamp,
  jsonb,
  index,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { isNull } from 'drizzle-orm';

export const sysForm = pgTable(
  'sys_form',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    name: varchar('name', { length: 100 }).notNull(),
    code: varchar('code', { length: 100 }).notNull(),
    description: varchar('description', { length: 500 }),
    schema: jsonb('schema'),
    publishedSchema: jsonb('published_schema'),
    // 0=草稿 1=已发布 2=停用
    status: integer('status').default(0),
    createdBy: uuid('created_by'),
    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),
    deletedAt: timestamp('deleted_at'),
  },
  (t) => [
    // code 用于对外唯一标识一个表单，软删除后释放
    uniqueIndex('uniq_sys_form_code').on(t.code).where(isNull(t.deletedAt)),
    index('idx_sys_form_status_deleted').on(t.status, t.deletedAt),
  ],
);

export const sysFormRecord = pgTable(
  'sys_form_record',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    formId: uuid('form_id')
      .notNull()
      .references(() => sysForm.id),
    data: jsonb('data'),
    createdBy: uuid('created_by'),
    createdAt: timestamp('created_at').defaultNow(),
  },
  (t) => [
    // 表单数据列表：按 formId 过滤 + 按时间倒序
    index('idx_sys_form_record_form_id').on(t.formId),
    index('idx_sys_form_record_created_at').on(t.createdAt),
  ],
);

export const sysFormDatasource = pgTable(
  'sys_form_datasource',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    name: varchar('name', { length: 100 }),
    code: varchar('code', { length: 100 }),
    // dict api static
    type: varchar('type', { length: 20 }),
    config: jsonb('config'),
    createdAt: timestamp('created_at').defaultNow(),
  },
  (t) => [uniqueIndex('uniq_sys_form_datasource_code').on(t.code)],
);

export const sysFormVersion = pgTable(
  'sys_form_version',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    formId: uuid('form_id')
      .notNull()
      .references(() => sysForm.id),
    version: integer('version').notNull(),
    schema: jsonb('schema').notNull(),
    remark: varchar('remark', { length: 500 }),
    // 是否发布版本
    isPublished: integer('is_published').default(0),
    createdBy: uuid('created_by'),
    createdAt: timestamp('created_at').defaultNow(),
  },
  (t) => [
    // 版本列表与「取当前发布版本」都按 formId 查
    index('idx_sys_form_version_form_id').on(t.formId),
    uniqueIndex('uniq_sys_form_version').on(t.formId, t.version),
  ],
);
