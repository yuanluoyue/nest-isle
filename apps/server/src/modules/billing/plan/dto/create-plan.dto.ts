import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsArray,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Length,
  Matches,
  Max,
  Min,
} from 'class-validator';

export class CreatePlanDto {
  @ApiProperty({
    description: '套餐标识，全站唯一，创建后不可改',
    example: 'pro',
  })
  @IsString()
  @IsNotEmpty()
  @Length(2, 50)
  @Matches(/^[a-z0-9_-]+$/, {
    message: 'code 只能包含小写字母、数字、下划线和中划线',
  })
  code: string;

  @ApiProperty({ description: '套餐名称', example: '专业版' })
  @IsString()
  @IsNotEmpty()
  @Length(1, 100)
  name: string;

  @ApiPropertyOptional({ description: '一句话描述，展示在定价页' })
  @IsString()
  @IsOptional()
  @Length(0, 500)
  description?: string;

  @ApiPropertyOptional({
    description: '月付价格，单位「分」。0 表示免费',
    example: 3900,
  })
  @IsInt()
  @Min(0)
  @IsOptional()
  priceMonthly?: number;

  @ApiPropertyOptional({
    description: '年付价格，单位「分」',
    example: 39000,
  })
  @IsInt()
  @Min(0)
  @IsOptional()
  priceYearly?: number;

  @ApiPropertyOptional({
    description: '每周期赠送额度，0 表示不限量',
    example: 50000,
  })
  @IsInt()
  @Min(0)
  @IsOptional()
  creditsPerCycle?: number;

  @ApiPropertyOptional({ description: '最大成员数', example: 5 })
  @IsInt()
  @Min(1)
  @IsOptional()
  maxMembers?: number;

  @ApiPropertyOptional({
    description: '功能点列表，仅用于前端展示',
    type: [String],
    example: ['5 万额度/月', '邮件支持'],
  })
  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  features?: string[];

  @ApiPropertyOptional({ description: '排序，越小越前', example: 1 })
  @IsInt()
  @IsOptional()
  sort?: number;

  @ApiPropertyOptional({ description: '状态 0=上架 1=下架', example: 0 })
  @IsInt()
  @Min(0)
  @Max(1)
  @IsOptional()
  status?: number;
}
