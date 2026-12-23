import { create } from 'zustand';
import { getTenantProfile } from '../api/tenant';
import type { TenantProfile } from '../types/api';
import { ADMIN_BRAND_IDENTITY } from '../brand.identity';

interface TenantState {
  profile: TenantProfile | null;
  loaded: boolean;
  /** 拉取一次即可，失败静默（组织信息只影响展示，不能阻断页面） */
  fetch: () => Promise<void>;
  setProfile: (profile: TenantProfile) => void;
}

export const useTenantStore = create<TenantState>()((set, get) => ({
  profile: null,
  loaded: false,

  fetch: async () => {
    if (get().loaded) return;
    try {
      const profile = await getTenantProfile();
      set({ profile, loaded: true });
    } catch {
      // 接口不可用（未登录/未迁移）时用默认名称兜底，不重试也不报错
      set({ loaded: true });
    }
  },

  setProfile: (profile) => set({ profile }),
}));

/** 侧边栏/登录页用的展示名，兜底到构建期变量与项目身份默认值 */
export function getBrandName(profile: TenantProfile | null): string {
  return (
    profile?.name ||
    import.meta.env.VITE_APP_NAME ||
    ADMIN_BRAND_IDENTITY.name
  );
}
