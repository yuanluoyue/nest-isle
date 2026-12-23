import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { Layout, Menu } from '../ui';
import { useMenuStore } from '../../stores/menu';
import { useSettingsStore } from '../../stores/settings';
import { useTenantStore, getBrandName } from '../../stores/tenant';
import type { MenuItem } from '../../types/api';
import { buildMenuItems } from './menu';

const { Sider } = Layout;

/** 收集菜单里所有可跳转路径 */
function collectPaths(menus: MenuItem[]): string[] {
  const paths: string[] = [];
  const walk = (list: MenuItem[]) => {
    list.forEach((item) => {
      if (item.path && item.type !== 2) paths.push(item.path);
      if (item.children?.length) walk(item.children);
    });
  };
  walk(menus);
  return paths;
}

const SideMenu: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { menus } = useMenuStore();
  const collapsed = useSettingsStore((s) => s.menuCollapsed);

  const profile = useTenantStore((s) => s.profile);
  const fetchProfile = useTenantStore((s) => s.fetch);
  useEffect(() => {
    void fetchProfile();
  }, [fetchProfile]);

  const brandName = getBrandName(profile);
  // 中文取第一个字、英文取首字母
  const brandInitial = Array.from(brandName)[0]?.toUpperCase() ?? 'A';

  // 详情页（如 /form/design/designer）高亮到最长匹配的父级菜单
  const selectedKeys = useMemo(() => {
    const matched = collectPaths(menus)
      .filter(
        (path) =>
          path !== '/' &&
          (location.pathname === path ||
            location.pathname.startsWith(`${path}/`)),
      )
      .sort((a, b) => b.length - a.length)[0];
    return [matched ?? location.pathname];
  }, [menus, location.pathname]);

  // 只展开当前页所在分组，其余保持折叠，侧栏不会铺成一整棵目录树
  const activeParentKeys = useMemo(() => {
    const segments = location.pathname.split('/').filter(Boolean);
    const keys: string[] = [];
    for (let i = 1; i < segments.length; i += 1) {
      keys.push(`/${segments.slice(0, i).join('/')}`);
    }
    return keys;
  }, [location.pathname]);

  const [openKeys, setOpenKeys] = useState<string[]>(activeParentKeys);
  useEffect(() => {
    if (collapsed) return;
    setOpenKeys((prev) => Array.from(new Set([...prev, ...activeParentKeys])));
  }, [activeParentKeys, collapsed]);

  const menuItems = useMemo(() => buildMenuItems(menus), [menus]);

  return (
    <Sider
      className="console-sider"
      trigger={null}
      collapsible
      collapsed={collapsed}
      collapsedWidth={64}
      width={200}
      theme="light"
    >
      <button
        type="button"
        className="console-sider__logo"
        onClick={() => navigate('/dashboard')}
        title={`${brandName} · 管理后台`}
      >
        {profile?.logo ? (
          <img
            className="console-sider__mark console-sider__mark--img"
            src={profile.logo}
            alt=""
          />
        ) : (
          <span className="console-sider__mark">{brandInitial}</span>
        )}
        {!collapsed ? (
          <span className="console-sider__logo-text">
            <strong>{brandName}</strong>
            <small>管理后台</small>
          </span>
        ) : null}
      </button>
      <div className="side-menu-scroll">
        <Menu
          theme="light"
          mode="inline"
          selectedKeys={selectedKeys}
          openKeys={collapsed ? [] : openKeys}
          onOpenChange={setOpenKeys}
          items={menuItems}
          onClick={({ key }) => {
            if (key.startsWith('/')) navigate(key);
          }}
        />
      </div>
    </Sider>
  );
};

export default SideMenu;
