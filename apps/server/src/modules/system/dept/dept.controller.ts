import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { DeptService } from './dept.service';
import { CreateDeptDto } from './dto/create-dept.dto';
import { UpdateDeptDto } from './dto/update-dept.dto';
import { QueryDeptDto } from './dto/query-dept.dto';
import { JwtAuthGuard } from '../../../core/auth/jwt-auth.guard';
import { RequirePermission } from '../../../core/auth/permissions.decorator';
import { OperateLog } from '../../../common/decorator/operate-log.decorator';

@ApiTags('部门管理')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('system/dept')
export class DeptController {
  constructor(private readonly deptService: DeptService) {}

  @Get()
  @ApiOperation({ summary: '部门列表（默认树形，带 name 时平铺）' })
  @RequirePermission('system:dept:list')
  findAll(@Query() query: QueryDeptDto) {
    return this.deptService.findAll(query);
  }

  @Get(':id')
  @ApiOperation({ summary: '部门详情' })
  @RequirePermission('system:dept:list')
  findOne(@Param('id') id: string) {
    return this.deptService.findOne(id);
  }

  @Post()
  @ApiOperation({ summary: '新建部门' })
  @OperateLog({ module: '部门管理', action: '新增部门' })
  @RequirePermission('system:dept:create')
  create(@Body() dto: CreateDeptDto) {
    return this.deptService.create(dto);
  }

  @Put(':id')
  @ApiOperation({ summary: '编辑部门' })
  @OperateLog({ module: '部门管理', action: '编辑部门' })
  @RequirePermission('system:dept:update')
  update(@Param('id') id: string, @Body() dto: UpdateDeptDto) {
    return this.deptService.update(id, dto);
  }

  @Delete(':id')
  @ApiOperation({ summary: '删除部门' })
  @OperateLog({ module: '部门管理', action: '删除部门' })
  @RequirePermission('system:dept:delete')
  remove(@Param('id') id: string) {
    return this.deptService.remove(id);
  }
}
