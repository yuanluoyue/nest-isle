import { createApiHttpClient } from '@nest-isle/shared';
import { useAuthStore } from '../stores/auth';

const request = createApiHttpClient({
  baseURL: '/api/v1',
  timeout: 10_000,
  getAccessToken: () => useAuthStore.getState().accessToken,
  getRefreshToken: () => useAuthStore.getState().refreshToken,
  setTokens: (accessToken, refreshToken) =>
    useAuthStore.getState().setTokens(accessToken, refreshToken),
  clearAuth: () => useAuthStore.getState().clearAuth(),
  // 文件下载走二进制：不解包统一响应，否则 xlsx 的 ArrayBuffer 会被当成非法响应
  passThroughBlob: true,
  onAuthExpired: () => {
    if (typeof window !== 'undefined') window.location.href = '/login';
  },
  onForbidden: () => {
    if (typeof window !== 'undefined') window.location.href = '/403';
  },
});

export default request;
