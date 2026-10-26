import { Global, Module } from '@nestjs/common';
import { DatabaseModule } from '../../database/database.module';
import { ChangeLogService } from './change-log.service';

/**
 * 数据变更账本。做成全局模块：任何业务模块的 update 都可能要记账，
 * 逐个 import 只会让新模块忘记接。
 */
@Global()
@Module({
  imports: [DatabaseModule],
  providers: [ChangeLogService],
  exports: [ChangeLogService],
})
export class AuditModule {}
