import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import axios, {
  type AxiosResponse,
  type InternalAxiosRequestConfig,
} from 'axios';
import http, { api, formatCny } from './api';
import { useAuthStore } from '@/stores/auth';

const originalAdapter = http.defaults.adapter;

function okResponse<T>(
  config: InternalAxiosRequestConfig,
  data: T,
): AxiosResponse<T> {
  return {
    data,
    status: 200,
    statusText: 'OK',
    headers: {},
    config,
  };
}

function envelope<T>(data: T) {
  return { code: 200, message: 'success', data, time: '2026-01-01T00:00:00.000Z' };
}

interface AdapterError extends Error {
  config?: InternalAxiosRequestConfig;
  response?: {
    data: unknown;
    status: number;
    statusText: string;
    headers: Record<string, never>;
    config: InternalAxiosRequestConfig;
  };
}

/** 自定义 adapter 不会走 axios 的 validateStatus，这里手动构造带 response 的错误 */
function rejectWith(
  config: InternalAxiosRequestConfig,
  status: number,
  data: unknown,
): never {
  const error = new Error(
    `Request failed with status code ${status}`,
  ) as AdapterError;
  error.config = config;
  error.response = { data, status, statusText: '', headers: {}, config };
  throw error;
}

describe('formatCny', () => {
  it('分转元：整数不带小数，非整数保留两位', () => {
    expect(formatCny(0)).toBe('0');
    expect(formatCny(3900)).toBe('39');
    expect(formatCny(3999)).toBe('39.99');
    expect(formatCny(5)).toBe('0.05');
  });
});

describe('api', () => {
  beforeEach(() => {
    useAuthStore.getState().clear();
  });

  afterEach(() => {
    http.defaults.adapter = originalAdapter;
  });

  it('请求自动携带 accessToken，并解包统一响应结构', async () => {
    useAuthStore.getState().setTokens('token-1', 'refresh-1');
    let seenAuth: unknown;
    http.defaults.adapter = async (config) => {
      seenAuth = config.headers?.Authorization;
      return okResponse(config, envelope({ id: 'u1', username: 'alice' }));
    };

    const result = await api.profile();

    expect(seenAuth).toBe('Bearer token-1');
    expect(result).toEqual({ id: 'u1', username: 'alice' });
  });

  it('未登录时不带 Authorization 头', async () => {
    let seenAuth: unknown = 'unset';
    http.defaults.adapter = async (config) => {
      seenAuth = config.headers?.Authorization;
      return okResponse(config, envelope([]));
    };

    await api.listPlans();

    expect(seenAuth).toBeUndefined();
  });

  it('业务码非 200 时按 message 抛错', async () => {
    http.defaults.adapter = async (config) =>
      okResponse(config, {
        code: 400,
        message: '参数错误',
        data: null,
        time: '',
      });

    await expect(api.profile()).rejects.toThrow('参数错误');
  });

  it('非统一包装的响应直接返回原始 data', async () => {
    http.defaults.adapter = async (config) =>
      okResponse(config, { raw: true });

    await expect(api.profile()).resolves.toEqual({ raw: true });
  });

  it('分页参数通过 params 传递', async () => {
    let seenParams: unknown;
    let seenUrl: unknown;
    http.defaults.adapter = async (config) => {
      seenParams = config.params;
      seenUrl = config.url;
      return okResponse(
        config,
        envelope({ list: [], total: 0, page: 3, pageSize: 15 }),
      );
    };

    await api.creditTransactions(3, 15);

    expect(seenUrl).toBe('/billing/credits/transactions');
    expect(seenParams).toEqual({ page: 3, pageSize: 15 });
  });

  it('401 且无 refreshToken 时清空登录态', async () => {
    useAuthStore.getState().setTokens('token-1', '');
    http.defaults.adapter = async (config) =>
      rejectWith(config, 401, { message: 'Unauthorized' });

    await expect(api.profile()).rejects.toThrow('登录已过期，请重新登录');
    expect(useAuthStore.getState().accessToken).toBeNull();
  });

  it('401 时用 refreshToken 换新令牌并重放原请求', async () => {
    useAuthStore.getState().setTokens('old-access', 'refresh-1');
    const postSpy = vi.spyOn(axios, 'post').mockResolvedValue({
      data: envelope({
        accessToken: 'new-access',
        refreshToken: 'new-refresh',
        user: { id: 'u1', username: 'alice' },
      }),
    } as unknown as AxiosResponse);

    let calls = 0;
    http.defaults.adapter = async (config) => {
      calls += 1;
      if (calls === 1) {
        rejectWith(config, 401, { message: 'Unauthorized' });
      }
      expect(config.headers?.Authorization).toBe('Bearer new-access');
      return okResponse(config, envelope({ id: 'u1', username: 'alice' }));
    };

    const result = await api.profile();

    expect(postSpy).toHaveBeenCalledWith('/api/v1/auth/refresh', {
      refreshToken: 'refresh-1',
    });
    expect(result).toEqual({ id: 'u1', username: 'alice' });
    expect(useAuthStore.getState().accessToken).toBe('new-access');
    expect(useAuthStore.getState().refreshToken).toBe('new-refresh');
    expect(calls).toBe(2);
  });

  it('刷新令牌失败时清空登录态并抛错', async () => {
    useAuthStore.getState().setTokens('old-access', 'refresh-1');
    vi.spyOn(axios, 'post').mockRejectedValue(new Error('refresh failed'));
    http.defaults.adapter = async (config) =>
      rejectWith(config, 401, { message: 'Unauthorized' });

    await expect(api.profile()).rejects.toThrow('登录已过期，请重新登录');
    expect(useAuthStore.getState().accessToken).toBeNull();
  });

  it('非 401 错误透传服务端 message', async () => {
    http.defaults.adapter = async (config) =>
      rejectWith(config, 403, { message: '没有权限' });

    await expect(api.profile()).rejects.toThrow('没有权限');
  });
});
