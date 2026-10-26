import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  Req,
  Res,
  UseGuards,
  BadRequestException,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiBearerAuth,
  ApiConsumes,
  ApiBody,
} from '@nestjs/swagger';
import { UserService } from './user.service';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { QueryUserDto } from './dto/query-user.dto';
import { ResetPasswordDto } from './dto/password.dto';
import { AssignRoleDto } from './dto/assign-role.dto';
import { BatchIdsDto, BatchStatusDto } from './dto/batch.dto';
import { JwtAuthGuard } from '../../../core/auth/jwt-auth.guard';
import { RequirePermission } from '../../../core/auth/permissions.decorator';
import { CurrentUser } from '../../../core/auth/current-user.decorator';
import { OperateLog } from '../../../common/decorator/operate-log.decorator';

/** 下载文件用到的 Fastify 原生字段，避免 ESLint 解析 FastifyReply 类型 */
interface FileReply {
  header(name: string, value: string): void;
  send(payload: Buffer): void;
}

interface MultipartRequest {
  file(): Promise<
    | {
        filename: string;
        mimetype: string;
        toBuffer(): Promise<Buffer>;
      }
    | undefined
  >;
}

const XLSX_MIME =
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

@ApiTags('用户管理')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('system/user')
export class UserController {
  constructor(private readonly userService: UserService) {}

  @Get()
  @ApiOperation({ summary: '获取用户列表（受数据权限限制）' })
  @RequirePermission('system:user:list')
  findAll(
    @Query() query: QueryUserDto,
    @CurrentUser('id') currentUserId: string,
  ) {
    return this.userService.findAll(query, currentUserId);
  }

  /**
   * 导出。必须注册在 `:id` 之前，否则 /system/user/export 会被
   * 当成 id=export 命中详情接口。
   */
  @Get('export')
  @ApiOperation({ summary: '导出用户（xlsx）' })
  @OperateLog({ module: '用户管理', action: '导出' })
  @RequirePermission('system:user:export')
  async export(
    @Query() query: QueryUserDto,
    @CurrentUser('id') currentUserId: string,
    @Res() res: FileReply,
  ) {
    const buffer = await this.userService.exportUsers(query, currentUserId);
    const stamp = new Date().toISOString().slice(0, 10);
    res.header('Content-Type', XLSX_MIME);
    res.header(
      'Content-Disposition',
      `attachment; filename="users-${stamp}.xlsx"; filename*=UTF-8''${encodeURIComponent(
        `用户-${stamp}.xlsx`,
      )}`,
    );
    res.send(buffer);
  }

  @Get('import-template')
  @ApiOperation({ summary: '下载导入模板' })
  @RequirePermission('system:user:import')
  async importTemplate(@Res() res: FileReply) {
    const buffer = await this.userService.buildImportTemplate();
    res.header('Content-Type', XLSX_MIME);
    res.header(
      'Content-Disposition',
      `attachment; filename="user-import-template.xlsx"; filename*=UTF-8''${encodeURIComponent(
        '用户导入模板.xlsx',
      )}`,
    );
    res.send(buffer);
  }

  @Post('import')
  @ApiOperation({ summary: '导入用户（xlsx，逐行返回失败原因）' })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: { file: { type: 'string', format: 'binary' } },
    },
  })
  @OperateLog({ module: '用户管理', action: '导入' })
  @RequirePermission('system:user:import')
  async import(@Req() req: MultipartRequest, @Query('dryRun') dryRun?: string) {
    const data = await req.file();
    if (!data) throw new BadRequestException('请选择要导入的文件');
    if (!data.filename.toLowerCase().endsWith('.xlsx')) {
      throw new BadRequestException('只支持 .xlsx 格式');
    }

    const buffer = await data.toBuffer();
    // dryRun 只校验不写库：先让用户看清哪些行会失败，比导到一半
    // 发现一半失败、再手工清理要省事
    const isDryRun = dryRun === '1' || dryRun === 'true';
    return this.userService.importUsers(buffer, { dryRun: isDryRun });
  }

  @Delete('batch')
  @ApiOperation({ summary: '批量删除用户' })
  @OperateLog({ module: '用户管理', action: '批量删除' })
  @RequirePermission('system:user:delete')
  batchRemove(
    @Body() dto: BatchIdsDto,
    @CurrentUser('id') currentUserId: string,
  ) {
    return this.userService.batchRemove(dto.ids, currentUserId);
  }

  @Put('batch/status')
  @ApiOperation({ summary: '批量启用/停用' })
  @OperateLog({ module: '用户管理', action: '批量改状态' })
  @RequirePermission('system:user:update')
  batchStatus(@Body() dto: BatchStatusDto) {
    return this.userService.batchUpdateStatus(dto.ids, dto.status);
  }

  @Get(':id')
  @ApiOperation({ summary: '获取用户详情' })
  @RequirePermission('system:user:list')
  findOne(@Param('id') id: string) {
    return this.userService.findOne(id);
  }

  @Post()
  @ApiOperation({ summary: '创建用户' })
  @OperateLog({ module: '用户管理', action: '新增' })
  @RequirePermission('system:user:create')
  create(@Body() dto: CreateUserDto) {
    return this.userService.create(dto);
  }

  @Put(':id')
  @ApiOperation({ summary: '更新用户' })
  @OperateLog({ module: '用户管理', action: '编辑' })
  @RequirePermission('system:user:update')
  update(@Param('id') id: string, @Body() dto: UpdateUserDto) {
    return this.userService.update(id, dto);
  }

  @Delete(':id')
  @ApiOperation({ summary: '删除用户' })
  @OperateLog({ module: '用户管理', action: '删除' })
  @RequirePermission('system:user:delete')
  remove(@Param('id') id: string) {
    return this.userService.remove(id);
  }

  @Put(':id/reset-password')
  @ApiOperation({ summary: '重置用户密码（强制下次登录改密并踢下线）' })
  @OperateLog({ module: '用户管理', action: '重置密码' })
  @RequirePermission('system:user:reset-password')
  resetPassword(@Param('id') id: string, @Body() dto: ResetPasswordDto) {
    return this.userService.resetPassword(id, dto);
  }

  @Put(':id/roles')
  @ApiOperation({ summary: '分配用户角色' })
  @OperateLog({ module: '用户管理', action: '分配角色' })
  @RequirePermission('system:user:assign')
  assignRoles(@Param('id') id: string, @Body() dto: AssignRoleDto) {
    return this.userService.assignRoles(id, dto.roleIds);
  }

  @Post(':id/unlock')
  @ApiOperation({ summary: '解除登录锁定' })
  @OperateLog({ module: '用户管理', action: '解除锁定' })
  @RequirePermission('system:user:update')
  unlock(@Param('id') id: string) {
    return this.userService.unlockLogin(id);
  }
}
