import { Injectable } from '@nestjs/common';
import { and, eq, isNull } from 'drizzle-orm';
import { DatabaseService } from '../../../database/database.service';
import { CacheService } from '../../../core/cache/cache.service';
import { sysDept } from '../../../database/schema';
import { LoggerService } from '../../../core/observability/logger/logger.service';
import {
  DEFAULT_DEPT_CODE,
  DEFAULT_DEPT_NAME,
} from '../../../config/app.constants';

const CACHE_KEY = 'org:default-dept-id';
const CACHE_TTL_SECONDS = 3600;

/**
 * 默认部门。
 *
 * 存在的理由：数据权限按部门过滤，如果新用户没有部门，
 * 「本部门」档位的角色会看到一个空列表——用户会以为系统坏了。
 * 所以注册（以及管理端建用户）时必须有部门兜底。
 *
 * 定位用 `code` 而不是 `name`：名字是给人看的，随时会改。
 */
@Injectable()
export class DefaultDeptService {
  private readonly logger: LoggerService;

  constructor(
    private readonly databaseService: DatabaseService,
    private readonly cache: CacheService,
    loggerService: LoggerService,
  ) {
    this.logger = loggerService.child('Org');
  }

  private get db() {
    return this.databaseService.db;
  }

  /**
   * 取默认部门 id。找不到就建一个。
   *
   * 为什么不直接抛错：默认部门缺失是运维事故（误删、手工倒库），
   * 让注册直接 500 会把事故放大成「谁都注册不了」。自动补建是更好的降级。
   */
  async getId(): Promise<string> {
    const cached = await this.cache
      .get(CACHE_KEY)
      .catch(() => null as string | null);
    if (cached) return cached;

    const found = await this.findId();
    if (found) {
      await this.remember(found);
      return found;
    }

    const created = await this.createDefault();
    await this.remember(created);
    return created;
  }

  /** 供需要「不加限制地给个部门」的场景使用，永不抛错，返回 null 表示补建也失败 */
  async tryGetId(): Promise<string | null> {
    try {
      return await this.getId();
    } catch (error) {
      this.logger.warn({
        action: 'DefaultDeptUnavailable',
        message: 'Failed to resolve default dept',
        data: { error: (error as Error).message },
      });
      return null;
    }
  }

  /** 部门被改动后清缓存，避免改了 code 之后还在用旧 id */
  async invalidate(): Promise<void> {
    await this.cache.del(CACHE_KEY).catch(() => undefined);
  }

  private async findId(): Promise<string | null> {
    const row = await this.db.query.sysDept.findFirst({
      where: and(
        eq(sysDept.code, DEFAULT_DEPT_CODE),
        isNull(sysDept.deletedAt),
      ),
      columns: { id: true },
    });
    return row?.id ?? null;
  }

  private async createDefault(): Promise<string> {
    // 并发注册时两个请求可能同时走到这里，靠 uniq_sys_dept_code 兜底：
    // 后到的那个插入失败，回查一次即可，不当作错误往上抛
    try {
      const [created] = await this.db
        .insert(sysDept)
        .values({
          code: DEFAULT_DEPT_CODE,
          name: DEFAULT_DEPT_NAME,
          sort: 0,
          status: 0,
        })
        .returning({ id: sysDept.id });

      this.logger.info({
        action: 'DefaultDeptCreated',
        message: 'Default dept was missing, created on demand',
        data: { id: created.id, code: DEFAULT_DEPT_CODE },
      });
      return created.id;
    } catch (error) {
      const retried = await this.findId();
      if (retried) return retried;
      throw error;
    }
  }

  private async remember(id: string): Promise<void> {
    await this.cache
      .set(CACHE_KEY, id, CACHE_TTL_SECONDS)
      .catch(() => undefined);
  }
}
