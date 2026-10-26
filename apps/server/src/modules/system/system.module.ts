import { Module } from '@nestjs/common';
import { UserModule } from './user/user.module';
import { RoleModule } from './role/role.module';
import { MenuModule } from './menu/menu.module';
import { DeptModule } from './dept/dept.module';
import { DictModule } from './dict/dict.module';
import { ConfigFeatureModule } from './config/config.module';
import { NoticeModule } from './notice/notice.module';
import { TenantFeatureModule } from './tenant/tenant.module';

/**
 * 组织架构：dept 已补齐 CRUD（数据权限依赖部门树）。
 * post（岗位）表已移除——它没有 controller / service，也没有任何引用，
 * 属于纯死代码；需要岗位功能时按 dept 的写法重加即可。
 */
@Module({
  imports: [
    UserModule,
    RoleModule,
    MenuModule,
    DeptModule,
    DictModule,
    ConfigFeatureModule,
    NoticeModule,
    TenantFeatureModule,
  ],
})
export class SystemModule {}
