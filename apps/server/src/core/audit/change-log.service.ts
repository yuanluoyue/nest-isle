import { Injectable } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { DatabaseService } from '../../database/database.service';
import {
  sysDataChange,
  sysUser,
  type DataChangeItem,
} from '../../database/schema';
import { getContext } from '../observability/context/async-context';
import { LoggerService } from '../observability/logger/logger.service';

/** 描述一个业务字段：key 用于取值，label 用于展示 */
export interface FieldMeta {
  key: string;
  label?: string;
}

export interface RecordChangeParams {
  tableName: string;
  recordId: string;
  /** 便于人看的标识，如用户名 */
  recordLabel?: string | null;
  action: 'create' | 'update' | 'delete';
  before?: Record<string, unknown> | null;
  after?: Record<string, unknown> | null;
  /** 只比较这些字段；不传就比较前后对象的全部同名字段 */
  fields?: FieldMeta[];
  remark?: string;
}

/** 这些字段即使变了也没必要进账本；密码单独走 MASKED_FIELDS，只记「改过」不记值 */
const IGNORED_FIELDS = new Set(['updatedAt', 'createdAt', 'deletedAt', 'id']);

const MASKED_FIELDS = new Set(['password']);

@Injectable()
export class ChangeLogService {
  private readonly logger: LoggerService;

  constructor(
    private databaseService: DatabaseService,
    loggerService: LoggerService,
  ) {
    this.logger = loggerService.child('ChangeLog');
  }

  private get db() {
    return this.databaseService.db;
  }

  /**
   * 记录一次数据变更。
   *
   * 失败只告警不抛：审计是旁路，不能因为写日志失败把用户的业务操作回滚掉。
   * 这类问题会体现在日志里的 ChangeLogWriteFailed 上，靠告警发现。
   */
  async record(params: RecordChangeParams): Promise<void> {
    try {
      const changes = this.diff(params);
      if (changes.length === 0) return;

      const ctx = getContext();
      const operatorId = ctx.userId ?? null;
      const operatorName = operatorId
        ? await this.lookupUsername(operatorId)
        : null;

      await this.db.insert(sysDataChange).values({
        tableName: params.tableName,
        recordId: params.recordId,
        recordLabel: params.recordLabel ?? null,
        action: params.action,
        changes,
        operatorId,
        operatorName,
        ip: ctx.ip ?? null,
        remark: params.remark,
      });
    } catch (error) {
      this.logger.error({
        action: 'ChangeLogWriteFailed',
        message: '写入数据变更明细失败',
        data: {
          table: params.tableName,
          recordId: params.recordId,
          error: error instanceof Error ? error.message : String(error),
        },
      });
    }
  }

  private diff(params: RecordChangeParams): DataChangeItem[] {
    const { before, after, fields } = params;
    if (!before && !after) return [];

    // create：把所有非空字段记为新增；delete：全部记为删除
    if (params.action !== 'update') {
      const source = after ?? before ?? {};
      const keys = fields?.map((f) => f.key) ?? Object.keys(source);
      return keys
        .filter((key) => !IGNORED_FIELDS.has(key))
        .map((key) => {
          const before =
            params.action === 'delete' ? this.pick(source, key) : null;
          const after =
            params.action === 'create' ? this.pick(source, key) : null;
          return {
            field: key,
            label: fields?.find((f) => f.key === key)?.label,
            before: MASKED_FIELDS.has(key) && before !== null ? '***' : before,
            after: MASKED_FIELDS.has(key) && after !== null ? '***' : after,
          };
        })
        .filter((item) => item.before !== null || item.after !== null);
    }

    const keys = fields?.map((f) => f.key) ?? [
      ...new Set([...Object.keys(before ?? {}), ...Object.keys(after ?? {})]),
    ];

    const result: DataChangeItem[] = [];
    for (const key of keys) {
      if (IGNORED_FIELDS.has(key)) continue;

      const beforeValue = this.pick(before, key);
      const afterValue = this.pick(after, key);
      if (this.isEqual(beforeValue, afterValue)) continue;

      result.push({
        field: key,
        label: fields?.find((f) => f.key === key)?.label,
        before:
          MASKED_FIELDS.has(key) && beforeValue !== null ? '***' : beforeValue,
        after:
          MASKED_FIELDS.has(key) && afterValue !== null ? '***' : afterValue,
      });
    }
    return result;
  }

  private pick(
    source: Record<string, unknown> | null | undefined,
    key: string,
  ) {
    if (!source) return null;
    const value = source[key];
    if (value === undefined) return null;
    if (value instanceof Date) return value.toISOString();
    // jsonb 字段（如套餐的 features 数组）直接原样存，前端自己渲染
    if (typeof value === 'object' && value !== null) return value;
    return value;
  }

  private isEqual(a: unknown, b: unknown): boolean {
    if (a === b) return true;
    if (typeof a === 'object' || typeof b === 'object') {
      return JSON.stringify(a) === JSON.stringify(b);
    }
    return false;
  }

  private async lookupUsername(userId: string): Promise<string | null> {
    const user = await this.db.query.sysUser.findFirst({
      where: eq(sysUser.id, userId),
      columns: { username: true, nickname: true },
    });
    return user?.nickname || user?.username || null;
  }
}
