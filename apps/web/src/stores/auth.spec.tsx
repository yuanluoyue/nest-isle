import { describe, it, expect, beforeEach } from 'vitest';
import { useAuthStore, useIsAuthed } from './auth';
import type { AuthResult, User } from '@/lib/api';

const USER: User = {
  id: 'u1',
  username: 'alice',
  nickname: 'Alice',
};

function resetStore() {
  useAuthStore.setState({
    accessToken: null,
    refreshToken: null,
    user: null,
  });
}

describe('web useAuthStore', () => {
  beforeEach(() => {
    resetStore();
  });

  it('初始状态为未登录', () => {
    const state = useAuthStore.getState();
    expect(state.accessToken).toBeNull();
    expect(state.refreshToken).toBeNull();
    expect(state.user).toBeNull();
  });

  it('setSession 写入令牌与用户信息', () => {
    const result: AuthResult = {
      accessToken: 'access-1',
      refreshToken: 'refresh-1',
      user: USER,
    };

    useAuthStore.getState().setSession(result);

    expect(useAuthStore.getState()).toMatchObject(result);
  });

  it('setTokens 只更新令牌，setUser 只更新用户', () => {
    useAuthStore.getState().setTokens('a1', 'r1');
    expect(useAuthStore.getState()).toMatchObject({
      accessToken: 'a1',
      refreshToken: 'r1',
      user: null,
    });

    useAuthStore.getState().setUser(USER);
    expect(useAuthStore.getState().user).toEqual(USER);
  });

  it('clear 清空所有登录态', () => {
    useAuthStore.getState().setSession({
      accessToken: 'a1',
      refreshToken: 'r1',
      user: USER,
    });

    useAuthStore.getState().clear();

    expect(useAuthStore.getState()).toMatchObject({
      accessToken: null,
      refreshToken: null,
      user: null,
    });
  });

  it('setTokens 后 useIsAuthed 依赖的 accessToken 非空', () => {
    expect(useAuthStore.getState().accessToken).toBeNull();

    useAuthStore.getState().setTokens('a1', 'r1');
    expect(Boolean(useAuthStore.getState().accessToken)).toBe(true);
    expect(typeof useIsAuthed).toBe('function');
  });
});
