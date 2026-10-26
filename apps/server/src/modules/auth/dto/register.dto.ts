import {
  IsEmail,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsSafePassword } from '../../../common/validator/is-safe-password.decorator';

export class RegisterDto {
  @ApiProperty({ description: '用户名', example: 'alice' })
  @IsString()
  @MinLength(3)
  @MaxLength(30)
  @Matches(/^[a-zA-Z0-9_-]+$/, {
    message: '用户名只能包含字母、数字、下划线和短横线',
  })
  username: string;

  @ApiProperty({
    description: '密码（至少 8 位，需同时含字母和数字）',
    example: 'Passw0rd2026',
  })
  @IsString()
  @IsSafePassword()
  @MaxLength(64)
  password: string;

  @ApiPropertyOptional({ description: '邮箱', example: 'alice@example.com' })
  @IsOptional()
  @IsEmail()
  @MaxLength(100)
  email?: string;

  @ApiPropertyOptional({ description: '昵称', example: 'Alice' })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  nickname?: string;

  @ApiPropertyOptional({ description: '推广码，用于归属分销佣金' })
  @IsOptional()
  @IsString()
  @MaxLength(32)
  affiliateCode?: string;
}
