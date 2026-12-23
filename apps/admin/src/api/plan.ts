import request from '../utils/request';
import type {
  PlanItem,
  PlanListResult,
  PlanDetail,
  CreatePlanParams,
  UpdatePlanParams,
  QueryPlanParams,
  ClearSeedPlanResult,
} from '../types/api';

export const getPlanList = (params: QueryPlanParams) =>
  request.get<any, PlanListResult>('/billing/admin/plans', { params });

export const getPlanDetail = (id: string) =>
  request.get<any, PlanDetail>(`/billing/admin/plans/${id}`);

export const createPlan = (data: CreatePlanParams) =>
  request.post<any, PlanItem>('/billing/admin/plans', data);

export const updatePlan = (id: string, data: UpdatePlanParams) =>
  request.put<any, PlanItem>(`/billing/admin/plans/${id}`, data);

export const deletePlan = (id: string) =>
  request.delete<any, { deleted: boolean }>(`/billing/admin/plans/${id}`);

export const clearSeedPlans = () =>
  request.delete<any, ClearSeedPlanResult>('/billing/admin/plans/seed');
