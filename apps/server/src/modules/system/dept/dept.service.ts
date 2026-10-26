import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
} from '@nestjs/common';
import { and, eq, isNull, ilike, count, asc } from 'drizzle-orm';
import { sysDept, sysUser } from '../../../database/schema';
import { DatabaseService } from '../../../database/database.service';
import { DataScopeService } from '../../../core/auth/data-scope.service';
import { DEFAULT_DEPT_CODE } from '../../../config/app.constants';
import { DefaultDeptService } from './default-dept.service';
import { CreateDeptDto } from './dto/create-dept.dto';
import { UpdateDeptDto } from './dto/update-dept.dto';
import { QueryDeptDto } from './dto/query-dept.dto';

export interface DeptNode {
  id: string;
  parentId: string | null;
  code: string | null;
  name: string | null;
  sort: number | null;
  leader: string | null;
  phone: string | null;
  email: string | null;
  status: number | null;
  createdAt: Date | null;
  children?: DeptNode[];
}

@Injectable()
export class DeptService {
  constructor(
    private databaseService: DatabaseService,
    private dataScope: DataScopeService,
    private defaultDept: DefaultDeptService,
  ) {}

  private get db() {
    return this.databaseService.db;
  }

  /** 默认返回树；带 name 搜索时返回平铺，搜索场景看树没意义 */
  async findAll(query: QueryDeptDto = {}) {
    const conditions = [isNull(sysDept.deletedAt)];
    if (query.name) conditions.push(ilike(sysDept.name, `%${query.name}%`));

    const rows = (await this.db.query.sysDept.findMany({
      where: and(...conditions),
      orderBy: [asc(sysDept.sort), asc(sysDept.createdAt)],
    })) as DeptNode[];

    if (query.name) {
      return { list: rows, tree: false };
    }

    return { list: this.buildTree(rows), tree: true };
  }

  async findOne(id: string) {
    const dept = await this.db.query.sysDept.findFirst({
      where: and(eq(sysDept.id, id), isNull(sysDept.deletedAt)),
    });
    if (!dept) throw new NotFoundException('部门不存在');
    return dept;
  }

  async create(dto: CreateDeptDto) {
    if (dto.parentId) {
      await this.findOne(dto.parentId);
    }

    const duplicated = await this.db.query.sysDept.findFirst({
      where: and(
        eq(sysDept.name, dto.name),
        dto.parentId
          ? eq(sysDept.parentId, dto.parentId)
          : isNull(sysDept.parentId),
        isNull(sysDept.deletedAt),
      ),
      columns: { id: true },
    });
    if (duplicated) {
      throw new ConflictException('同级下已存在同名部门');
    }

    if (dto.code) {
      const codeTaken = await this.db.query.sysDept.findFirst({
        where: and(eq(sysDept.code, dto.code), isNull(sysDept.deletedAt)),
        columns: { id: true },
      });
      if (codeTaken) {
        throw new ConflictException(`部门标识 ${dto.code} 已被占用`);
      }
    }

    const [created] = await this.db
      .insert(sysDept)
      .values({
        code: dto.code ?? null,
        name: dto.name,
        parentId: dto.parentId ?? null,
        sort: dto.sort ?? 0,
        leader: dto.leader ?? null,
        phone: dto.phone ?? null,
        email: dto.email ?? null,
        status: dto.status ?? 0,
      })
      .returning();

    await this.defaultDept.invalidate();
    return created;
  }

  async update(id: string, dto: UpdateDeptDto) {
    const target = await this.findOne(id);

    // 默认部门的 code 是注册流程的锚点，改名可以，改标识会让新用户挂不上部门
    if (
      target.code === DEFAULT_DEPT_CODE &&
      dto.code !== undefined &&
      dto.code !== DEFAULT_DEPT_CODE
    ) {
      throw new BadRequestException(
        `默认部门（${DEFAULT_DEPT_CODE}）的标识不可修改，请改名称`,
      );
    }

    if (dto.code && dto.code !== target.code) {
      const codeTaken = await this.db.query.sysDept.findFirst({
        where: and(
          eq(sysDept.code, dto.code),
          isNull(sysDept.deletedAt),
        ),
        columns: { id: true },
      });
      if (codeTaken && codeTaken.id !== id) {
        throw new ConflictException(`部门标识 ${dto.code} 已被占用`);
      }
    }

    if (dto.parentId !== undefined && dto.parentId !== null) {
      if (dto.parentId === id) {
        throw new BadRequestException('不能把部门挂到自己下面');
      }
      // 环检测：新上级不能是自己的子孙，否则树会变成一个闭环，递归查询直接死循环
      const isDescendant = await this.dataScope.isDescendant(dto.parentId, id);
      if (isDescendant) {
        throw new BadRequestException('不能把部门挂到自己的子部门下');
      }
      await this.findOne(dto.parentId);
    }

    if (dto.name) {
      const parentId = dto.parentId ?? target.parentId;
      const duplicated = await this.db.query.sysDept.findFirst({
        where: and(
          eq(sysDept.name, dto.name),
          parentId ? eq(sysDept.parentId, parentId) : isNull(sysDept.parentId),
          isNull(sysDept.deletedAt),
        ),
        columns: { id: true },
      });
      if (duplicated && duplicated.id !== id) {
        throw new ConflictException('同级下已存在同名部门');
      }
    }

    const [updated] = await this.db
      .update(sysDept)
      .set({
        ...(dto.code !== undefined ? { code: dto.code } : {}),
        ...(dto.name !== undefined ? { name: dto.name } : {}),
        ...(dto.parentId !== undefined ? { parentId: dto.parentId } : {}),
        ...(dto.sort !== undefined ? { sort: dto.sort } : {}),
        ...(dto.leader !== undefined ? { leader: dto.leader } : {}),
        ...(dto.phone !== undefined ? { phone: dto.phone } : {}),
        ...(dto.email !== undefined ? { email: dto.email } : {}),
        ...(dto.status !== undefined ? { status: dto.status } : {}),
        updatedAt: new Date(),
      })
      .where(eq(sysDept.id, id))
      .returning();

    await this.defaultDept.invalidate();
    return updated;
  }

  /**
   * 删除部门。三条边界：
   * 1. 默认部门不能删 —— 它是注册与数据权限的兜底，删了之后新用户无处可挂
   * 2. 有子部门不能删 —— 否则子部门变成孤儿节点，前端树直接丢掉
   * 3. 有用户时**自动收编**到上级部门（没有上级就去默认部门），而不是报错卡住。
   *    报错看起来更"安全"，实际上管理员没有别的入口去转移用户，
   *    会得到一个只能看着的红色提示。软删除本身可恢复，收编比卡死合理。
   */
  async remove(id: string) {
    const target = await this.findOne(id);

    if (target.code === DEFAULT_DEPT_CODE) {
      throw new BadRequestException(
        '默认部门不能删除：新注册用户默认挂在这里，请改名称而非删除',
      );
    }

    const childCount = await this.db
      .select({ total: count() })
      .from(sysDept)
      .where(and(eq(sysDept.parentId, id), isNull(sysDept.deletedAt)));

    if (Number(childCount[0]?.total ?? 0) > 0) {
      throw new BadRequestException('该部门下还有子部门，请先处理子部门');
    }

    const userCount = await this.db
      .select({ total: count() })
      .from(sysUser)
      .where(and(eq(sysUser.deptId, id), isNull(sysUser.deletedAt)));

    const affectedUsers = Number(userCount[0]?.total ?? 0);
    let movedTo: string | null = null;

    if (affectedUsers > 0) {
      const fallback = target.parentId ?? (await this.defaultDept.getId());
      if (fallback === id) {
        throw new BadRequestException(
          '该部门下有用户且没有可转移的上级部门',
        );
      }
      await this.db
        .update(sysUser)
        .set({ deptId: fallback, updatedAt: new Date() })
        .where(and(eq(sysUser.deptId, id), isNull(sysUser.deletedAt)));
      movedTo = fallback;
    }

    await this.db
      .update(sysDept)
      .set({ deletedAt: new Date() })
      .where(eq(sysDept.id, id));

    await this.defaultDept.invalidate();

    const movedDept = movedTo
      ? await this.db.query.sysDept.findFirst({
          where: eq(sysDept.id, movedTo),
          columns: { name: true },
        })
      : null;

    return {
      success: true,
      movedUsers: affectedUsers,
      movedToDeptName: movedDept?.name ?? null,
    };
  }

  private buildTree(rows: DeptNode[]): DeptNode[] {
    const map = new Map<string, DeptNode>();
    rows.forEach((row) => map.set(row.id, { ...row, children: [] }));

    const roots: DeptNode[] = [];
    map.forEach((node) => {
      const parent = node.parentId ? map.get(node.parentId) : undefined;
      if (parent) {
        parent.children!.push(node);
      } else {
        // 父节点不在结果集里（被过滤或已删除）时按根节点处理，避免节点凭空消失
        roots.push(node);
      }
    });

    return roots;
  }
}
