import request from '../utils/request';
import type {
  DeptListResult,
  DeptItem,
  CreateDeptParams,
  UpdateDeptParams,
  QueryDeptParams,
  DeleteDeptResult,
} from '../types/api';

export const getDeptTree = (params?: QueryDeptParams) =>
  request.get<any, DeptListResult>('/system/dept', { params });

export const getDeptDetail = (id: string) =>
  request.get<any, DeptItem>(`/system/dept/${id}`);

export const createDept = (data: CreateDeptParams) =>
  request.post<any, DeptItem>('/system/dept', data);

export const updateDept = (id: string, data: UpdateDeptParams) =>
  request.put<any, DeptItem>(`/system/dept/${id}`, data);

export const deleteDept = (id: string) =>
  request.delete<any, DeleteDeptResult>(`/system/dept/${id}`);
