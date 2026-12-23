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
import { PermissionService } from '../../../core/auth/permission.service';
import { DefaultDeptService } from '../dept/default-dept.service';
import { EventService } from '../../../core/event/event.service';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { QueryUserDto } from './dto/query-user.dto';
import { ResetPasswordDto } from './dto/password.dto';
import { hashSync } from 'bcryptjs';
import {
  ChangeLogService,
  type FieldMeta,
} from '../../../core/audit/change-log.service';
import { LoginAttemptService } from '../../../core/auth/login-attempt.service';
import { SessionService } from '../../monitor/session/session.service';
import { validatePassword } from '../../../common/security/password-policy';
import {
  buildWorkbook,
  parseWorkbook,
  type ExcelColumn,
} from '../../../common/excel/excel.util';

/** 记账时比较的字段，带中文标签 */
const USER_CHANGE_FIELDS: FieldMeta[] = [
  { key: 'username', label: '用户名' },
  { key: 'nickname', label: '昵称' },
  { key: 'email', label: '邮箱' },
  { key: 'phone', label: '手机号' },
  { key: 'gender', label: '性别' },
  { key: 'deptId', label: '部门' },
  { key: 'status', label: '状态' },
  { key: 'remark', label: '备注' },
];

export interface SkipReason {
  id: string;
  label?: string;
  reason: string;
}

export interface ImportRowError {
  row: number;
  message: string;
}

export interface ImportResult {
  total: number;
  created: number;
  failed: number;
  errors: ImportRowError[];
  /** 试运行：只校验不落库 */
  dryRun: boolean;
}

const GENDER_TEXT: Record<number, string> = { 1: '男', 2: '女', 0: '未知' };

const USER_EXPORT_COLUMNS: ExcelColumn<Record<string, unknown>>[] = [
  { key: 'username', header: '用户名', width: 18 },
  { key: 'nickname', header: '昵称', width: 16 },
  { key: 'email', header: '邮箱', width: 26 },
  { key: 'phone', header: '手机号', width: 16 },
  {
    key: 'gender',
    header: '性别',
    width: 8,
    transform: (row) => GENDER_TEXT[Number(row.gender) || 0] ?? '未知',
  },
  { key: 'deptName', header: '部门', width: 18 },
  {
    key: 'status',
    header: '状态',
    width: 10,
    transform: (row) => (Number(row.status) === 1 ? '停用' : '正常'),
  },
  { key: 'remark', header: '备注', width: 30 },
  {
    key: 'createdAt',
    header: '创建时间',
    width: 22,
    transform: (row) => {
      if (row.createdAt instanceof Date) {
        return row.createdAt.toLocaleString('zh-CN');
      }
      return typeof row.createdAt === 'string' ? row.createdAt : '';
    },
  },
];

/** 导入模板的列，表头文字必须和 importUsers 里读取的 key 一致 */
const USER_IMPORT_COLUMNS: ExcelColumn<Record<string, unknown>>[] = [
  { key: 'username', header: '用户名', width: 18 },
  { key: 'nickname', header: '昵称', width: 16 },
  { key: 'email', header: '邮箱', width: 26 },
  { key: 'phone', header: '手机号', width: 16 },
  { key: 'gender', header: '性别', width: 8 },
  { key: 'deptName', header: '部门', width: 18 },
  { key: 'status', header: '状态', width: 10 },
  { key: 'remark', header: '备注', width: 30 },
  { key: 'password', header: '密码', width: 18 },
];

@Injectable()
export class UserService {
  constructor(
    private databaseService: DatabaseService,
    private eventService: EventService,
    private dataScope: DataScopeService,
    private defaultDept: DefaultDeptService,
    private changeLog: ChangeLogService,
    private loginAttempt: LoginAttemptService,
    private sessionService: SessionService,
    private permissionService: PermissionService,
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
        // 管理员设的初始密码只该用来登录一次，登录后强制改
        mustChangePassword: 1,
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

    await this.changeLog.record({
      tableName: 'sys_user',
      recordId: user.id,
      recordLabel: user.username,
      action: 'create',
      after: { ...dto, password: '***' },
      fields: USER_CHANGE_FIELDS,
      remark: '后台新建用户',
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

    // 只记变化过的字段，且不含密码（update 不处理密码）
    await this.changeLog.record({
      tableName: 'sys_user',
      recordId: id,
      recordLabel: updated.username,
      action: 'update',
      before: user,
      after: updated,
      fields: USER_CHANGE_FIELDS,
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
      .set({
        password: hashSync(dto.newPassword, 10),
        mustChangePassword: 1,
        updatedAt: new Date(),
      })
      .where(eq(sysUser.id, id));

    // 管理员改了密码，旧会话必须立刻失效：
    // 否则「账号被盗，管理员重置密码」这个动作根本救不了人
    await this.sessionService.invalidateUserSessions(id);

    await this.changeLog.record({
      tableName: 'sys_user',
      recordId: id,
      recordLabel: user.username,
      action: 'update',
      before: { password: user.password },
      after: { password: '***' },
      fields: [{ key: 'password', label: '密码' }],
      remark: '管理员重置密码，已强制下次登录改密并踢下线',
    });
  }

  // 自助改密已统一到 AuthService.changePassword（走 PUT /auth/password）。
  // 这里原来有一份重复实现，且没有任何 controller 暴露它，属于死代码。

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

    await this.permissionService.invalidateAll();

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

  // ==================== 批量操作 ====================

  /**
   * 批量删除。
   *
   * 返回「删了几个、跳过哪些」，而不是遇一个失败就整体回滚：
   * 运营勾选 20 个账号点删除，里面混了一个 admin 就全失败，等于没做。
   * 跳过原因必须回传，否则人不知道谁没删掉。
   */
  async batchRemove(ids: string[], currentUserId?: string) {
    if (!ids.length) return { deleted: 0, skipped: [] as SkipReason[] };
    if (ids.length > 100) {
      throw new BadRequestException('单次最多删除 100 条');
    }
    if (currentUserId && ids.includes(currentUserId)) {
      throw new BadRequestException('不能删除当前登录账号');
    }

    const users = await this.db.query.sysUser.findMany({
      where: and(inArray(sysUser.id, ids), isNull(sysUser.deletedAt)),
      columns: { id: true, username: true },
    });
    const found = new Map(users.map((u) => [u.id, u.username]));

    const skipped: SkipReason[] = [];
    const removable: string[] = [];
    for (const id of ids) {
      const username = found.get(id);
      if (!username) {
        skipped.push({ id, reason: '用户不存在或已删除' });
      } else if (username === 'admin') {
        skipped.push({ id, label: username, reason: '超级管理员不允许删除' });
      } else {
        removable.push(id);
      }
    }

    if (removable.length) {
      await this.db
        .update(sysUser)
        .set({ deletedAt: new Date() })
        .where(inArray(sysUser.id, removable));
    }

    return { deleted: removable.length, skipped };
  }

  /** 批量启停用。同样跳过 admin，避免一键把自己锁在门外。 */
  async batchUpdateStatus(ids: string[], status: number) {
    if (!ids.length) return { updated: 0, skipped: [] as SkipReason[] };
    if (ids.length > 200) {
      throw new BadRequestException('单次最多操作 200 条');
    }

    const users = await this.db.query.sysUser.findMany({
      where: and(inArray(sysUser.id, ids), isNull(sysUser.deletedAt)),
      columns: { id: true, username: true },
    });
    const found = new Map(users.map((u) => [u.id, u.username]));

    const skipped: SkipReason[] = [];
    const targets: string[] = [];
    for (const id of ids) {
      const username = found.get(id);
      if (!username) {
        skipped.push({ id, reason: '用户不存在或已删除' });
      } else if (username === 'admin' && status === 1) {
        skipped.push({ id, label: username, reason: '超级管理员不允许停用' });
      } else {
        targets.push(id);
      }
    }

    if (targets.length) {
      await this.db
        .update(sysUser)
        .set({ status, updatedAt: new Date() })
        .where(inArray(sysUser.id, targets));

      // 停用的账号必须立刻踢下线，否则手里的 token 还能用到过期
      if (status === 1) {
        await Promise.all(
          targets.map((id) => this.sessionService.invalidateUserSessions(id)),
        );
      }
    }

    return { updated: targets.length, skipped };
  }

  /** 解除登录锁定 */
  async unlockLogin(id: string) {
    const user = await this.db.query.sysUser.findFirst({
      where: and(eq(sysUser.id, id), isNull(sysUser.deletedAt)),
      columns: { username: true },
    });
    if (!user) throw new NotFoundException('用户不存在');

    await this.loginAttempt.unlock(user.username);
    return { unlocked: true };
  }

  // ==================== 导入导出 ====================

  /** 导出当前筛选条件下的用户（同样受数据权限限制） */
  async exportUsers(
    query: QueryUserDto,
    currentUserId?: string,
  ): Promise<Buffer> {
    const where = await this.buildListWhere(query, currentUserId);

    const users = await this.db.query.sysUser.findMany({
      where,
      orderBy: [sysUser.createdAt],
      columns: {
        username: true,
        nickname: true,
        email: true,
        phone: true,
        gender: true,
        deptId: true,
        status: true,
        remark: true,
        createdAt: true,
      },
    });

    const deptIds = [
      ...new Set(users.map((u) => u.deptId).filter(Boolean)),
    ] as string[];
    const deptRows = deptIds.length
      ? await this.db
          .select({ id: sysDept.id, name: sysDept.name })
          .from(sysDept)
          .where(inArray(sysDept.id, deptIds))
      : [];
    const deptName = new Map(deptRows.map((d) => [d.id, d.name]));

    const rows = users.map((u) => ({
      ...u,
      deptName: u.deptId ? (deptName.get(u.deptId) ?? '') : '',
    }));

    return buildWorkbook('用户', USER_EXPORT_COLUMNS, rows);
  }

  /** 导入模板：只有表头 + 一行示例 */
  async buildImportTemplate(): Promise<Buffer> {
    return buildWorkbook('用户导入模板', USER_IMPORT_COLUMNS, [
      {
        username: 'zhangsan',
        nickname: '张三',
        email: 'zhangsan@example.com',
        phone: '13800000000',
        gender: '男',
        deptName: '',
        status: '正常',
        remark: '示例行，导入前请删除',
        password: 'InitPass2026',
      },
    ]);
  }

  /**
   * 导入用户。
   *
   * 逐行处理并收集错误，不整体回滚：导 200 行只有 3 行邮箱格式错，
   * 把 197 行也退回去不合理。前端拿到逐行失败原因，改完再导一次。
   */
  async importUsers(
    buffer: Buffer,
    options: { dryRun?: boolean } = {},
  ): Promise<ImportResult> {
    const { rows } = await parseWorkbook(buffer);
    if (!rows.length) {
      throw new BadRequestException('文件里没有数据行');
    }
    if (rows.length > 1000) {
      throw new BadRequestException('单次最多导入 1000 行');
    }

    // 部门名 → id、已存在的用户名，各查一次，避免逐行查
    const deptRows = await this.db.query.sysDept.findMany({
      where: isNull(sysDept.deletedAt),
      columns: { id: true, name: true },
    });
    const deptByName = new Map(
      deptRows.filter((d) => d.name).map((d) => [d.name!, d.id]),
    );
    const fallbackDeptId = await this.defaultDept.tryGetId();

    const usernames = rows
      .map((row) => row['用户名']?.trim())
      .filter((v): v is string => Boolean(v));
    const existing = usernames.length
      ? await this.db
          .select({ username: sysUser.username })
          .from(sysUser)
          .where(
            and(
              inArray(sysUser.username, usernames),
              isNull(sysUser.deletedAt),
            ),
          )
      : [];
    const existingSet = new Set(existing.map((e) => e.username));

    const errors: ImportRowError[] = [];
    const created: string[] = [];
    const seenInFile = new Set<string>();

    for (let i = 0; i < rows.length; i++) {
      // 对用户来说行号从 2 开始（第 1 行是表头）
      const rowNo = i + 2;
      const row = rows[i];

      const username = (row['用户名'] ?? '').trim();
      const password = (row['密码'] ?? '').trim();
      const nickname = (row['昵称'] ?? '').trim();
      const email = (row['邮箱'] ?? '').trim();
      const phone = (row['手机号'] ?? '').trim();
      const genderText = (row['性别'] ?? '').trim();
      const deptName = (row['部门'] ?? '').trim();
      const statusText = (row['状态'] ?? '').trim();
      const remark = (row['备注'] ?? '').trim();

      if (!username) {
        errors.push({ row: rowNo, message: '用户名不能为空' });
        continue;
      }
      if (!/^[a-zA-Z0-9_-]{3,50}$/.test(username)) {
        errors.push({
          row: rowNo,
          message: '用户名只能包含字母、数字、下划线和短横线，长度 3~50',
        });
        continue;
      }
      if (seenInFile.has(username)) {
        errors.push({ row: rowNo, message: `用户名 ${username} 在文件里重复` });
        continue;
      }
      if (existingSet.has(username)) {
        errors.push({ row: rowNo, message: `用户名 ${username} 已存在` });
        continue;
      }
      if (!password) {
        errors.push({ row: rowNo, message: '初始密码不能为空' });
        continue;
      }
      const pwdCheck = validatePassword(password);
      if (!pwdCheck.ok) {
        errors.push({
          row: rowNo,
          message: `密码不符合要求：${pwdCheck.message}`,
        });
        continue;
      }
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        errors.push({ row: rowNo, message: '邮箱格式不正确' });
        continue;
      }

      let deptId: string | null = null;
      if (deptName) {
        deptId = deptByName.get(deptName) ?? null;
        if (!deptId) {
          errors.push({ row: rowNo, message: `部门「${deptName}」不存在` });
          continue;
        }
      }

      try {
        if (!options.dryRun) {
          await this.db.insert(sysUser).values({
            username,
            password: hashSync(password, 10),
            nickname: nickname || username,
            email: email || null,
            phone: phone || null,
            gender: genderText === '男' ? 1 : genderText === '女' ? 2 : 0,
            deptId: deptId ?? fallbackDeptId,
            status: statusText === '停用' ? 1 : 0,
            remark: remark || null,
            // 导入的初始密码同样只用于首次登录
            mustChangePassword: 1,
          });
        }
        seenInFile.add(username);
        created.push(username);
      } catch (err) {
        errors.push({
          row: rowNo,
          message: `写入失败：${(err as Error).message}`,
        });
      }
    }

    return {
      total: rows.length,
      created: created.length,
      failed: errors.length,
      errors: errors.slice(0, 100),
      dryRun: Boolean(options.dryRun),
    };
  }

  /** 列表与导出共用的 where 构造，避免两处条件漂移 */
  private async buildListWhere(query: QueryUserDto, currentUserId?: string) {
    const { username, nickname, phone, status, deptId, includeChildDept } =
      query;

    const conditions = [isNull(sysUser.deletedAt)];
    if (username) conditions.push(ilike(sysUser.username, `%${username}%`));
    if (nickname) conditions.push(ilike(sysUser.nickname, `%${nickname}%`));
    if (phone) conditions.push(ilike(sysUser.phone, `%${phone}%`));
    if (status !== undefined) conditions.push(eq(sysUser.status, status));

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

    if (currentUserId) {
      const scopeWhere = await this.dataScope.userWhere(currentUserId);
      if (scopeWhere) conditions.push(scopeWhere);
    }

    return and(...conditions);
  }
}
