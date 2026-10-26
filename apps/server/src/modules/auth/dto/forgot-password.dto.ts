import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsNotEmpty } from 'class-validator';

export class ForgotPasswordDto {
  @ApiProperty({ description: '注册时使用的邮箱', example: 'user@example.com' })
  @IsEmail()
  @IsNotEmpty()
  email: string;
}
