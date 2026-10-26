import {
  pgTable,
  uuid,
  integer,
  text,
  timestamp,
  index,
} from 'drizzle-orm/pg-core';

export const sysAiLog = pgTable(
  'sys_ai_log',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    providerId: uuid('provider_id'),
    modelId: uuid('model_id'),
    userId: uuid('user_id'),
    promptTokens: integer('prompt_tokens'),
    completionTokens: integer('completion_tokens'),
    totalTokens: integer('total_tokens'),
    duration: integer('duration'),
    status: integer('status').notNull(),
    error: text('error'),
    createdAt: timestamp('created_at').defaultNow(),
  },
  (t) => [
    // 调用日志按时间倒序分页，且常按 provider/model/status 过滤
    index('idx_sys_ai_log_created_at').on(t.createdAt),
    index('idx_sys_ai_log_provider_id').on(t.providerId),
    index('idx_sys_ai_log_model_id').on(t.modelId),
    index('idx_sys_ai_log_user_id').on(t.userId),
  ],
);
