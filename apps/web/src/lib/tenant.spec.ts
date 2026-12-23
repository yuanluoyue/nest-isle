import { describe, it, expect, beforeEach, vi } from 'vitest';

const { get } = vi.hoisted(() => ({ get: vi.fn() }));

vi.mock('@/lib/api', () => ({
  default: { get },
}));

vi.mock('@/lib/config', () => ({
  BRAND: { name: 'Fallback Brand', tagline: 'tagline' },
}));

import { useTenantStore, getOrgName } from './tenant';
import type { TenantProfile } from './tenant';

describe('web tenant store', () => {
  beforeEach(() => {
    get.mockReset();
    useTenantStore.setState({ profile: null, loaded: false });
  });

  it('fetch 写入组织信息并只请求一次', async () => {
    const profile = {
      id: 't1',
      code: 'default',
      name: 'Acme',
      logo: null,
      brandColor: null,
      mode: 'single',
    } as TenantProfile;
    get.mockResolvedValue(profile);

    await useTenantStore.getState().fetch();
    await useTenantStore.getState().fetch();

    expect(get).toHaveBeenCalledTimes(1);
    expect(get).toHaveBeenCalledWith('/system/tenant/profile');
    expect(useTenantStore.getState()).toMatchObject({ profile, loaded: true });
  });

  it('接口失败时静默并标记已加载', async () => {
    get.mockRejectedValue(new Error('network'));

    await expect(useTenantStore.getState().fetch()).resolves.toBeUndefined();
    expect(useTenantStore.getState()).toMatchObject({ profile: null, loaded: true });
  });

  it('getOrgName 优先组织名称，缺失时回退品牌名', () => {
    expect(getOrgName({ name: 'Acme' } as TenantProfile)).toBe('Acme');
    expect(getOrgName(null)).toBe('Fallback Brand');
    expect(getOrgName({ name: '' } as TenantProfile)).toBe('Fallback Brand');
  });
});
