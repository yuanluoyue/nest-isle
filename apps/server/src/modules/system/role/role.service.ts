import {
  Injectable,
  NotFoundException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import { eq, and, isNull, ilike, SQL, count } from 'drizzle-orm';
import {
  sysRole,
  sysRoleMenu,
  sysMenu,
  sysRoleDept,
} from '../../../database/schema';
import { DatabaseService } from '../../../database/database.service';
import { ChangeLogService } from '../../../core/audit/change-log.service';
import { PermissionService } from '../../../core/auth/permission.service';
import { CreateRoleDto } from './dto/create-role.dto';
import { UpdateRoleDto } from './dto/update-role.dto';
import { QueryRoleDto } from './dto/query-role.dto';

@Injectable()
export class RoleService {
  constructor(
    private databaseService: DatabaseService,
    private changeLog: ChangeLogService,
    private permissionService: PermissionService,
  ) {}

  private get db() {
    return this.databaseService.db;
  }

  async findAll(query: QueryRoleDto) {
    const { page = 1, pageSize = 10, name, code, status } = query;
    const offset = (page - 1) * pageSize;

    const conditions: SQL[] = [isNull(sysRole.deletedAt)];
    if (name) conditions.push(ilike(sysRole.name, `%${name}%`));
    if (code) conditions.push(ilike(sysRole.code, `%${code}%`));
    if (status !== undefined) conditions.push(eq(sysRole.status, status));

    const where = and(...conditions);

    const [roles, countResult] = await Promise.all([
      this.db.query.sysRole.findMany({
        where,
        limit: pageSize,
        offset,
        columns: {
          id: true,
          name: true,
          code: true,
          sort: true,
          status: true,
          dataScope: true,
          remark: true,
          createdAt: true,
          updatedAt: true,
        },
      }),
      this.db.select({ total: count() }).from(sysRole).where(where),
    ]);

    return {
      list: roles,
      total: Number(countResult[0]?.total ?? 0),
      page,
      pageSize,
    };
  }

  async findOne(id: string) {
    const role = await this.db.query.sysRole.findFirst({
      where: and(eq(sysRole.id, id), isNull(sysRole.deletedAt)),
      columns: {
        id: true,
        name: true,
        code: true,
        sort: true,
        status: true,
        dataScope: true,
        remark: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    if (!role) {
      throw new NotFoundException('角色不存在');
    }

    // 查询角色关联的菜单ID
    const roleMenus = await this.db.query.sysRoleMenu.findMany({
      where: eq(sysRoleMenu.roleId, role.id),
    });

    // 自定义数据范围时才有部门列表
    const roleDepts = await this.db.query.sysRoleDept.findMany({
      where: eq(sysRoleDept.roleId, role.id),
    });

    return {
      ...role,
      menuIds: roleMenus.map((rm) => rm.menuId),
      deptIds: roleDepts.map((rd) => rd.deptId).filter(Boolean),
    };
  }

  async create(dto: CreateRoleDto) {
    const existing = await this.db.query.sysRole.findFirst({
      where: eq(sysRole.code, dto.code),
    });
    if (existing) {
      throw new ConflictException('角色编码已存在');
    }

    const [role] = await this.db
      .insert(sysRole)
      .values({
        name: dto.name,
        code: dto.code,
        sort: dto.sort,
        status: dto.status ?? 0,
        dataScope: dto.dataScope ?? 1,
        remark: dto.remark,
      })
      .returning({
        id: sysRole.id,
        name: sysRole.name,
        code: sysRole.code,
        sort: sysRole.sort,
        status: sysRole.status,
        dataScope: sysRole.dataScope,
        remark: sysRole.remark,
        createdAt: sysRole.createdAt,
        updatedAt: sysRole.updatedAt,
      });

    await this.syncRoleDepts(role.id, dto.dataScope, dto.deptIds);

    return role;
  }

  async update(id: string, dto: UpdateRoleDto) {
    const role = await this.db.query.sysRole.findFirst({
      where: and(eq(sysRole.id, id), isNull(sysRole.deletedAt)),
    });
    if (!role) {
      throw new NotFoundException('角色不存在');
    }

    if (role.code === 'admin') {
      throw new ForbiddenException('超级管理员角色不允许修改');
    }

    // 如果修改了 code，检查唯一性
    if (dto.code && dto.code !== role.code) {
      const existing = await this.db.query.sysRole.findFirst({
        where: eq(sysRole.code, dto.code),
      });
      if (existing) {
        throw new ConflictException('角色编码已存在');
      }
    }

    const updateData: Record<string, any> = {};
    if (dto.name !== undefined) updateData.name = dto.name;
    if (dto.code !== undefined) updateData.code = dto.code;
    if (dto.sort !== undefined) updateData.sort = dto.sort;
    if (dto.status !== undefined) updateData.status = dto.status;
    if (dto.dataScope !== undefined) updateData.dataScope = dto.dataScope;
    if (dto.remark !== undefined) updateData.remark = dto.remark;

    // 只改了部门列表、没改档位时也要落库
    if (dto.dataScope !== undefined || dto.deptIds !== undefined) {
      await this.syncRoleDepts(
        id,
        dto.dataScope ?? role.dataScope,
        dto.deptIds,
      );
    }

    if (Object.keys(updateData).length === 0) {
      return this.findOne(id);
    }

    const [updated] = await this.db
      .update(sysRole)
      .set(updateData)
      .where(eq(sysRole.id, id))
      .returning({
        id: sysRole.id,
        name: sysRole.name,
        code: sysRole.code,
        sort: sysRole.sort,
        status: sysRole.status,
        remark: sysRole.remark,
        createdAt: sysRole.createdAt,
        updatedAt: sysRole.updatedAt,
      });

    // 数据范围改动等于改「谁能看多少数据」，属于必须留痕的权限变更。
    // after 用 updated 合并 updateData：updated 的 select 没带 dataScope，
    // 直接比较会把「没改」误记成「被清空」。
    await this.changeLog.record({
      tableName: 'sys_role',
      recordId: id,
      recordLabel: updated.name,
      action: 'update',
      before: role,
      after: { ...updated, ...updateData },
      fields: [
        { key: 'name', label: '角色名称' },
        { key: 'code', label: '角色编码' },
        { key: 'sort', label: '排序' },
        { key: 'status', label: '状态' },
        { key: 'dataScope', label: '数据范围' },
        { key: 'remark', label: '备注' },
      ],
    });

    await this.permissionService.invalidateAll();
    return updated;
  }

  async remove(id: string) {
    const role = await this.db.query.sysRole.findFirst({
      where: and(eq(sysRole.id, id), isNull(sysRole.deletedAt)),
    });
    if (!role) {
      throw new NotFoundException('角色不存在');
    }

    if (role.code === 'admin') {
      throw new ForbiddenException('超级管理员角色不允许删除');
    }

    // 软删除
    await this.db
      .update(sysRole)
      .set({ deletedAt: new Date() })
      .where(eq(sysRole.id, id));
    await this.permissionService.invalidateAll();
  }

  async assignMenus(roleId: string, menuIds: string[]) {
    const role = await this.db.query.sysRole.findFirst({
      where: and(eq(sysRole.id, roleId), isNull(sysRole.deletedAt)),
    });
    if (!role) {
      throw new NotFoundException('角色不存在');
    }

    // 先删除旧的关联
    await this.db.delete(sysRoleMenu).where(eq(sysRoleMenu.roleId, roleId));

    // 再批量插入新的关联
    if (menuIds.length > 0) {
      await this.db.insert(sysRoleMenu).values(
        menuIds.map((menuId) => ({
          roleId,
          menuId,
        })),
      );
    }

    await this.permissionService.invalidateAll();
    return this.findOne(roleId);
  }

  async getMenuTree() {
    const menus = await this.db.query.sysMenu.findMany({
      where: isNull(sysMenu.deletedAt),
      columns: {
        id: true,
        parentId: true,
        name: true,
        type: true,
        path: true,
        permission: true,
        icon: true,
        sort: true,
        visible: true,
        status: true,
      },
    });
    return menus;
  }

  /**
   * 同步「自定义数据范围」的部门明细。
   * 采用先清后插而不是逐条增删：部门列表是整体提交的，
   * 比对差异既要多查一轮，又容易在并发下写出半套配置。
   */
  private async syncRoleDepts(
    roleId: string,
    dataScope?: number,
    deptIds?: string[],
  ) {
    await this.db.delete(sysRoleDept).where(eq(sysRoleDept.roleId, roleId));

    // 只有 dataScope=2（自定义）才需要落部门明细
    if (dataScope === 2 && deptIds && deptIds.length > 0) {
      await this.db
        .insert(sysRoleDept)
        .values(deptIds.map((deptId) => ({ roleId, deptId })));
    }
  }
}
