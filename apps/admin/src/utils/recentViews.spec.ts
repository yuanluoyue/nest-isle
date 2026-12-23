import { describe, it, expect } from 'vitest';
import {
  parseRecentViews,
  recordRecentView,
  removeRecentView,
  MAX_RECENT_VIEWS,
} from './recentViews';

describe('recentViews', () => {
  it('记录访问时去重并把首页固定在最前', () => {
    const home = { path: '/dashboard', title: '仪表盘' };
    let views = recordRecentView([], home, home.path);
    views = recordRecentView(views, { path: '/system/user', title: '用户管理' }, home.path);
    views = recordRecentView(views, { path: '/system/role', title: '角色管理' }, home.path);
    views = recordRecentView(views, { path: '/system/user', title: '用户管理' }, home.path);

    expect(views[0]).toEqual(home);
    expect(views.map((v) => v.path)).toEqual(['/dashboard', '/system/role', '/system/user']);
  });

  it('超出上限时丢弃最旧的记录', () => {
    const home = { path: '/dashboard', title: '仪表盘' };
    let views = recordRecentView([], home, home.path);
    for (let i = 0; i < 8; i += 1) {
      views = recordRecentView(
        views,
        { path: `/page-${i}`, title: `页面 ${i}` },
        home.path,
      );
    }
    expect(views).toHaveLength(MAX_RECENT_VIEWS);
    expect(views[0].path).toBe('/dashboard');
    expect(views[views.length - 1].path).toBe('/page-7');
  });

  it('首页不可关闭', () => {
    const home = { path: '/dashboard', title: '仪表盘' };
    const views = [home, { path: '/system/user', title: '用户管理' }];
    expect(removeRecentView(views, '/dashboard', home.path)).toEqual(views);
    expect(removeRecentView(views, '/system/user', home.path)).toEqual([home]);
  });

  it('解析本地存储时丢弃非法与未知路径', () => {
    const raw = JSON.stringify([
      { path: '/dashboard', title: '仪表盘' },
      { path: '/unknown', title: '未知' },
      { path: 'not-a-path', title: '脏数据' },
      { path: '/system/user', title: '用户管理' },
      { path: '/system/user', title: '重复' },
    ]);
    const views = parseRecentViews(raw, '/dashboard', (p) =>
      ['/dashboard', '/system/user'].includes(p),
    );
    expect(views.map((v) => v.path)).toEqual(['/dashboard', '/system/user']);
  });
});
