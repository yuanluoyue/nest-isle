import { Body, Controller, Get, Put, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { TenantService } from '../../../core/tenant/tenant.service';
import { UpdateTenantDto } from './dto/update-tenant.dto';
import { JwtAuthGuard } from '../../../core/auth/jwt-auth.guard';
import { Public } from '../../../core/auth/public.decorator';
import { RequirePermission } from '../../../core/auth/permissions.decorator';
import { OperateLog } from '../../../common/decorator/operate-log.decorator';

@ApiTags('组织信息')
@Controller('system/tenant')
export class TenantController {
  constructor(private readonly tenantService: TenantService) {}

  /**
   * 公开接口：登录页在未登录时也要显示正确的品牌名。
   * 只返回展示用字段，不包含任何敏感信息。
   */
  @Public()
  @Get('profile')
  @ApiOperation({ summary: '获取当前组织信息（公开）' })
  profile() {
    return this.tenantService.current();
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Put('profile')
  @ApiOperation({ summary: '更新组织信息' })
  @OperateLog({ module: '组织信息', action: '编辑' })
  @RequirePermission('system:tenant:update')
  update(@Body() dto: UpdateTenantDto) {
    return this.tenantService.update(dto);
  }
}
