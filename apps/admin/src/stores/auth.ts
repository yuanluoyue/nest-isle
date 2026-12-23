import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { UserInfo } from '../types/api';

interface AuthState {
  accessToken: string | null;
  refreshToken: string | null;
  user: UserInfo | null;

  setTokens: (accessToken: string, refreshToken: string) => void;
  setUser: (user: UserInfo) => void;
  clearAuth: () => void;
  isAuthenticated: () => boolean;
}

const REMEMBER_USERNAME_KEY = 'remember_username';

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      accessToken: null,
      refreshToken: null,
      user: null,

      setTokens: (accessToken, refreshToken) =>
        set({ accessToken, refreshToken }),

      setUser: (user) => set({ user }),

      clearAuth: () =>
        set({ accessToken: null, refreshToken: null, user: null }),

      isAuthenticated: () => !!get().accessToken,
    }),
    {
      name: 'auth-storage',
      partialize: (state) => ({
        accessToken: state.accessToken,
        refreshToken: state.refreshToken,
      }),
    },
  ),
);

/**
 * 只记住用户名。
 *
 * 旧实现把密码明文写进 localStorage（键名 remember_password），
 * 任何一次 XSS 或共享电脑都能直接拿到密码，而且用户改密码后依然留在本地。
 * "记住登录"应该由 refreshToken 承担，不该复用一个密码。
 */
export function saveRememberedUsername(username: string): void {
  localStorage.setItem(REMEMBER_USERNAME_KEY, username);
}

export function getRememberedUsername(): string | null {
  return localStorage.getItem(REMEMBER_USERNAME_KEY);
}

export function clearRememberedUsername(): void {
  localStorage.removeItem(REMEMBER_USERNAME_KEY);
}

// 多标签页同步：一个标签页登录 / 刷新 / 退出后，其它标签页内存里的 token 跟着更新，
// 避免旧标签页拿着过期 token 触发 401，把新登录态清掉。
if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
  window.addEventListener('storage', (event) => {
    if (event.key !== 'auth-storage') return;
    try {
      const parsed = JSON.parse(event.newValue ?? 'null') as {
        state?: { accessToken?: string | null; refreshToken?: string | null };
      } | null;
      useAuthStore.setState({
        accessToken: parsed?.state?.accessToken ?? null,
        refreshToken: parsed?.state?.refreshToken ?? null,
      });
    } catch {
      // 损坏的存储数据直接忽略
    }
  });
}
