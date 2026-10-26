import { ApiProperty } from '@nestjs/swagger';
import { IsString, IsNotEmpty, Length, MinLength } from 'class-validator';

export class ResetPasswordDto {
  @ApiProperty({ description: '邮件里的重置 token' })
  @IsString()
  @IsNotEmpty()
  token: string;

  @ApiProperty({ description: '新密码，至少 8 位', example: 'new-pass-2026' })
  @IsString()
  @MinLength(8)
  @Length(8, 50)
  password: string;
}
