import {
  pgTable,
  uuid,
  varchar,
  timestamp,
  integer,
  text,
  index,
} from 'drizzle-orm/pg-core';

export const sysJobLog = pgTable(
  'sys_job_log',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    jobId: uuid('job_id'),
    handler: varchar('handler', { length: 200 }),
    status: integer('status').default(0),
    result: text('result'),
    error: text('error'),
    startedAt: timestamp('started_at'),
    finishedAt: timestamp('finished_at'),
    createdAt: timestamp('created_at').defaultNow(),
  },
  (t) => [
    // 任务详情页按 jobId 查执行历史
    index('idx_sys_job_log_job_id').on(t.jobId),
    index('idx_sys_job_log_created_at').on(t.createdAt),
  ],
);
