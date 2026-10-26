import { Module } from '@nestjs/common';
import { UserModule } from './user/user.module';
import { RoleModule } from './role/role.module';
import { MenuModule } from './menu/menu.module';
import { DictModule } from './dict/dict.module';
import { ConfigFeatureModule } from './config/config.module';
import { NoticeModule } from './notice/notice.module';

/**
 * 说明：dept / post 只保留了数据库表，没有 controller / service，
 * 属于「半成品功能」，已从模块树移除。需要组织架构时再按 user 模块的写法补齐。
 */
@Module({
  imports: [
    UserModule,
    RoleModule,
    MenuModule,
    DictModule,
    ConfigFeatureModule,
    NoticeModule,
  ],
})
export class SystemModule {}
