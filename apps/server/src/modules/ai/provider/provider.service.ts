import { Injectable, NotFoundException } from '@nestjs/common';
import { eq, and, ilike, desc, SQL, count } from 'drizzle-orm';
import { sysAiProvider } from '../../../database/schema';
import { DatabaseService } from '../../../database/database.service';
import { CreateProviderDto } from './dto/create-provider.dto';
import { UpdateProviderDto } from './dto/update-provider.dto';
import { QueryProviderDto } from './dto/query-provider.dto';
import { createAiClient } from '../utils/create-ai-client';

@Injectable()
export class ProviderService {
  constructor(private databaseService: DatabaseService) {}

  private get db() {
    return this.databaseService.db;
  }

  /**
   * 对外的 Provider 视图：剥掉 apiKey，只留「配没配」。
   *
   * 之前列表和详情都把明文 Key 原样吐给前端，任何有 `ai:provider:list`
   * 权限的账号都能一次性导出全部第三方 Key。掩码也一并去掉——只要前端
   * 拿得到掩码，编辑表单回填后再保存就会把掩码写进库，反而更难收拾。
   */
  private sanitize<T extends { apiKey: string | null }>(provider: T) {
    const { apiKey, ...rest } = provider;
    return { ...rest, hasApiKey: !!apiKey };
  }

  async findAll(query: QueryProviderDto) {
    const { page = 1, pageSize = 10, name, type, enabled } = query;
    const offset = (page - 1) * pageSize;

    const conditions: SQL[] = [];
    if (name) conditions.push(ilike(sysAiProvider.name, `%${name}%`));
    if (type) conditions.push(eq(sysAiProvider.type, type));
    if (enabled !== undefined)
      conditions.push(eq(sysAiProvider.enabled, enabled));

    const where = conditions.length > 0 ? and(...conditions) : undefined;

    const [list, countResult] = await Promise.all([
      this.db.query.sysAiProvider.findMany({
        where,
        limit: pageSize,
        offset,
        orderBy: desc(sysAiProvider.id),
      }),
      this.db.select({ total: count() }).from(sysAiProvider).where(where),
    ]);

    return {
      list: list.map((item) => this.sanitize(item)),
      total: Number(countResult[0]?.total ?? 0),
      page,
      pageSize,
    };
  }

  /** 给后台页面用的详情，不含 Key */
  async findOneForAdmin(id: string) {
    return this.sanitize(await this.findOne(id));
  }

  /** 内部用（建 client、测试连接），保留明文 Key */
  async findOne(id: string) {
    const provider = await this.db.query.sysAiProvider.findFirst({
      where: eq(sysAiProvider.id, id),
    });
    if (!provider) {
      throw new NotFoundException('Provider 不存在');
    }
    return provider;
  }

  async create(dto: CreateProviderDto) {
    const [created] = await this.db
      .insert(sysAiProvider)
      .values({
        name: dto.name,
        type: dto.type,
        baseUrl: dto.baseUrl,
        apiKey: dto.apiKey || null,
        enabled: dto.enabled ?? 0,
        priority: dto.priority ?? 0,
        remark: dto.remark,
      })
      .returning();

    return this.sanitize(created);
  }

  /**
   * apiKey 传空字符串表示「保持原值」。
   * 详情接口不再回传 Key，所以编辑页的输入框天然是空的；如果这里把空串
   * 当成「清空」，用户改个名字就会顺手把 Key 抹掉。
   */
  async update(id: string, dto: UpdateProviderDto) {
    await this.findOne(id);

    const updateData: Record<string, unknown> = {};
    if (dto.name !== undefined) updateData.name = dto.name;
    if (dto.type !== undefined) updateData.type = dto.type;
    if (dto.baseUrl !== undefined) updateData.baseUrl = dto.baseUrl;
    if (dto.apiKey) updateData.apiKey = dto.apiKey;
    if (dto.enabled !== undefined) updateData.enabled = dto.enabled;
    if (dto.priority !== undefined) updateData.priority = dto.priority;
    if (dto.remark !== undefined) updateData.remark = dto.remark;

    const [updated] = await this.db
      .update(sysAiProvider)
      .set(updateData)
      .where(eq(sysAiProvider.id, id))
      .returning();

    return this.sanitize(updated);
  }

  async remove(id: string) {
    await this.findOne(id);
    await this.db.delete(sysAiProvider).where(eq(sysAiProvider.id, id));
  }

  async testConnection(id: string) {
    const provider = await this.findOne(id);
    try {
      const client = createAiClient(provider);
      await client.models.list();
      return { success: true, message: '连接成功' };
    } catch (err) {
      return { success: false, message: (err as Error).message };
    }
  }
}
