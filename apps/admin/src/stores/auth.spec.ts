import { describe, it, expect, beforeEach } from 'vitest';
import {
  useAuthStore,
  saveRememberedUsername,
  getRememberedUsername,
  clearRememberedUsername,
} from './auth';
import type { UserInfo } from '../types/api';

const USER: UserInfo = {
  id: 'u1',
  username: 'admin',
  nickname: '管理员',
} as any;

function resetStore() {
  useAuthStore.setState({
    accessToken: null,
    refreshToken: null,
    user: null,
  });
}

describe('useAuthStore', () => {
  beforeEach(() => {
    resetStore();
    localStorage.clear();
  });

  describe('初始状态', () => {
    it('未认证', () => {
      expect(useAuthStore.getState().accessToken).toBeNull();
      expect(useAuthStore.getState().refreshToken).toBeNull();
      expect(useAuthStore.getState().user).toBeNull();
      expect(useAuthStore.getState().isAuthenticated()).toBe(false);
    });
  });

  describe('setTokens / setUser', () => {
    it('setTokens 应同时写入 access/refresh token', () => {
      useAuthStore.getState().setTokens('access-1', 'refresh-1');

      const s = useAuthStore.getState();
      expect(s.accessToken).toBe('access-1');
      expect(s.refreshToken).toBe('refresh-1');
      expect(s.isAuthenticated()).toBe(true);
    });

    it('setUser 应写入用户信息', () => {
      useAuthStore.getState().setUser(USER);
      expect(useAuthStore.getState().user).toEqual(USER);
    });
  });

  describe('clearAuth', () => {
    it('应清空所有认证状态', () => {
      useAuthStore.getState().setTokens('a', 'r');
      useAuthStore.getState().setUser(USER);

      useAuthStore.getState().clearAuth();

      const s = useAuthStore.getState();
      expect(s.accessToken).toBeNull();
      expect(s.refreshToken).toBeNull();
      expect(s.user).toBeNull();
      expect(s.isAuthenticated()).toBe(false);
    });
  });

  describe('isAuthenticated', () => {
    it('仅 accessToken 存在时为 true', () => {
      useAuthStore.getState().setTokens('a', 'r');
      expect(useAuthStore.getState().isAuthenticated()).toBe(true);
    });
  });

  describe('持久化（partialize）', () => {
    it('token 应写入 localStorage（user 不持久化）', () => {
      useAuthStore.getState().setTokens('a', 'r');
      useAuthStore.getState().setUser(USER);

      const raw = localStorage.getItem('auth-storage');
      expect(raw).toBeTruthy();
      const parsed = JSON.parse(raw!);
      const state = parsed.state ?? parsed;
      expect(state.accessToken).toBe('a');
      expect(state.refreshToken).toBe('r');
      // partialize 仅保留 token
      expect(state.user).toBeUndefined();
    });
  });
});

describe('记住用户名 helper', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('无记录时返回 null', () => {
    expect(getRememberedUsername()).toBeNull();
  });

  it('保存后能读回用户名', () => {
    saveRememberedUsername('alice');
    expect(getRememberedUsername()).toBe('alice');
  });

  it('不保存任何密码字段', () => {
    saveRememberedUsername('alice');

    expect(localStorage.getItem('remember_username')).toBe('alice');
    // 旧实现会把 {username, password} 明文 JSON 存进 remember_password
    expect(localStorage.getItem('remember_password')).toBeNull();
    expect(Object.keys(localStorage).some((k) => k.includes('password'))).toBe(
      false,
    );
    expect(JSON.stringify(localStorage)).not.toContain('secret');
  });

  it('清除后返回 null', () => {
    saveRememberedUsername('alice');
    clearRememberedUsername();
    expect(getRememberedUsername()).toBeNull();
  });
});
