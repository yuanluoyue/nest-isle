import { theme as antdAlgorithm } from 'antd';
import type { ThemeConfig } from 'antd';

/**
 * 管理后台设计令牌（唯一事实源）。
 *
 * 对齐 autumnwater 的 console-kit 口径：
 * - antd 只覆盖颜色，尺寸/圆角/紧凑度全部沿用 antd 默认；
 * - 自绘外壳与登录页通过 CSS 变量取色，明暗主题同源；
 * - antdTheme 喂给 ConfigProvider，cssVars 挂到根节点，两者同一份 spec。
 */
export type ThemeMode = 'light' | 'dark';

export interface ThemeSpec {
  readonly primary: string;
  readonly primaryHover: string;
  readonly primarySoft: string;
  readonly onPrimary: string;
  readonly text: string;
  readonly textSecondary: string;
  readonly textTertiary: string;
  readonly border: string;
  readonly borderLight: string;
  readonly fill: string;
  readonly bg: string;
  readonly surface: string;
  readonly surface2: string;
  readonly success: string;
  readonly successSoft: string;
  readonly warning: string;
  readonly warningSoft: string;
  readonly danger: string;
  readonly dangerSoft: string;
  readonly siderActiveBg: string;
  readonly siderActiveText: string;
  readonly headerBg: string;
  readonly headerBorder: string;
  readonly radius: string;
  readonly shadow: string;
}

const FONT_FAMILY = `-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial,
'Noto Sans', 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', sans-serif,
'Apple Color Emoji', 'Segoe UI Emoji', 'Segoe UI Symbol'`;

const LIGHT: ThemeSpec = {
  primary: '#2E7D52',
  primaryHover: '#256A44',
  primarySoft: '#E8F4ED',
  onPrimary: '#FFFFFF',
  text: '#1F2925',
  textSecondary: '#4E5D57',
  textTertiary: '#7A8A83',
  border: '#E2EBE7',
  borderLight: '#EEF4F1',
  fill: '#F2F7F4',
  bg: '#F6FAF8',
  surface: '#FFFFFF',
  surface2: '#FAFDFB',
  success: '#3D9970',
  successSoft: '#E8F6EF',
  warning: '#D9A441',
  warningSoft: '#FBF3E2',
  danger: '#D15B47',
  dangerSoft: '#FBEAE6',
  siderActiveBg: '#E8F4ED',
  siderActiveText: '#256A44',
  headerBg: '#FFFFFF',
  headerBorder: '#E2EBE7',
  radius: '6px',
  shadow:
    '0 1px 2px rgba(31, 41, 37, 0.04), 0 16px 36px -18px rgba(31, 41, 37, 0.18)',
};

const DARK: ThemeSpec = {
  ...LIGHT,
  primary: '#2E7D52',
  primaryHover: '#3B8F63',
  primarySoft: 'rgba(46, 125, 82, 0.22)',
  text: 'rgba(255, 255, 255, 0.85)',
  textSecondary: 'rgba(255, 255, 255, 0.65)',
  textTertiary: 'rgba(255, 255, 255, 0.45)',
  border: '#303030',
  borderLight: '#262626',
  fill: 'rgba(255, 255, 255, 0.08)',
  bg: '#141414',
  surface: '#1F1F1F',
  surface2: '#262626',
  success: '#49AA19',
  successSoft: 'rgba(73, 170, 25, 0.16)',
  warning: '#D89614',
  warningSoft: 'rgba(216, 150, 20, 0.16)',
  danger: '#DC4446',
  dangerSoft: 'rgba(220, 68, 70, 0.16)',
  siderActiveBg: 'rgba(46, 125, 82, 0.22)',
  siderActiveText: '#5FBF8F',
  headerBg: '#141414',
  headerBorder: '#303030',
  shadow:
    '0 1px 2px rgba(0, 0, 0, 0.32), 0 16px 36px -18px rgba(0, 0, 0, 0.6)',
};

/** 与主题无关的结构令牌：间距、字号、控件高度。 */
const STRUCTURE_VARS = {
  '--content-gap': '14px',
  '--section-gap': '12px',
  '--space-1': '4px',
  '--space-2': '8px',
  '--space-3': '12px',
  '--space-4': '16px',
  '--space-5': '20px',
  '--type-title': '20px',
  '--type-section': '15px',
  '--type-body': '14px',
  '--type-small': '12px',
  '--control-height-sm': '24px',
  '--control-height-lg': '40px',
  '--radius-sm': '6px',
  '--radius-md': '8px',
} as const;

const cssVars = (t: ThemeSpec): Readonly<Record<string, string>> => ({
  ...STRUCTURE_VARS,
  '--bg': t.bg,
  '--surface': t.surface,
  '--surface-2': t.surface2,
  '--border': t.border,
  '--border-light': t.borderLight,
  '--fill': t.fill,
  '--text': t.text,
  '--text-muted': t.textSecondary,
  '--text-faint': t.textTertiary,
  '--primary': t.primary,
  '--primary-hover': t.primaryHover,
  '--primary-soft': t.primarySoft,
  '--on-primary': t.onPrimary,
  '--success': t.success,
  '--success-soft': t.successSoft,
  '--warn': t.warning,
  '--warn-soft': t.warningSoft,
  '--danger': t.danger,
  '--danger-soft': t.dangerSoft,
  '--radius': t.radius,
  '--shadow': t.shadow,
  '--sider-bg': t.surface,
  '--sider-active-bg': t.siderActiveBg,
  '--sider-active-text': t.siderActiveText,
  '--sider-border': t.border,
  '--sider-hover-bg': t.fill,
  '--header-bg': t.headerBg,
  '--header-border': t.headerBorder,
  '--font-family': FONT_FAMILY,
  '--sider-width': '200px',
  '--sider-collapsed-width': '64px',
  '--header-height': '60px',
});

const antdTheme = (mode: ThemeMode): ThemeConfig => ({
  ...(mode === 'dark' ? { algorithm: antdAlgorithm.darkAlgorithm } : {}),
  token: {
    colorPrimary: '#2E7D52',
    colorInfo: '#64A6BD',
    colorSuccess: '#3D9970',
    colorWarning: '#E6B86C',
    colorError: '#D15B47',
    ...(mode === 'light'
      ? {
          colorTextBase: '#1F2925',
          colorBgLayout: '#F6FAF8',
          colorBorder: '#E2EBE7',
        }
      : {}),
  },
});

export interface ConsoleTheme {
  readonly spec: ThemeSpec;
  readonly antd: ThemeConfig;
  readonly cssVars: Readonly<Record<string, string>>;
}

export const themeOf = (mode: ThemeMode): ConsoleTheme => {
  const spec = mode === 'dark' ? DARK : LIGHT;
  return { spec, antd: antdTheme(mode), cssVars: cssVars(spec) };
};
