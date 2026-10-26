import { ApiProperty } from '@nestjs/swagger';
import { IsString, IsNotEmpty } from 'class-validator';
import { IsSafePassword } from '../../../common/validator/is-safe-password.decorator';

export class ResetPasswordDto {
  @ApiProperty({ description: '邮件里的重置 token' })
  @IsString()
  @IsNotEmpty()
  token: string;

  @ApiProperty({
    description: '新密码，至少 8 位且需同时含字母和数字',
    example: 'NewPass2026',
  })
  @IsString()
  @IsSafePassword()
  password: string;
}
