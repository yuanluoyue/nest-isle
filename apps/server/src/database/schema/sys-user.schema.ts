import {
  pgTable,
  uuid,
  varchar,
  timestamp,
  integer,
  index,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { isNull } from 'drizzle-orm';
import { sysDept } from './sys-dept.schema';

export const sysUser = pgTable(
  'sys_user',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    username: varchar('username', { length: 50 }).notNull(),
    password: varchar('password', { length: 200 }),
    nickname: varchar('nickname', { length: 50 }),
    email: varchar('email', { length: 100 }),
    phone: varchar('phone', { length: 20 }),
    gender: integer('gender').default(0),
    avatar: varchar('avatar', { length: 500 }),
    deptId: uuid('dept_id').references(() => sysDept.id),
    status: integer('status').default(0),
    remark: varchar('remark', { length: 500 }),
    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),
    /** 邮箱验证通过的时间；为空表示未验证 */
    emailVerifiedAt: timestamp('email_verified_at'),
    /**
     * 1 = 下次登录必须先改密码。
     * 管理员重置密码、或在后台新建账号时置 1：初始密码只应该用来登录一次。
     */
    mustChangePassword: integer('must_change_password').default(0).notNull(),
    /** 种子数据标记（如 user:admin）；业务自建用户留空 */
    seedKey: varchar('seed_key', { length: 100 }),
    deletedAt: timestamp('deleted_at'),
  },
  (t) => [
    // 部分唯一索引：只约束「未删除」的行。
    // 应用层允许软删除后复用用户名/邮箱，全表唯一会把这个能力锁死；
    // 同时它兜住了应用层查重挡不住的并发注册（双击提交、脚本刷）。
    uniqueIndex('uniq_sys_user_username')
      .on(t.username)
      .where(isNull(t.deletedAt)),
    uniqueIndex('uniq_sys_user_email').on(t.email).where(isNull(t.deletedAt)),
    index('idx_sys_user_status_deleted').on(t.status, t.deletedAt),
    index('idx_sys_user_created_at').on(t.createdAt),
    index('idx_sys_user_dept_id').on(t.deptId),
  ],
);
