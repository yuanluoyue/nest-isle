import axios, {
  type AxiosInstance,
  type AxiosResponse,
  type InternalAxiosRequestConfig,
} from 'axios';
import type { ApiEnvelope } from './types';

interface RetriableConfig extends InternalAxiosRequestConfig {
  _retry?: boolean;
}

interface Waiter {
  resolve: (token: string) => void;
  reject: (error: Error) => void;
}

/**
 * 公开认证接口的 401/403 表示凭证或参数错误（如密码错误、注册未开放），
 * 不是会话过期，不能触发刷新令牌或跳转登录/403，否则登录页会整页刷新。
 */
const PUBLIC_AUTH_PATTERN =
  /\/auth\/(login|register|refresh|captcha|password\/forgot|password\/reset|email\/verify)/;

function isPublicAuthRequest(url?: string): boolean {
  return !!url && PUBLIC_AUTH_PATTERN.test(url);
}

export interface ApiHttpClientOptions {
  baseURL?: string;
  timeout?: number;
  getAccessToken: () => string | null;
  getRefreshToken: () => string | null;
  setTokens: (accessToken: string, refreshToken: string) => void;
  clearAuth: () => void;
  /** 401 且刷新失败（或没有 refreshToken）时回调，通常用于跳转登录页 */
  onAuthExpired?: () => void;
  /** 403 时回调，管理后台可跳转 /403 */
  onForbidden?: () => void;
  /** 下载类接口：responseType=blob 时不解包统一响应 */
  passThroughBlob?: boolean;
  authExpiredMessage?: string;
}

/**
 * 前端统一的 HTTP 客户端：
 *   - 请求自动携带 Bearer token
 *   - 解包 { code, message, data, time } 统一响应
 *   - 401 时用 refreshToken 换新令牌并重放原请求（并发请求排队等待）
 *   - 刷新失败清空登录态并回调
 *
 * admin 与 web 只在 token 存储、过期跳转策略上不同，由 options 注入。
 */
export function createApiHttpClient(
  options: ApiHttpClientOptions,
): AxiosInstance {
  const baseURL = options.baseURL ?? '/api/v1';
  const http = axios.create({
    baseURL,
    timeout: options.timeout ?? 15_000,
  });

  let refreshing = false;
  let waiters: Waiter[] = [];

  http.interceptors.request.use((config: InternalAxiosRequestConfig) => {
    const token = options.getAccessToken();
    if (token) config.headers.Authorization = `Bearer ${token}`;
    return config;
  });

  http.interceptors.response.use(
    (response: AxiosResponse) => {
      if (options.passThroughBlob && response.config.responseType === 'blob') {
        return response as unknown as never;
      }
      const payload = response.data as unknown;
      if (
        payload &&
        typeof payload === 'object' &&
        'code' in (payload as Record<string, unknown>)
      ) {
        const envelope = payload as ApiEnvelope<unknown>;
        if (envelope.code !== 200) {
          throw new Error(envelope.message || '请求失败');
        }
        return envelope.data as never;
      }
      return payload as never;
    },
    async (error) => {
      const original = error.config as RetriableConfig | undefined;
      const status = error.response?.status;
      const expiredMessage =
        options.authExpiredMessage ?? '登录已过期，请重新登录';
      const skipAuthHandling = isPublicAuthRequest(original?.url);

      /** 这次失败请求当时带的 accessToken，用来判断其它标签页是否已经换了新 token */
      const headerValue =
        original?.headers?.Authorization ??
        (typeof original?.headers?.get === 'function'
          ? original.headers.get('Authorization')
          : undefined);
      const sentToken =
        typeof headerValue === 'string'
          ? headerValue.replace(/^Bearer\s+/i, '')
          : null;

      if (status === 401 && original && !original._retry && !skipAuthHandling) {
        const refreshToken = options.getRefreshToken();
        if (!refreshToken) {
          const latestToken = options.getAccessToken();
          if (latestToken && latestToken !== sentToken) {
            // 其它标签页已登录/刷新过，用新 token 重放，不要把新登录态清掉
            original.headers.Authorization = `Bearer ${latestToken}`;
            return http(original);
          }
          options.clearAuth();
          options.onAuthExpired?.();
          return Promise.reject(new Error(expiredMessage));
        }

        if (refreshing) {
          return new Promise((resolve, reject) => {
            waiters.push({
              resolve: (token: string) => {
                original.headers.Authorization = `Bearer ${token}`;
                resolve(http(original));
              },
              reject,
            });
          });
        }

        original._retry = true;
        refreshing = true;
        try {
          const { data } = await axios.post<
            ApiEnvelope<{ accessToken: string; refreshToken: string }>
          >(`${baseURL}/auth/refresh`, { refreshToken });
          const tokens = data.data;
          options.setTokens(tokens.accessToken, tokens.refreshToken);
          waiters.forEach((waiter) => waiter.resolve(tokens.accessToken));
          waiters = [];
          original.headers.Authorization = `Bearer ${tokens.accessToken}`;
          return http(original);
        } catch {
          const latestToken = options.getAccessToken();
          if (latestToken && latestToken !== sentToken) {
            // 其它标签页已经刷新/重新登录，直接用新 token 重放，避免互相把登录态清掉
            waiters.forEach((waiter) => waiter.resolve(latestToken));
            waiters = [];
            original.headers.Authorization = `Bearer ${latestToken}`;
            return http(original);
          }
          waiters.forEach((waiter) => waiter.reject(new Error(expiredMessage)));
          waiters = [];
          options.clearAuth();
          options.onAuthExpired?.();
          return Promise.reject(new Error(expiredMessage));
        } finally {
          refreshing = false;
        }
      }

      if (status === 403 && !skipAuthHandling) options.onForbidden?.();

      const message =
        error.response?.data?.message ?? error.message ?? '网络异常，请稍后重试';
      return Promise.reject(new Error(message));
    },
  );

  return http;
}
