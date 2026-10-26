import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import { eq, and, isNull, ilike, inArray, count } from 'drizzle-orm';
import {
  sysUser,
  sysUserRole,
  sysRole,
  sysDept,
} from '../../../database/schema';
import { DatabaseService } from '../../../database/database.service';
import { DataScopeService } from '../../../core/auth/data-scope.service';
import { DefaultDeptService } from '../dept/default-dept.service';
import { EventService } from '../../../core/event/event.service';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { QueryUserDto } from './dto/query-user.dto';
import { ResetPasswordDto } from './dto/password.dto';
import { hashSync, compareSync } from 'bcryptjs';

@Injectable()
export class UserService {
  constructor(
    private databaseService: DatabaseService,
    private eventService: EventService,
    private dataScope: DataScopeService,
    private defaultDept: DefaultDeptService,
  ) {}

  private get db() {
    return this.databaseService.db;
  }

  async findAll(query: QueryUserDto, currentUserId?: string) {
    const {
      page = 1,
      pageSize = 10,
      username,
      nickname,
      phone,
      status,
      deptId,
      includeChildDept,
    } = query;
    const offset = (page - 1) * pageSize;

    const conditions = [isNull(sysUser.deletedAt)];
    if (username) conditions.push(ilike(sysUser.username, `%${username}%`));
    if (nickname) conditions.push(ilike(sysUser.nickname, `%${nickname}%`));
    if (phone) conditions.push(ilike(sysUser.phone, `%${phone}%`));
    if (status !== undefined) conditions.push(eq(sysUser.status, status));

    // 按部门筛选。includeChildDept 走一条递归 CTE，避免前端自己把子部门展开再传一串 id
    if (deptId) {
      if (includeChildDept) {
        const subtree = await this.dataScope.deptSubtree(deptId);
        conditions.push(
          subtree.length
            ? inArray(sysUser.deptId, subtree)
            : isNull(sysUser.id),
        );
      } else {
        conditions.push(eq(sysUser.deptId, deptId));
      }
    }

    // 数据权限：只返回当前用户可见范围内的账号
    if (currentUserId) {
      const scopeWhere = await this.dataScope.userWhere(currentUserId);
      if (scopeWhere) conditions.push(scopeWhere);
    }

    const where = and(...conditions);

    const [users, countResult] = await Promise.all([
      this.db.query.sysUser.findMany({
        where,
        limit: pageSize,
        offset,
        columns: {
          id: true,
          username: true,
          nickname: true,
          email: true,
          phone: true,
          gender: true,
          avatar: true,
          deptId: true,
          status: true,
          remark: true,
          createdAt: true,
          updatedAt: true,
        },
      }),
      this.db.select({ total: count() }).from(sysUser).where(where),
    ]);

    // 角色批量查一次再按 userId 分组。
    // 原实现是 users.map(async user => 查一次 sysUserRole)，10 条数据就是 10 次往返。
    const userIds = users.map((user) => user.id);
    const allUserRoles = userIds.length
      ? await this.db.query.sysUserRole.findMany({
          where: inArray(sysUserRole.userId, userIds),
          with: { role: true },
        })
      : [];

    const rolesByUser = new Map<
      string,
      { id: string; name: string | null; code: string | null }[]
    >();
    for (const userRole of allUserRoles) {
      if (!userRole.role || !userRole.userId) continue;
      const list = rolesByUser.get(userRole.userId) ?? [];
      list.push({
        id: userRole.role.id,
        name: userRole.role.name,
        code: userRole.role.code,
      });
      rolesByUser.set(userRole.userId, list);
    }

    // 部门名批量补一次，同样避免每行查一次
    const deptIds = [
      ...new Set(users.map((user) => user.deptId).filter(Boolean)),
    ] as string[];
    const deptRows = deptIds.length
      ? await this.db
          .select({ id: sysDept.id, name: sysDept.name })
          .from(sysDept)
          .where(inArray(sysDept.id, deptIds))
      : [];
    const deptNameById = new Map(deptRows.map((d) => [d.id, d.name]));

    const usersWithRoles = users.map((user) => ({
      ...user,
      deptName: user.deptId ? (deptNameById.get(user.deptId) ?? null) : null,
      roles: rolesByUser.get(user.id) ?? [],
    }));

    return {
      list: usersWithRoles,
      total: Number(countResult[0]?.total ?? 0),
      page,
      pageSize,
    };
  }

  async findOne(id: string) {
    const user = await this.db.query.sysUser.findFirst({
      where: and(eq(sysUser.id, id), isNull(sysUser.deletedAt)),
      columns: {
        id: true,
        username: true,
        nickname: true,
        email: true,
        phone: true,
        gender: true,
        avatar: true,
        deptId: true,
        status: true,
        remark: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    if (!user) {
      throw new NotFoundException('用户不存在');
    }

    const userRoles = await this.db.query.sysUserRole.findMany({
      where: eq(sysUserRole.userId, user.id),
      with: { role: true },
    });

    return {
      ...user,
      roles: userRoles
        .map((ur) =>
          ur.role
            ? { id: ur.role.id, name: ur.role.name, code: ur.role.code }
            : null,
        )
        .filter(Boolean),
    };
  }

  async create(dto: CreateUserDto) {
    const existing = await this.db.query.sysUser.findFirst({
      where: eq(sysUser.username, dto.username),
    });
    if (existing) {
      throw new ConflictException('用户名已存在');
    }

    const [user] = await this.db
      .insert(sysUser)
      .values({
        username: dto.username,
        password: hashSync(dto.password, 10),
        nickname: dto.nickname,
        email: dto.email,
        phone: dto.phone,
        gender: dto.gender,
        // 没选部门就落到默认部门：宁可挂在总部，也不要造出一个「无部门账号」，
        // 那种账号在「本部门/本部门及以下」的数据范围里会看不到任何数据
        deptId: dto.deptId ?? (await this.defaultDept.tryGetId()),
        status: dto.status ?? 0,
        remark: dto.remark,
      })
      .returning({
        id: sysUser.id,
        username: sysUser.username,
        nickname: sysUser.nickname,
        email: sysUser.email,
        phone: sysUser.phone,
        gender: sysUser.gender,
        avatar: sysUser.avatar,
        deptId: sysUser.deptId,
        status: sysUser.status,
        remark: sysUser.remark,
        createdAt: sysUser.createdAt,
        updatedAt: sysUser.updatedAt,
      });

    return user;
  }

  async update(id: string, dto: UpdateUserDto) {
    const user = await this.db.query.sysUser.findFirst({
      where: and(eq(sysUser.id, id), isNull(sysUser.deletedAt)),
    });
    if (!user) {
      throw new NotFoundException('用户不存在');
    }

    const updateData: Record<string, unknown> = {};
    if (dto.username !== undefined) updateData.username = dto.username;
    if (dto.nickname !== undefined) updateData.nickname = dto.nickname;
    if (dto.email !== undefined) updateData.email = dto.email;
    if (dto.phone !== undefined) updateData.phone = dto.phone;
    if (dto.gender !== undefined) updateData.gender = dto.gender;
    if (dto.avatar !== undefined) updateData.avatar = dto.avatar;
    if (dto.deptId !== undefined) updateData.deptId = dto.deptId;
    if (dto.status !== undefined) updateData.status = dto.status;
    if (dto.remark !== undefined) updateData.remark = dto.remark;

    if (Object.keys(updateData).length === 0) {
      return this.findOne(id);
    }

    const [updated] = await this.db
      .update(sysUser)
      .set(updateData)
      .where(eq(sysUser.id, id))
      .returning({
        id: sysUser.id,
        username: sysUser.username,
        nickname: sysUser.nickname,
        email: sysUser.email,
        phone: sysUser.phone,
        gender: sysUser.gender,
        avatar: sysUser.avatar,
        deptId: sysUser.deptId,
        status: sysUser.status,
        remark: sysUser.remark,
        createdAt: sysUser.createdAt,
        updatedAt: sysUser.updatedAt,
      });

    return updated;
  }

  async remove(id: string) {
    const user = await this.db.query.sysUser.findFirst({
      where: and(eq(sysUser.id, id), isNull(sysUser.deletedAt)),
    });
    if (!user) {
      throw new NotFoundException('用户不存在');
    }

    if (user.username === 'admin') {
      throw new ForbiddenException('超级管理员不允许删除');
    }

    // 软删除
    await this.db
      .update(sysUser)
      .set({ deletedAt: new Date() })
      .where(eq(sysUser.id, id));
  }

  async resetPassword(id: string, dto: ResetPasswordDto) {
    const user = await this.db.query.sysUser.findFirst({
      where: and(eq(sysUser.id, id), isNull(sysUser.deletedAt)),
    });
    if (!user) {
      throw new NotFoundException('用户不存在');
    }

    await this.db
      .update(sysUser)
      .set({ password: hashSync(dto.newPassword, 10) })
      .where(eq(sysUser.id, id));
  }

  async updatePassword(id: string, oldPassword: string, newPassword: string) {
    const user = await this.db.query.sysUser.findFirst({
      where: and(eq(sysUser.id, id), isNull(sysUser.deletedAt)),
    });
    if (!user || !user.password || !compareSync(oldPassword, user.password)) {
      throw new BadRequestException('旧密码错误');
    }

    await this.db
      .update(sysUser)
      .set({ password: hashSync(newPassword, 10) })
      .where(eq(sysUser.id, id));
  }

  async assignRoles(userId: string, roleIds: string[]) {
    const user = await this.db.query.sysUser.findFirst({
      where: and(eq(sysUser.id, userId), isNull(sysUser.deletedAt)),
    });
    if (!user) {
      throw new NotFoundException('用户不存在');
    }

    // 先删除旧的关联
    await this.db.delete(sysUserRole).where(eq(sysUserRole.userId, userId));

    // 再批量插入新的关联
    if (roleIds.length > 0) {
      await this.db
        .insert(sysUserRole)
        .values(roleIds.map((roleId) => ({ userId, roleId })));
    }

    // 查询分配的角色名称
    let roleNames = '无';
    if (roleIds.length > 0) {
      const assignedRoles = await this.db
        .select({ name: sysRole.name })
        .from(sysRole)
        .where(and(isNull(sysRole.deletedAt), inArray(sysRole.id, roleIds)));
      roleNames = assignedRoles.map((r) => r.name).join('、') || '无';
    }

    // 发送角色变更站内信
    this.eventService.emitNotification({
      type: 'role_change',
      title: '角色变更通知',
      content: `您的角色已变更为：${roleNames}`,
      link: '/profile',
      payload: { roleIds },
      priority: 1,
      receiverIds: [userId],
    });

    return this.findOne(userId);
  }
}
