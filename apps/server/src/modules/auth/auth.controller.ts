import {
  Controller,
  Post,
  Get,
  Put,
  Body,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiBearerAuth,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { AuthenticatedRequest } from '../../types/auth-request';
import { AuthService } from './auth.service';
import { CaptchaService } from './captcha.service';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';
import { RefreshTokenDto } from './dto/refresh-token.dto';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { JwtAuthGuard } from '../../core/auth/jwt-auth.guard';
import { CurrentUser } from '../../core/auth/current-user.decorator';
import { Public } from '../../core/auth/public.decorator';

/** 登录/注册这类可被爆破的接口，单独收紧到 10 次/分钟 */
const AUTH_THROTTLE = { default: { limit: 10, ttl: 60_000 } };

@ApiTags('认证')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly captchaService: CaptchaService,
  ) {}

  @Get('captcha')
  @Public()
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @ApiOperation({ summary: '获取验证码' })
  getCaptcha() {
    return this.captchaService.generate();
  }

  @Post('login')
  @Public()
  @Throttle(AUTH_THROTTLE)
  @ApiOperation({ summary: '用户登录（验证码可选，建议生产开启 AUTH_REQUIRE_CAPTCHA）' })
  login(@Body() dto: LoginDto, @Req() req: AuthenticatedRequest) {
    return this.authService.login(dto, this.requestContext(req));
  }

  @Post('register')
  @Public()
  @Throttle(AUTH_THROTTLE)
  @ApiOperation({ summary: 'C 端自助注册' })
  register(@Body() dto: RegisterDto, @Req() req: AuthenticatedRequest) {
    return this.authService.register(dto, this.requestContext(req));
  }

  @Post('logout')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: '用户登出' })
  logout(@CurrentUser() user: { id: string; sid: string }) {
    return this.authService.logout(user.sid);
  }

  @Get('profile')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: '获取当前用户信息' })
  @ApiUnauthorizedResponse({ description: '未授权' })
  profile(@CurrentUser() user: { id: string }) {
    return this.authService.profile(user.id);
  }

  @Put('profile')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: '修改当前用户信息' })
  updateProfile(
    @CurrentUser() user: { id: string },
    @Body() dto: UpdateProfileDto,
  ) {
    return this.authService.updateProfile(user.id, dto);
  }

  @Get('menus')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: '获取当前用户菜单树' })
  getUserMenus(@CurrentUser() user: { id: string }) {
    return this.authService.getUserMenus(user.id);
  }

  @Post('refresh')
  @Public()
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @ApiOperation({ summary: '刷新令牌' })
  refresh(@Body() dto: RefreshTokenDto) {
    return this.authService.refresh(dto.refreshToken);
  }

  private requestContext(req: AuthenticatedRequest) {
    const headerValue = req.headers?.['user-agent'];
    return {
      ip: req.ip ?? null,
      userAgent: Array.isArray(headerValue)
        ? (headerValue[0] ?? null)
        : (headerValue ?? null),
    };
  }
}

