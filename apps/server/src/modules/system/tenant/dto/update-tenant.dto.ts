import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEmail,
  IsOptional,
  IsString,
  Length,
  Matches,
  MaxLength,
  ValidateIf,
} from 'class-validator';

/**
 * 组织信息更新。
 * 所有字段可选，只更新传入的；传空串表示清空（name 除外，不能为空）。
 */
export class UpdateTenantDto {
  @ApiPropertyOptional({ description: '组织名称，展示在侧边栏与登录页' })
  @IsOptional()
  @IsString()
  @Length(1, 100, { message: '组织名称长度需为 1-100 个字符' })
  name?: string;

  @ApiPropertyOptional({ description: 'Logo 图片地址，留空则用名称首字母' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  logo?: string;

  @ApiPropertyOptional({ description: '品牌主色，格式 #RRGGBB' })
  @IsOptional()
  // 空串表示清空，交给 service 转 null，不参与格式校验
  @ValidateIf((o: UpdateTenantDto) => o.brandColor !== '')
  @Matches(/^#[0-9a-fA-F]{6}$/, { message: '品牌色需为 #RRGGBB 格式' })
  brandColor?: string;

  @ApiPropertyOptional({ description: '联系人' })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  contactName?: string;

  @ApiPropertyOptional({ description: '联系电话' })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  contactPhone?: string;

  @ApiPropertyOptional({ description: '联系邮箱' })
  @IsOptional()
  @ValidateIf((o: UpdateTenantDto) => o.contactEmail !== '')
  @IsEmail({}, { message: '联系邮箱格式不正确' })
  @MaxLength(100)
  contactEmail?: string;

  @ApiPropertyOptional({ description: '备注' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  remark?: string;
}
