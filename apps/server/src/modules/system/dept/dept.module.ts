import { Module } from '@nestjs/common';
import { DeptService } from './dept.service';
import { DeptController } from './dept.controller';
import { DefaultDeptService } from './default-dept.service';
import { DatabaseModule } from '../../../database/database.module';
import { AuthModule } from '../../../core/auth/auth.module';

@Module({
  imports: [DatabaseModule, AuthModule],
  controllers: [DeptController],
  providers: [DeptService, DefaultDeptService],
  exports: [DeptService, DefaultDeptService],
})
export class DeptModule {}
