import { describe, it, expect, beforeEach, vi } from 'vitest';

const { getTenantProfile } = vi.hoisted(() => ({
  getTenantProfile: vi.fn(),
}));

vi.mock('../api/tenant', () => ({ getTenantProfile }));

import { useTenantStore, getBrandName } from './tenant';
import type { TenantProfile } from '../types/api';

describe('useTenantStore', () => {
  beforeEach(() => {
    useTenantStore.setState({ profile: null, loaded: false });
    getTenantProfile.mockReset();
  });

  it('fetch 成功时写入组织信息并标记已加载', async () => {
    const profile = { name: 'Acme', code: 'acme' } as TenantProfile;
    getTenantProfile.mockResolvedValue(profile);

    await useTenantStore.getState().fetch();

    expect(useTenantStore.getState()).toMatchObject({
      profile,
      loaded: true,
    });
  });

  it('已加载后不重复请求', async () => {
    getTenantProfile.mockResolvedValue({ name: 'Acme' } as TenantProfile);
    await useTenantStore.getState().fetch();

    await useTenantStore.getState().fetch();

    expect(getTenantProfile).toHaveBeenCalledTimes(1);
  });

  it('接口失败时静默兜底并标记已加载', async () => {
    getTenantProfile.mockRejectedValue(new Error('network'));

    await expect(useTenantStore.getState().fetch()).resolves.toBeUndefined();
    expect(useTenantStore.getState()).toMatchObject({
      profile: null,
      loaded: true,
    });
  });

  it('setProfile 更新组织信息', () => {
    const profile = { name: 'New', code: 'new' } as TenantProfile;

    useTenantStore.getState().setProfile(profile);

    expect(useTenantStore.getState().profile).toBe(profile);
  });
});

describe('getBrandName', () => {
  it('优先使用组织名称', () => {
    expect(getBrandName({ name: 'Acme' } as TenantProfile)).toBe('Acme');
  });

  it('组织名称为空时回退到构建期变量或默认 Admin', () => {
    expect(getBrandName(null)).toBe(import.meta.env.VITE_APP_NAME || 'Admin');
    expect(getBrandName({ name: '' } as TenantProfile)).toBe(
      import.meta.env.VITE_APP_NAME || 'Admin',
    );
  });
});
