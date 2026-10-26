import { Injectable, NotFoundException } from '@nestjs/common';
import { and, count, desc, eq, SQL } from 'drizzle-orm';
import { DatabaseService } from '../../../database/database.service';
import { sysDataChange } from '../../../database/schema';
import { QueryDataChangeDto } from './dto/query-data-change.dto';

@Injectable()
export class DataChangeService {
  constructor(private readonly databaseService: DatabaseService) {}

  private get db() {
    return this.databaseService.db;
  }

  async findAll(query: QueryDataChangeDto) {
    const {
      page = 1,
      pageSize = 20,
      tableName,
      recordId,
      operatorId,
      action,
    } = query;
    const offset = (page - 1) * pageSize;

    const conditions: SQL[] = [];
    if (tableName) conditions.push(eq(sysDataChange.tableName, tableName));
    if (recordId) conditions.push(eq(sysDataChange.recordId, recordId));
    if (operatorId) conditions.push(eq(sysDataChange.operatorId, operatorId));
    if (action) conditions.push(eq(sysDataChange.action, action));

    const where = conditions.length > 0 ? and(...conditions) : undefined;

    const [list, countResult] = await Promise.all([
      this.db.query.sysDataChange.findMany({
        where,
        limit: pageSize,
        offset,
        orderBy: desc(sysDataChange.createdAt),
      }),
      this.db.select({ total: count() }).from(sysDataChange).where(where),
    ]);

    return {
      list,
      total: Number(countResult[0]?.total ?? 0),
      page,
      pageSize,
    };
  }

  async findOne(id: string) {
    const row = await this.db.query.sysDataChange.findFirst({
      where: eq(sysDataChange.id, id),
    });
    if (!row) throw new NotFoundException('变更记录不存在');
    return row;
  }

  /** 某条业务记录的全部变更历史，排查「谁改错了」时直接用它 */
  async timeline(tableName: string, recordId: string) {
    return this.db.query.sysDataChange.findMany({
      where: and(
        eq(sysDataChange.tableName, tableName),
        eq(sysDataChange.recordId, recordId),
      ),
      orderBy: desc(sysDataChange.createdAt),
      limit: 100,
    });
  }
}
