import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsInt, IsOptional, IsString, Length, Min } from 'class-validator';
import { Type } from 'class-transformer';

export class QueryDataChangeDto {
  @ApiPropertyOptional({ description: '页码', default: 1 })
  @IsInt()
  @Min(1)
  @Type(() => Number)
  @IsOptional()
  page?: number = 1;

  @ApiPropertyOptional({ description: '每页数量', default: 20 })
  @IsInt()
  @Min(1)
  @Type(() => Number)
  @IsOptional()
  pageSize?: number = 20;

  @ApiPropertyOptional({ description: '表名，如 sys_user' })
  @IsString()
  @IsOptional()
  @Length(0, 64)
  tableName?: string;

  @ApiPropertyOptional({ description: '业务记录 ID' })
  @IsString()
  @IsOptional()
  @Length(0, 64)
  recordId?: string;

  @ApiPropertyOptional({ description: '操作人 ID' })
  @IsString()
  @IsOptional()
  operatorId?: string;

  @ApiPropertyOptional({ description: '动作 create|update|delete' })
  @IsString()
  @IsOptional()
  action?: string;
}
