import { BadRequestException, Injectable, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { and, eq, isNull } from 'drizzle-orm';
import { DatabaseService } from '../../database/database.service';
import { sysTenant, type TenantRow } from '../../database/schema';
import type { TenantMode } from '../../config/configuration';
import { DEFAULT_TENANT_NAME } from '../../config/app.constants';
import { ChangeLogService } from '../audit/change-log.service';
import { LoggerService } from '../observability/logger/logger.service';

/** 对外暴露的组织信息（不含内部字段，前端登录页也会用） */
export interface TenantProfile {
  /** 数据库中的组织 id；表尚未迁移时为 null，此时用配置值兜底 */
  id: string | null;
  code: string;
  name: string;
  logo: string | null;
  brandColor: string | null;
  contactName: string | null;
  contactPhone: string | null;
  contactEmail: string | null;
  remark: string | null;
  /** single | multi，前端据此决定是否显示组织相关入口 */
  mode: TenantMode;
}

export interface UpdateTenantParams {
  name?: string;
  logo?: string | null;
  brandColor?: string | null;
  contactName?: string | null;
  contactPhone?: string | null;
  contactEmail?: string | null;
  remark?: string | null;
}

/**
 * 进程内缓存 30s。
 * 组织信息读多写极少，且多副本部署时最多延迟 30s 生效，可以接受；
 * 不塞 Redis 是为了让这个模块不带任何额外依赖，删掉也不影响别的功能。
 */
const CACHE_TTL_MS = 30_000;

/**
 * 组织上下文。
 *
 * 设计原则（重要）：
 *   单组织模式不是"多租户的降级版"，而是"组织数恒为 1"的正常形态。
 *   所以这里没有任何 `if (租户) {...} else {...}` 的业务分支 ——
 *   只有一个恒等于 default 的 id，和一份可改的白标信息。
 *
 * 这样将来升级时，改动集中在「给业务表加 tenant_id + 查询条件」，
 * 不需要把当前代码推倒重来。
 */
@Injectable()
export class TenantService implements OnModuleInit {
  private readonly logger: LoggerService;
  private cache: { value: TenantProfile; expiresAt: number } | null = null;

  constructor(
    private readonly databaseService: DatabaseService,
    private readonly configService: ConfigService,
    private readonly changeLog: ChangeLogService,
    loggerService: LoggerService,
  ) {
    this.logger = loggerService.child('Tenant');
  }

  get mode(): TenantMode {
    return this.configService.get<TenantMode>('tenant.mode', 'single');
  }

  get isSingleMode(): boolean {
    return this.mode === 'single';
  }

  async onModuleInit(): Promise<void> {
    this.assertModeSupported();
    await this.ensureDefault();
  }

  /**
   * multi 模式目前是「预留但不可用」。
   *
   * 为什么宁可拒绝启动也不让它跑起来：
   *   业务表还没有 tenant_id，查询也没有租户条件，multi 模式跑起来就是
   *   所有组织共享同一份数据 —— 表面正常、实际越权，比直接起不来危险得多。
   * 什么时候能放开：docs/multi-tenant.md 的阶段 1、2 全部完成。
   */
  private assertModeSupported(): void {
    if (this.mode === 'single') return;
    throw new Error(
      'TENANT_MODE=multi 暂不可用：业务表尚无 tenant_id 列，也没有行级隔离，' +
        '此时启动会导致所有组织共享同一份数据。' +
        '请保持 TENANT_MODE=single；若要真正启用，先按 docs/multi-tenant.md ' +
        '完成「阶段 1（加列 + 回填）」和「阶段 2（RLS + 上下文封装）」。',
    );
  }

  /**
   * 保证默认组织存在。幂等，可以在每次启动时安全执行。
   * 已存在时不做任何覆盖 —— 后台改过的名称/logo 不能被 env 冲掉。
   */
  private async ensureDefault(): Promise<void> {
    const code = this.configService.get<string>('tenant.code', 'default');
    try {
      const existing = await this.findOne(code);
      if (existing) return;

      await this.databaseService.db
        .insert(sysTenant)
        .values({
          code,
          name: this.configService.get<string>(
            'tenant.name',
            DEFAULT_TENANT_NAME,
          ),
        })
        .onConflictDoNothing();
      this.logger.info({
        action: 'TenantCreated',
        message: '已创建默认组织',
        data: { code },
      });
      this.invalidate();
    } catch (error) {
      // 表还没建（迁移未执行）时不要阻断启动，用配置值兜底即可
      this.logger.warn({
        action: 'TenantInitFailed',
        message: '组织表不可用，暂时使用配置值兜底（请确认已执行数据库迁移）',
        data: {
          error: error instanceof Error ? error.message : String(error),
        },
      });
    }
  }

  /** 当前组织信息。永不抛错：登录页在未登录、未迁移时也要能渲染 */
  async current(): Promise<TenantProfile> {
    const now = Date.now();
    if (this.cache && this.cache.expiresAt > now) return this.cache.value;

    const fallback = this.fallbackProfile();
    try {
      const row = await this.findOne(
        this.configService.get<string>('tenant.code', 'default'),
      );
      const value = row ? this.toProfile(row) : fallback;
      this.cache = { value, expiresAt: now + CACHE_TTL_MS };
      return value;
    } catch {
      return fallback;
    }
  }

  /** 当前组织 id；表未就绪时为 null，调用方需自行判空 */
  async currentId(): Promise<string | null> {
    return (await this.current()).id;
  }

  async update(params: UpdateTenantParams): Promise<TenantProfile> {
    const code = this.configService.get<string>('tenant.code', 'default');
    const before = await this.findOne(code);
    if (!before) {
      throw new BadRequestException(
        '组织尚未初始化，请先执行数据库迁移与种子（pnpm db:migrate && pnpm db:seed）',
      );
    }

    // 只写显式传入的字段：DTO 里没传的键是 undefined，
    // 直接展开会被 drizzle 当成"改成 null"；其余字段传空串表示清空
    const patch: Partial<typeof sysTenant.$inferInsert> = {};
    if (params.name !== undefined) patch.name = params.name;
    if (params.logo !== undefined) patch.logo = params.logo || null;
    if (params.brandColor !== undefined)
      patch.brandColor = params.brandColor || null;
    if (params.contactName !== undefined)
      patch.contactName = params.contactName || null;
    if (params.contactPhone !== undefined)
      patch.contactPhone = params.contactPhone || null;
    if (params.contactEmail !== undefined)
      patch.contactEmail = params.contactEmail || null;
    if (params.remark !== undefined) patch.remark = params.remark || null;
    if (Object.keys(patch).length === 0) return this.toProfile(before);

    const [updated] = await this.databaseService.db
      .update(sysTenant)
      .set({ ...patch, updatedAt: new Date() })
      .where(eq(sysTenant.id, before.id))
      .returning();

    this.invalidate();

    // 组织信息影响全站展示，属于需要留痕的配置变更
    await this.changeLog.record({
      tableName: 'sys_tenant',
      recordId: before.id,
      recordLabel: updated.name,
      action: 'update',
      before,
      after: updated,
      fields: [
        { key: 'name', label: '组织名称' },
        { key: 'logo', label: 'Logo' },
        { key: 'brandColor', label: '品牌色' },
        { key: 'contactName', label: '联系人' },
        { key: 'contactPhone', label: '联系电话' },
        { key: 'contactEmail', label: '联系邮箱' },
        { key: 'remark', label: '备注' },
      ],
    });

    return this.toProfile(updated);
  }

  invalidate(): void {
    this.cache = null;
  }

  private async findOne(code: string): Promise<TenantRow | null> {
    const [row] = await this.databaseService.db
      .select()
      .from(sysTenant)
      .where(and(eq(sysTenant.code, code), isNull(sysTenant.deletedAt)))
      .limit(1);
    return row ?? null;
  }

  private fallbackProfile(): TenantProfile {
    return {
      id: null,
      code: this.configService.get<string>('tenant.code', 'default'),
      name: this.configService.get<string>('tenant.name', DEFAULT_TENANT_NAME),
      logo: null,
      brandColor: null,
      contactName: null,
      contactPhone: null,
      contactEmail: null,
      remark: null,
      mode: this.mode,
    };
  }

  private toProfile(row: TenantRow): TenantProfile {
    return {
      id: row.id,
      code: row.code,
      name: row.name,
      logo: row.logo ?? null,
      brandColor: row.brandColor ?? null,
      contactName: row.contactName ?? null,
      contactPhone: row.contactPhone ?? null,
      contactEmail: row.contactEmail ?? null,
      remark: row.remark ?? null,
      mode: this.mode,
    };
  }
}
