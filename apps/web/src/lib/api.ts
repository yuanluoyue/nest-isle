import axios, { type AxiosInstance, type InternalAxiosRequestConfig } from 'axios';
import { useAuthStore } from '@/stores/auth';

interface ApiEnvelope<T> {
  code: number;
  message: string;
  data: T;
  time: string;
}

export interface User {
  id: string;
  username: string;
  nickname?: string | null;
  email?: string | null;
  avatar?: string | null;
}

export interface AuthResult {
  accessToken: string;
  refreshToken: string;
  user: User;
}

const http: AxiosInstance = axios.create({
  baseURL: '/api/v1',
  timeout: 15_000,
});

http.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  const token = useAuthStore.getState().accessToken;
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

let refreshing = false;
let waiters: Array<(token: string) => void> = [];

http.interceptors.response.use(
  (response) => {
    const envelope = response.data as ApiEnvelope<unknown>;
    if (envelope && typeof envelope === 'object' && 'code' in envelope) {
      if (envelope.code !== 200) throw new Error(envelope.message || '请求失败');
      return envelope.data as never;
    }
    return response.data as never;
  },
  async (error) => {
    const original = error.config as InternalAxiosRequestConfig & {
      _retry?: boolean;
    };
    const status = error.response?.status;

    if (status === 401 && !original?._retry) {
      const refreshToken = useAuthStore.getState().refreshToken;
      if (!refreshToken) {
        useAuthStore.getState().clear();
        return Promise.reject(new Error('登录已过期，请重新登录'));
      }

      if (refreshing) {
        return new Promise((resolve) => {
          waiters.push((token: string) => {
            original.headers.Authorization = `Bearer ${token}`;
            resolve(http(original));
          });
        });
      }

      original._retry = true;
      refreshing = true;
      try {
        const { data } = await axios.post<ApiEnvelope<AuthResult>>(
          '/api/v1/auth/refresh',
          { refreshToken },
        );
        const tokens = data.data;
        useAuthStore.getState().setTokens(tokens.accessToken, tokens.refreshToken);
        waiters.forEach((fn) => fn(tokens.accessToken));
        waiters = [];
        original.headers.Authorization = `Bearer ${tokens.accessToken}`;
        return http(original);
      } catch {
        useAuthStore.getState().clear();
        return Promise.reject(new Error('登录已过期，请重新登录'));
      } finally {
        refreshing = false;
      }
    }

    const message =
      error.response?.data?.message ?? error.message ?? '网络异常，请稍后重试';
    return Promise.reject(new Error(message));
  },
);

export const api = {
  getCaptcha: () =>
    http.get<never, { captchaId: string; svg: string }>('/auth/captcha'),

  login: (payload: { username: string; password: string }) =>
    http.post<never, AuthResult>('/auth/login', payload),

  register: (payload: {
    username: string;
    password: string;
    email?: string;
    nickname?: string;
  }) => http.post<never, AuthResult>('/auth/register', payload),

  logout: () => http.post<never, void>('/auth/logout'),

  profile: () => http.get<never, User>('/auth/profile'),

  updateProfile: (payload: Partial<Pick<User, 'nickname' | 'email'>>) =>
    http.put<never, User>('/auth/profile', payload),
};

export default http;
