import { create } from 'zustand';
import http from '@/lib/api';
import { BRAND } from '@/lib/config';

/** 组织信息（与后端公开接口 /system/tenant/profile 对齐，只含展示字段） */
export interface TenantProfile {
  id: string | null;
  code: string;
  name: string;
  logo: string | null;
  brandColor: string | null;
  contactName?: string | null;
  contactPhone?: string | null;
  contactEmail?: string | null;
  remark?: string | null;
  mode: 'single' | 'multi';
}

interface TenantState {
  profile: TenantProfile | null;
  loaded: boolean;
  fetch: () => Promise<void>;
  setProfile: (profile: TenantProfile | null) => void;
}

/**
 * C 端展示组织信息：后台改组织名称/Logo 后不用重新发版即可生效。
 * 接口不可用（未迁移/离线）时静默回退到构建期品牌配置。
 */
export const useTenantStore = create<TenantState>()((set, get) => ({
  profile: null,
  loaded: false,

  fetch: async () => {
    if (get().loaded) return;
    try {
      const profile = await http.get<never, TenantProfile>(
        '/system/tenant/profile',
      );
      set({ profile, loaded: true });
      if (profile.name && typeof document !== 'undefined') {
        document.title = `${profile.name} — ${BRAND.tagline}`;
      }
    } catch {
      set({ loaded: true });
    }
  },

  setProfile: (profile) => set({ profile }),
}));

/** 组织展示名：优先后端组织信息，兜底构建期品牌名 */
export function getOrgName(profile: TenantProfile | null): string {
  return profile?.name || BRAND.name;
}
