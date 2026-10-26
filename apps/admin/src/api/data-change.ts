import request from '../utils/request';
import type { DataChangeListResult, QueryDataChangeParams } from '../types/api';

export const getDataChangeList = (params: QueryDataChangeParams) =>
  request.get<any, DataChangeListResult>('/monitor/data-change', { params });

export const getDataChangeTimeline = (tableName: string, recordId: string) =>
  request.get<any, DataChangeListResult['list']>(
    `/monitor/data-change/timeline/${tableName}/${recordId}`,
  );
