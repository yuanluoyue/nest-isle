import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { PlanService } from './plan.service';
import { CreatePlanDto } from './dto/create-plan.dto';
import { UpdatePlanDto } from './dto/update-plan.dto';
import { QueryPlanDto } from './dto/query-plan.dto';
import { JwtAuthGuard } from '../../../core/auth/jwt-auth.guard';
import { RequirePermission } from '../../../core/auth/permissions.decorator';
import { OperateLog } from '../../../common/decorator/operate-log.decorator';

/**
 * 套餐后台管理。
 *
 * 和公开的 `GET /billing/plans` 分开：那个接口返回给定价页，只出上架套餐、
 * 不分页、不做权限校验。混在一个 controller 里很容易有人顺手把公开接口
 * 改成带过滤参数，最后定价页把下架套餐也列出来了。
 */
@ApiTags('套餐管理')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('billing/admin/plans')
export class PlanController {
  constructor(private readonly planService: PlanService) {}

  @Get()
  @ApiOperation({ summary: '套餐列表（含下架，带生效订阅数）' })
  @RequirePermission('billing:plan:list')
  findAll(@Query() query: QueryPlanDto) {
    return this.planService.findAll(query);
  }

  @Get(':id')
  @ApiOperation({ summary: '套餐详情' })
  @RequirePermission('billing:plan:list')
  findOne(@Param('id') id: string) {
    return this.planService.findOne(id);
  }

  @Post()
  @ApiOperation({ summary: '新建套餐' })
  @OperateLog({ module: '套餐管理', action: '新增套餐' })
  @RequirePermission('billing:plan:create')
  create(@Body() dto: CreatePlanDto) {
    return this.planService.create(dto);
  }

  @Put(':id')
  @ApiOperation({ summary: '编辑套餐（code 不可改）' })
  @OperateLog({ module: '套餐管理', action: '编辑套餐' })
  @RequirePermission('billing:plan:update')
  update(@Param('id') id: string, @Body() dto: UpdatePlanDto) {
    return this.planService.update(id, dto);
  }

  @Delete('seed')
  @ApiOperation({
    summary: '清理 seed 写入的演示套餐（有订阅/订单的会跳过并返回原因）',
  })
  @OperateLog({ module: '套餐管理', action: '清理演示套餐' })
  @RequirePermission('billing:plan:delete')
  clearSeedData() {
    return this.planService.clearSeedData();
  }

  @Delete(':id')
  @ApiOperation({ summary: '删除套餐（有订单引用时拒绝，请改为下架）' })
  @OperateLog({ module: '套餐管理', action: '删除套餐' })
  @RequirePermission('billing:plan:delete')
  remove(@Param('id') id: string) {
    return this.planService.remove(id);
  }
}
