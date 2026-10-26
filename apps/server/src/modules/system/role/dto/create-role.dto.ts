import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsString,
  IsNotEmpty,
  IsOptional,
  IsInt,
  IsArray,
  IsUUID,
  Min,
  Max,
  Length,
} from 'class-validator';

export class CreateRoleDto {
  @ApiProperty({ description: '角色名称', example: '普通用户' })
  @IsString()
  @IsNotEmpty()
  @Length(2, 50)
  name: string;

  @ApiProperty({ description: '角色编码', example: 'user' })
  @IsString()
  @IsNotEmpty()
  @Length(2, 50)
  code: string;

  @ApiPropertyOptional({ description: '排序', example: 0 })
  @IsInt()
  @IsOptional()
  @Min(0)
  sort?: number;

  @ApiPropertyOptional({ description: '状态 0=正常 1=禁用', example: 0 })
  @IsInt()
  @IsOptional()
  @Min(0)
  @Max(1)
  status?: number;

  @ApiPropertyOptional({
    description:
      '数据范围 1=全部 2=自定义部门 3=本部门 4=本部门及以下 5=仅本人',
    example: 1,
  })
  @IsInt()
  @IsOptional()
  @Min(1)
  @Max(5)
  dataScope?: number;

  @ApiPropertyOptional({
    description: '自定义数据范围下的部门 ID（仅 dataScope=2 时生效）',
    type: [String],
  })
  @IsArray()
  @IsUUID('4', { each: true })
  @IsOptional()
  deptIds?: string[];

  @ApiPropertyOptional({ description: '备注' })
  @IsString()
  @IsOptional()
  @Length(0, 500)
  remark?: string;
}
