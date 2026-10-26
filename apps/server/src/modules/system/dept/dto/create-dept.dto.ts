import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsString,
  IsNotEmpty,
  IsOptional,
  IsEmail,
  IsInt,
  IsUUID,
  Min,
  Max,
  Length,
} from 'class-validator';

export class CreateDeptDto {
  @ApiProperty({ description: '部门名称', example: '研发中心' })
  @IsString()
  @IsNotEmpty()
  @Length(1, 50)
  name: string;

  @ApiPropertyOptional({
    description: '部门标识（稳定不变，可选）。默认部门用 hq，供注册时挂载',
    example: 'rd',
  })
  @IsString()
  @IsOptional()
  @Length(1, 50)
  code?: string;

  @ApiPropertyOptional({ description: '上级部门 ID，不传即顶级部门' })
  @IsUUID()
  @IsOptional()
  parentId?: string;

  @ApiPropertyOptional({ description: '排序，越小越前', example: 0 })
  @IsInt()
  @IsOptional()
  sort?: number;

  @ApiPropertyOptional({ description: '负责人' })
  @IsString()
  @IsOptional()
  @Length(0, 50)
  leader?: string;

  @ApiPropertyOptional({ description: '联系电话' })
  @IsString()
  @IsOptional()
  @Length(0, 20)
  phone?: string;

  @ApiPropertyOptional({ description: '邮箱' })
  @IsEmail()
  @IsOptional()
  email?: string;

  @ApiPropertyOptional({ description: '状态 0=正常 1=停用', example: 0 })
  @IsInt()
  @IsOptional()
  @Min(0)
  @Max(1)
  status?: number;
}
