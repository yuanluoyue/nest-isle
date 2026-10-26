import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsInt, IsOptional, IsString, Length, Min } from 'class-validator';
import { Type } from 'class-transformer';

export class QueryPlanDto {
  @ApiPropertyOptional({ description: '页码', default: 1 })
  @IsInt()
  @Min(1)
  @Type(() => Number)
  @IsOptional()
  page?: number = 1;

  @ApiPropertyOptional({ description: '每页数量', default: 10 })
  @IsInt()
  @Min(1)
  @Type(() => Number)
  @IsOptional()
  pageSize?: number = 10;

  @ApiPropertyOptional({ description: '按名称或标识模糊搜索' })
  @IsString()
  @IsOptional()
  @Length(0, 100)
  keyword?: string;

  @ApiPropertyOptional({ description: '状态 0=上架 1=下架，不传为全部' })
  @IsInt()
  @Type(() => Number)
  @IsOptional()
  status?: number;
}
