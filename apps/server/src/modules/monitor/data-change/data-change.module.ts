import { Module } from '@nestjs/common';
import { DatabaseModule } from '../../../database/database.module';
import { DataChangeService } from './data-change.service';
import { DataChangeController } from './data-change.controller';

@Module({
  imports: [DatabaseModule],
  controllers: [DataChangeController],
  providers: [DataChangeService],
  exports: [DataChangeService],
})
export class DataChangeModule {}
