import { describe, it, expect, beforeEach } from 'vitest';
import { useMenuStore } from './menu';
import type { MenuItem } from '../types/api';

const MENU = { id: 'm1', name: '系统管理' } as MenuItem;

describe('useMenuStore', () => {
  beforeEach(() => {
    useMenuStore.setState({ menus: [] });
  });

  it('默认菜单为空', () => {
    expect(useMenuStore.getState().menus).toEqual([]);
  });

  it('setMenus 写入菜单，clearMenus 清空', () => {
    useMenuStore.getState().setMenus([MENU]);
    expect(useMenuStore.getState().menus).toEqual([MENU]);

    useMenuStore.getState().clearMenus();
    expect(useMenuStore.getState().menus).toEqual([]);
  });
});
