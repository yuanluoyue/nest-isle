import { ApiProperty } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  ArrayNotEmpty,
  IsArray,
  IsIn,
  IsInt,
  IsUUID,
} from 'class-validator';

export class BatchIdsDto {
  @ApiProperty({ description: '要操作的记录 ID 列表', type: [String] })
  @IsArray()
  @ArrayNotEmpty()
  @ArrayMaxSize(200)
  @IsUUID('4', { each: true })
  ids: string[];
}

export class BatchStatusDto extends BatchIdsDto {
  @ApiProperty({ description: '目标状态 0=正常 1=停用' })
  @IsInt()
  @IsIn([0, 1])
  status: number;
}
