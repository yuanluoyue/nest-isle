import { ApiProperty } from '@nestjs/swagger';
import { IsString, IsNotEmpty } from 'class-validator';
import { IsSafePassword } from '../../../../common/validator/is-safe-password.decorator';

export class ResetPasswordDto {
  @ApiProperty({ description: '新密码', example: 'ResetPass2026' })
  @IsString()
  @IsNotEmpty()
  @IsSafePassword()
  newPassword: string;
}

export class UpdatePasswordDto {
  @ApiProperty({ description: '旧密码' })
  @IsString()
  @IsNotEmpty()
  oldPassword: string;

  @ApiProperty({ description: '新密码', example: 'ChangePass2026' })
  @IsString()
  @IsNotEmpty()
  @IsSafePassword()
  newPassword: string;
}
