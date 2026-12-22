import { describe, it, expect, beforeEach } from 'vitest';
import { useSettingsStore } from './settings';

describe('useSettingsStore', () => {
  beforeEach(() => {
    useSettingsStore.setState({ themeMode: 'light', menuCollapsed: false });
  });

  it('默认浅色主题、菜单展开', () => {
    expect(useSettingsStore.getState().themeMode).toBe('light');
    expect(useSettingsStore.getState().menuCollapsed).toBe(false);
  });

  it('切换主题在 light/dark 间切换', () => {
    useSettingsStore.getState().toggleThemeMode();
    expect(useSettingsStore.getState().themeMode).toBe('dark');

    useSettingsStore.getState().toggleThemeMode();
    expect(useSettingsStore.getState().themeMode).toBe('light');
  });

  it('支持显式设置主题', () => {
    useSettingsStore.getState().setThemeMode('dark');
    expect(useSettingsStore.getState().themeMode).toBe('dark');
  });

  it('菜单折叠状态可设置与切换', () => {
    useSettingsStore.getState().setMenuCollapsed(true);
    expect(useSettingsStore.getState().menuCollapsed).toBe(true);

    useSettingsStore.getState().toggleMenuCollapsed();
    expect(useSettingsStore.getState().menuCollapsed).toBe(false);
  });
});
