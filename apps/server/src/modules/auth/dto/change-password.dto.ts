import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString } from 'class-validator';
import { IsSafePassword } from '../../../common/validator/is-safe-password.decorator';

export class ChangePasswordDto {
  @ApiProperty({ description: '当前密码' })
  @IsString()
  @IsNotEmpty()
  oldPassword: string;

  @ApiProperty({
    description: '新密码，至少 8 位且需同时含字母和数字',
    example: 'NewPass2026',
  })
  @IsString()
  @IsSafePassword()
  newPassword: string;
}
