import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  Length,
} from 'class-validator';

export class CreateOrderDto {
  @ApiProperty({ description: '套餐 code', example: 'pro' })
  @IsString()
  @IsNotEmpty()
  planCode: string;

  @ApiProperty({ description: '计费周期', enum: ['month', 'year'] })
  @IsIn(['month', 'year'])
  billingCycle: 'month' | 'year';

  @ApiPropertyOptional({ description: '推广码，用于归属分销佣金' })
  @IsString()
  @IsOptional()
  @Length(4, 32)
  affiliateCode?: string;
}
