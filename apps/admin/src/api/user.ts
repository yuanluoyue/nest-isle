import type { AxiosResponse } from 'axios';
import request from '../utils/request';
import type {
  UserListResult,
  UserItem,
  CreateUserParams,
  UpdateUserParams,
  QueryUserParams,
  BatchResult,
  ImportUsersResult,
} from '../types/api';

export const getUserList = (params: QueryUserParams) =>
  request.get<any, UserListResult>('/system/user', { params });

export const getUserDetail = (id: string) =>
  request.get<any, UserItem>(`/system/user/${id}`);

export const createUser = (data: CreateUserParams) =>
  request.post<any, UserItem>('/system/user', data);

export const updateUser = (id: string, data: UpdateUserParams) =>
  request.put<any, UserItem>(`/system/user/${id}`, data);

export const deleteUser = (id: string) =>
  request.delete<any, void>(`/system/user/${id}`);

export const resetPassword = (id: string, newPassword: string) =>
  request.put<any, void>(`/system/user/${id}/reset-password`, { newPassword });

export const assignUserRoles = (id: string, roleIds: string[]) =>
  request.put<any, UserItem>(`/system/user/${id}/roles`, { roleIds });

export const unlockUser = (id: string) =>
  request.post<any, { unlocked: boolean }>(`/system/user/${id}/unlock`);

// ============ 批量 ============

export const batchDeleteUsers = (ids: string[]) =>
  request.delete<any, BatchResult>('/system/user/batch', { data: { ids } });

export const batchUpdateUserStatus = (ids: string[], status: number) =>
  request.put<any, BatchResult>('/system/user/batch/status', { ids, status });

// ============ 导入导出 ============

/** 导出返回二进制，responseType=blob 时拦截器不做 JSON 解包 */
export const exportUsers = (params: QueryUserParams) =>
  request.get<any, AxiosResponse<Blob>>('/system/user/export', {
    params,
    responseType: 'blob',
  });

export const downloadImportTemplate = () =>
  request.get<any, AxiosResponse<Blob>>('/system/user/import-template', {
    responseType: 'blob',
  });

export const importUsers = (file: File, dryRun = false) => {
  const formData = new FormData();
  formData.append('file', file);
  return request.post<any, ImportUsersResult>(
    `/system/user/import${dryRun ? '?dryRun=1' : ''}`,
    formData,
  );
};
