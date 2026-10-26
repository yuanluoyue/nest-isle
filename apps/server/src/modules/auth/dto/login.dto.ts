import { IsString, IsNotEmpty, IsOptional } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class LoginDto {
  @ApiProperty({ description: '用户名', example: 'admin' })
  @IsString()
  @IsNotEmpty()
  username: string;

  @ApiProperty({ description: '密码', example: '123456' })
  @IsString()
  @IsNotEmpty()
  password: string;

  /**
   * 验证码可选：
   * - 后台管理端始终传，服务端就会校验；
   * - C 端登录不传，靠 /auth/login 的严格限流兜底；
   * - AUTH_REQUIRE_CAPTCHA=true 时强制要求，全站必须传。
   */
  @ApiPropertyOptional({ description: '验证码ID（可选）' })
  @IsOptional()
  @IsString()
  captchaId?: string;

  @ApiPropertyOptional({ description: '验证码（可选）' })
  @IsOptional()
  @IsString()
  captchaCode?: string;
}
