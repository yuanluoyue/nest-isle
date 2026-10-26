import {
  pgTable,
  uuid,
  varchar,
  timestamp,
  integer,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { isNull } from 'drizzle-orm';

export const sysDictType = pgTable(
  'sys_dict_type',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    name: varchar('name', { length: 50 }),
    code: varchar('code', { length: 50 }),
    status: integer('status').default(0),
    remark: varchar('remark', { length: 500 }),
    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),
    deletedAt: timestamp('deleted_at'),
  },
  (t) => [
    // 字典按 code 检索（如 'sys_user_sex'），必须唯一
    uniqueIndex('uniq_sys_dict_type_code')
      .on(t.code)
      .where(isNull(t.deletedAt)),
  ],
);
