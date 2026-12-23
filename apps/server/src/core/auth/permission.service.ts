import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { eq, inArray, isNull, and } from 'drizzle-orm';
import {
  sysUserRole,
  sysRoleMenu,
  sysMenu,
  sysRole,
} from '../../database/schema';
import { DatabaseService } from '../../database/database.service';
import { CacheService } from '../cache/cache.service';

const PERMISSION_CACHE_PREFIX = 'perm:user:';
export const PERMISSION_CACHE_VERSION_KEY = 'perm:version';
/** 权限缓存 TTL（秒）。角色/菜单变更会立即换版本号，这里的 TTL 只用于兜底回收旧 key */
const PERMISSION_CACHE_TTL_SECONDS = 300;

/**
 * 权限缓存全量失效：换一个随机版本号，旧 key 自然不再命中，等 TTL 过期回收。
 * 相比 KEYS/SCAN 删除，失效是 O(1)，也不会阻塞 Redis。
 */
export async function invalidatePermissionCache(
  cacheService: CacheService,
): Promise<void> {
  await cacheService.set(PERMISSION_CACHE_VERSION_KEY, randomUUID());
}

@Injectable()
export class PermissionService {
  constructor(
    private databaseService: DatabaseService,
    private cacheService: CacheService,
  ) {}

  private get db() {
    return this.databaseService.db;
  }

  /**
   * 获取用户所有权限标识集合。
   * 结果缓存在 Redis，避免每个请求都查三张表；角色/菜单/用户角色变更时整体失效。
   */
  async getPermissions(userId: string): Promise<string[]> {
    const version =
      (await this.cacheService.get(PERMISSION_CACHE_VERSION_KEY)) ?? '0';
    const cacheKey = `${PERMISSION_CACHE_PREFIX}${version}:${userId}`;

    const cached = await this.cacheService.get(cacheKey);
    if (cached !== null) {
      try {
        const parsed: unknown = JSON.parse(cached);
        if (
          Array.isArray(parsed) &&
          parsed.every((item) => typeof item === 'string')
        ) {
          return parsed;
        }
      } catch {
        // 缓存内容损坏时按未命中处理，下面重新查库并覆盖
      }
    }

    const permissions = await this.queryPermissions(userId);
    await this.cacheService.set(
      cacheKey,
      JSON.stringify(permissions),
      PERMISSION_CACHE_TTL_SECONDS,
    );
    return permissions;
  }

  async invalidateAll(): Promise<void> {
    await invalidatePermissionCache(this.cacheService);
  }

  private async queryPermissions(userId: string): Promise<string[]> {
    const userRoles = await this.db.query.sysUserRole.findMany({
      where: eq(sysUserRole.userId, userId),
    });
    const roleIds = userRoles
      .map((ur) => ur.roleId)
      .filter(Boolean) as string[];

    if (roleIds.length === 0) {
      return [];
    }

    // 停用或已删除的角色不再授予权限
    const activeRoles = await this.db.query.sysRole.findMany({
      where: and(
        inArray(sysRole.id, roleIds),
        isNull(sysRole.deletedAt),
        eq(sysRole.status, 0),
      ),
      columns: { id: true },
    });
    const activeRoleIds = activeRoles.map((role) => role.id);

    if (activeRoleIds.length === 0) {
      return [];
    }

    const roleMenus = await this.db.query.sysRoleMenu.findMany({
      where: inArray(sysRoleMenu.roleId, activeRoleIds),
    });
    const menuIds = [...new Set(roleMenus.map((rm) => rm.menuId))].filter(
      Boolean,
    ) as string[];

    if (menuIds.length === 0) {
      return [];
    }

    const menus = await this.db.query.sysMenu.findMany({
      where: and(
        inArray(sysMenu.id, menuIds),
        isNull(sysMenu.deletedAt),
        eq(sysMenu.status, 0),
      ),
      columns: {
        permission: true,
      },
    });

    return menus.map((m) => m.permission).filter((p): p is string => !!p);
  }
}
