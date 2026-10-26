import { ApiProperty } from '@nestjs/swagger';
import { IsString, Length } from 'class-validator';

export class VerifyEmailDto {
  @ApiProperty({ description: '邮件里的 6 位验证码', example: '048291' })
  @IsString()
  @Length(6, 6)
  code: string;
}
