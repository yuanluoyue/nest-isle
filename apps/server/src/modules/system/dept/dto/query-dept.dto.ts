import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsString, IsOptional, Length } from 'class-validator';

export class QueryDeptDto {
  @ApiPropertyOptional({
    description: '按名称模糊搜索；带此参数时返回平铺列表',
  })
  @IsString()
  @IsOptional()
  @Length(0, 50)
  name?: string;
}
