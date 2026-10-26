import request from '../utils/request';
import type { TenantProfile, UpdateTenantParams } from '../types/api';

/**
 * 组织信息。
 * GET 是公开接口（登录页未登录时也要显示品牌名），
 * 所以这里不能依赖登录态，失败时由调用方兜底。
 */
export const getTenantProfile = () =>
  request.get<any, TenantProfile>('/system/tenant/profile');

export const updateTenantProfile = (data: UpdateTenantParams) =>
  request.put<any, TenantProfile>('/system/tenant/profile', data);
