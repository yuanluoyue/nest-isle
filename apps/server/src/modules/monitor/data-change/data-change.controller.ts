import { Controller, Get, Param, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { DataChangeService } from './data-change.service';
import { QueryDataChangeDto } from './dto/query-data-change.dto';
import { JwtAuthGuard } from '../../../core/auth/jwt-auth.guard';
import { RequirePermission } from '../../../core/auth/permissions.decorator';

@ApiTags('数据变更审计')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('monitor/data-change')
export class DataChangeController {
  constructor(private readonly dataChangeService: DataChangeService) {}

  @Get()
  @ApiOperation({ summary: '数据变更记录（字段级 before/after）' })
  @RequirePermission('monitor:data-change:list')
  findAll(@Query() query: QueryDataChangeDto) {
    return this.dataChangeService.findAll(query);
  }

  @Get('timeline/:tableName/:recordId')
  @ApiOperation({ summary: '某条记录的变更历史' })
  @RequirePermission('monitor:data-change:list')
  timeline(
    @Param('tableName') tableName: string,
    @Param('recordId') recordId: string,
  ) {
    return this.dataChangeService.timeline(tableName, recordId);
  }

  @Get(':id')
  @ApiOperation({ summary: '变更记录详情' })
  @RequirePermission('monitor:data-change:list')
  findOne(@Param('id') id: string) {
    return this.dataChangeService.findOne(id);
  }
}
