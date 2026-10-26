import { ApiPropertyOptional, PartialType, OmitType } from '@nestjs/swagger';
import { IsArray, IsInt, IsOptional, IsString, Min } from 'class-validator';
import { CreatePlanDto } from './create-plan.dto';

/**
 * code 不允许修改：它已经写进了订单、推广物料和外部的支付配置里，
 * 改一次就等于把历史账单的对账口径改掉了。
 */
export class UpdatePlanDto extends PartialType(
  OmitType(CreatePlanDto, ['code'] as const),
) {
  @ApiPropertyOptional({
    description: '功能点列表，传空数组表示清空',
    type: [String],
  })
  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  features?: string[];

  @ApiPropertyOptional({ description: '状态 0=上架 1=下架' })
  @IsInt()
  @Min(0)
  @IsOptional()
  status?: number;
}
