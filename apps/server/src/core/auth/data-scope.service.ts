import { Injectable } from '@nestjs/common';
import { and, eq, inArray, isNull, or, sql, type SQL } from 'drizzle-orm';
import { type PgColumn } from 'drizzle-orm/pg-core';
import { DatabaseService } from '../../database/database.service';
import { sysDept, sysUser, sysUserRole, sysRoleDept } from '../../database/schema';

/** 数据范围档位，与 sys_role.data_scope 一一对应 */
export enum DataScopeLevel {
  ALL = 1,
  CUSTOM = 2,
  DEPT = 3,
  DEPT_AND_CHILD = 4,
  SELF = 5,
}

export type ScopeKind = 'all' | 'dept' | 'self';

export interface ResolvedScope {
  kind: ScopeKind;
  /** kind = 'dept' 时有效 */
  deptIds: string[];
}

/**
 * 数据权限。
 *
 * 设计要点：
 * 1. **多角色取并集**，不是取交集——角色是「叠加授权」，两个角色各自的可见范围
 *    合起来才是这个人的范围。若任一角色是「全部数据」，结果就是全部。
 * 2. **判定不出来时收敛到「仅本人」**，不是「全部」。默认放开的权限系统，
 *    一次漏配就是全量数据泄露。
 * 3. 部门子树用一条递归 CTE 查，不在应用层递归——部门层级一深，
 *    应用层就是 N 次往返。
 */
@Injectable()
export class DataScopeService {
  constructor(private readonly databaseService: DatabaseService) {}

  private get db() {
    return this.databaseService.db;
  }

  async resolve(userId: string): Promise<ResolvedScope> {
    const userRoles = await this.db.query.sysUserRole.findMany({
      where: eq(sysUserRole.userId, userId),
      with: { role: true },
    });

    const roles = userRoles
      .map((ur) => ur.role)
      .filter((role) => role && !role.deletedAt && role.status === 0);

    // 无角色：最小权限
    if (roles.length === 0) {
      return { kind: 'self', deptIds: [] };
    }

    // 任一角色可见全部数据 → 直接放开，不必再算部门
    if (roles.some((role) => role!.dataScope === DataScopeLevel.ALL)) {
      return { kind: 'all', deptIds: [] };
    }

    const ownDeptId = await this.getUserDeptId(userId);
    const collected = new Set<string>();

    for (const role of roles) {
      switch (role!.dataScope) {
        case DataScopeLevel.CUSTOM: {
          const rows = await this.db
            .select({ deptId: sysRoleDept.deptId })
            .from(sysRoleDept)
            .where(eq(sysRoleDept.roleId, role!.id));
          rows.forEach((r) => r.deptId && collected.add(r.deptId));
          break;
        }
        case DataScopeLevel.DEPT: {
          if (ownDeptId) collected.add(ownDeptId);
          break;
        }
        case DataScopeLevel.DEPT_AND_CHILD: {
          if (ownDeptId) {
            const subtree = await this.deptSubtree(ownDeptId);
            subtree.forEach((id) => collected.add(id));
          }
          break;
        }
        case DataScopeLevel.SELF:
        default:
          // 本人范围不进部门集合，由调用方按 userId 过滤
          break;
      }
    }

    if (collected.size === 0) {
      // 只有「仅本人」角色，或配置了自定义范围但没选任何部门
      return { kind: 'self', deptIds: [] };
    }

    return { kind: 'dept', deptIds: [...collected] };
  }

  /**
   * 用户列表的数据范围条件。
   * 返回 undefined 表示不加限制。
   *
   * 注意 dept 档位里带上 `id = 自己`：一个人即使不属于任何可见部门，
   * 也永远应该能看到自己的账号，否则会把自己从列表里「消失」掉。
   */
  async userWhere(userId: string): Promise<SQL | undefined> {
    const scope = await this.resolve(userId);

    if (scope.kind === 'all') return undefined;

    if (scope.kind === 'dept') {
      return or(
        inArray(sysUser.deptId, scope.deptIds),
        eq(sysUser.id, userId),
      ) as SQL;
    }

    return eq(sysUser.id, userId);
  }

  /**
   * 给「带 deptId 字段的业务表」生成条件（订单、文件、记录等）。
   * 仅本人档位无法用 deptId 表达，由调用方自己补 userId 条件。
   */
  async deptIdWhere(
    userId: string,
    column: PgColumn,
  ): Promise<SQL | undefined> {
    const scope = await this.resolve(userId);
    if (scope.kind === 'all') return undefined;
    if (scope.kind === 'dept') return inArray(column, scope.deptIds);
    return sql`false`;
  }

  /** 递归取某个部门及其所有子孙部门（单条 SQL） */
  async deptSubtree(rootId: string): Promise<string[]> {
    const rows = await this.db.execute<{ id: string }>(sql`
      WITH RECURSIVE subtree AS (
        SELECT id FROM ${sysDept} WHERE id = ${rootId} AND deleted_at IS NULL
        UNION ALL
        SELECT d.id FROM ${sysDept} d
        INNER JOIN subtree s ON d.parent_id = s.id
        WHERE d.deleted_at IS NULL
      )
      SELECT id FROM subtree
    `);

    return (rows as unknown as { id: string }[]).map((r) => r.id);
  }

  /** 某个部门是否在另一部门的子树里，用于「移动部门」时的环检测 */
  async isDescendant(
    candidateId: string,
    ancestorId: string,
  ): Promise<boolean> {
    const subtree = await this.deptSubtree(ancestorId);
    return subtree.includes(candidateId);
  }

  private async getUserDeptId(userId: string): Promise<string | null> {
    const user = await this.db.query.sysUser.findFirst({
      where: and(eq(sysUser.id, userId), isNull(sysUser.deletedAt)),
      columns: { deptId: true },
    });
    return user?.deptId ?? null;
  }
}
