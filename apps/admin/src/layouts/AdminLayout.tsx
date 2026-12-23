import { useState, useMemo, useEffect } from 'react';
import {
  Avatar,
  Badge,
  Breadcrumb,
  Button,
  Drawer,
  Dropdown,
  Empty,
  Layout,
  List,
  PageHeader,
  Popover,
  Space,
  Tag,
  Tooltip,
  Typography,
} from '../components/ui';
import {
  UserOutlined,
  LogoutOutlined,
  MenuFoldOutlined,
  MenuUnfoldOutlined,
  BellOutlined,
  SunOutlined,
  MoonOutlined,
  SearchOutlined,
  HomeOutlined,
} from '@ant-design/icons';
import { Outlet, useNavigate, useLocation } from 'react-router-dom';
import { useAuthStore } from '../stores/auth';
import ForcePasswordChange from '../pages/force-password';
import { useMenuStore } from '../stores/menu';
import { useSettingsStore } from '../stores/settings';
import { useNotificationStore } from '../stores/notification';
import { useTenantStore, getBrandName } from '../stores/tenant';
import { useProfile } from '../hooks/useProfile';
import { useNotificationSocket } from '../hooks/useNotificationSocket';
import { logout as logoutApi } from '../api/auth';
import { getNotificationDetail, markAsRead } from '../api/notification';
import { ErrorBoundary } from '../components/ErrorBoundary';
import SideMenu from '../components/SideMenu';
import SearchModal from '../components/SearchModal';
import {
  RECENT_VIEWS_KEY,
  parseRecentViews,
  recordRecentView,
  removeRecentView,
  type RecentView,
} from '../utils/recentViews';
import type { MenuItem, NotificationReceiverItem } from '../types/api';

const { Header, Content } = Layout;

// 公共路径，所有登录用户都能访问
const PUBLIC_PATHS = ['/dashboard', '/profile', '/notification', '/403'];

// 已合并的旧入口：前端直接重定向到 AI 配置，不做菜单权限拦截
const LEGACY_REDIRECT_PATHS = ['/ai/provider', '/ai/model', '/ai/playground', '/ai/prompt'];

const HOME_VIEW: RecentView = { path: '/dashboard', title: '仪表盘' };

const FALLBACK_TITLES: Record<string, string> = {
  '/profile': '个人信息',
  '/notification': '站内信',
  '/403': '无访问权限',
};

/** 不在菜单里的子页面（详情/设计器）补充最后一级面包屑与标题 */
const DETAIL_TITLES: ReadonlyArray<[RegExp, string]> = [
  [/^\/form\/design\/[^/]+$/, '表单设计器'],
  [/^\/form\/fill\/[^/]+$/, '填写表单'],
];

function detailTitleOf(pathname: string): string | null {
  const matched = DETAIL_TITLES.find(([pattern]) => pattern.test(pathname));
  return matched ? matched[1] : null;
}

/** 在菜单树里找当前路径对应的完整链路：精确匹配优先，其次最长前缀匹配 */
function findMenuChain(menus: MenuItem[], pathname: string): MenuItem[] {
  const search = (
    list: MenuItem[],
    target: string,
    parents: MenuItem[],
  ): MenuItem[] | null => {
    for (const menu of list) {
      if (menu.path === target) return [...parents, menu];
      if (menu.children?.length) {
        const found = search(menu.children, target, [...parents, menu]);
        if (found) return found;
      }
    }
    return null;
  };

  const exact = search(menus, pathname, []);
  if (exact) return exact;

  let best: MenuItem[] = [];
  const walk = (list: MenuItem[], parents: MenuItem[]) => {
    for (const menu of list) {
      const chain = [...parents, menu];
      if (
        menu.path &&
        (pathname === menu.path || pathname.startsWith(`${menu.path}/`)) &&
        chain.length >= best.length
      ) {
        best = chain;
      }
      if (menu.children?.length) walk(menu.children, chain);
    }
  };
  walk(menus, []);
  return best;
}

// 收集所有菜单 path（递归）
function collectMenuPaths(menus: MenuItem[]): string[] {
  const paths: string[] = [];
  const walk = (list: MenuItem[]) => {
    list.forEach((m) => {
      if (m.path) paths.push(m.path);
      if (m.children?.length) walk(m.children);
    });
  };
  walk(menus);
  return paths;
}

// 判断当前路径是否有权限访问
function hasMenuPermission(pathname: string, menus: MenuItem[]): boolean {
  if (PUBLIC_PATHS.some((p) => pathname === p)) return true;
  if (LEGACY_REDIRECT_PATHS.some((p) => pathname === p)) return true;
  const menuPaths = collectMenuPaths(menus);
  return menuPaths.some(
    (p) => pathname === p || pathname.startsWith(`${p}/`),
  );
}

function formatShortTime(value?: string | null): string {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getMonth() + 1}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

const AdminLayout = () => {
  const [searchModalOpen, setSearchModalOpen] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const { clearAuth } = useAuthStore();
  const { menus } = useMenuStore();
  const user = useProfile();
  const { menuCollapsed, toggleMenuCollapsed, themeMode, toggleThemeMode } =
    useSettingsStore();
  const { unreadCount, latestNotifications, fetchUnreadCount, setLatestNotifications } =
    useNotificationStore();
  const profile = useTenantStore((s) => s.profile);
  const fetchProfile = useTenantStore((s) => s.fetch);
  const brandName = getBrandName(profile);

  useEffect(() => {
    void fetchProfile();
  }, [fetchProfile]);

  // 通知浮层
  const [notificationPopoverOpen, setNotificationPopoverOpen] = useState(false);
  // 通知详情抽屉
  const [detailOpen, setDetailOpen] = useState(false);
  const [detail, setDetail] = useState<NotificationReceiverItem | null>(null);

  // 初始化 Socket.IO 连接
  useNotificationSocket();

  // 初始加载未读数
  useEffect(() => {
    fetchUnreadCount();
  }, [fetchUnreadCount]);

  const menuChain = useMemo(
    () => findMenuChain(menus, location.pathname),
    [menus, location.pathname],
  );

  const breadcrumbItems = useMemo(() => {
    const items: { title: string; path?: string }[] = [
      { title: '首页', path: '/dashboard' },
    ];
    menuChain.forEach((menu, index) => {
      items.push({
        title: menu.name || '',
        path:
          index < menuChain.length - 1 && menu.path ? menu.path : undefined,
      });
    });
    const detailTitle = detailTitleOf(location.pathname);
    if (items.length === 1 && FALLBACK_TITLES[location.pathname]) {
      items.push({ title: FALLBACK_TITLES[location.pathname] });
    } else if (detailTitle) {
      items.push({ title: detailTitle });
    }
    return items;
  }, [menuChain, location.pathname]);

  const pageTitle = useMemo(() => {
    const detailTitle = detailTitleOf(location.pathname);
    if (detailTitle) return detailTitle;
    const current = menuChain[menuChain.length - 1]?.name;
    return current || FALLBACK_TITLES[location.pathname] || '管理后台';
  }, [menuChain, location.pathname]);

  // 面包屑右侧「最近访问」小标签：首页固定 + 最近 4 个页面，刷新后从本地恢复
  const [recentViews, setRecentViews] = useState<RecentView[]>(() => {
    try {
      const stored = parseRecentViews(
        window.localStorage.getItem(RECENT_VIEWS_KEY),
        HOME_VIEW.path,
        () => true,
      );
      return stored.length ? [...stored] : [HOME_VIEW];
    } catch {
      return [HOME_VIEW];
    }
  });

  const knownPaths = useMemo(
    () => new Set([...collectMenuPaths(menus), ...PUBLIC_PATHS]),
    [menus],
  );

  useEffect(() => {
    if (!location.pathname || !knownPaths.has(location.pathname)) return;
    setRecentViews((prev) => [
      ...recordRecentView(prev, { path: location.pathname, title: pageTitle }, HOME_VIEW.path),
    ]);
  }, [location.pathname, pageTitle, knownPaths]);

  useEffect(() => {
    try {
      window.localStorage.setItem(RECENT_VIEWS_KEY, JSON.stringify(recentViews));
    } catch {
      // 隐私模式：标签只在内存里生效
    }
  }, [recentViews]);

  // 浏览器标签页标题跟随当前页面
  useEffect(() => {
    document.title = `${pageTitle} · ${brandName}`;
  }, [pageTitle, brandName]);

  // Ctrl/Cmd + K 打开全局搜索
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setSearchModalOpen(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // 权限校验：菜单加载后，若无当前路径权限则重定向到 403 页面
  useEffect(() => {
    if (menus.length === 0) return;
    if (!hasMenuPermission(location.pathname, menus)) {
      navigate('/403', { replace: true });
    }
  }, [location.pathname, menus, navigate]);

  const handleLogout = async () => {
    try {
      await logoutApi();
    } catch {
      // 忽略登出接口错误，仍然清理本地状态
    }
    clearAuth();
    useMenuStore.getState().clearMenus();
    navigate('/login');
  };

  const userMenuItems = [
    {
      key: 'who',
      disabled: true,
      label: (
        <span className="console-header__who">
          <strong>{user?.nickname || user?.username || '管理员'}</strong>
          <small>{user?.username || ''}</small>
        </span>
      ),
    },
    { type: 'divider' as const },
    {
      key: 'profile',
      icon: <UserOutlined />,
      label: '个人信息',
      onClick: () => navigate('/profile'),
    },
    {
      key: 'logout',
      icon: <LogoutOutlined />,
      label: '退出登录',
      onClick: handleLogout,
    },
  ];

  // 点击通知项 → 关闭浮层 + 打开详情抽屉 + 标记已读
  const handleNotificationClick = async (item: NotificationReceiverItem) => {
    setNotificationPopoverOpen(false);
    try {
      const res = await getNotificationDetail(item.id);
      setDetail(res);
      setDetailOpen(true);
      // 如果未读则标记已读
      if (item.status === 'unread') {
        await markAsRead(item.id);
        fetchUnreadCount();
        // 更新浮层中该项的已读状态
        setLatestNotifications(
          latestNotifications.map((n) =>
            n.id === item.id ? { ...n, status: 'read' } : n,
          ),
        );
      }
    } catch {
      // 忽略
    }
  };

  const notificationContent = (
    <div className="console-notify-panel">
      <div className="console-notify-panel__head">
        <span>通知</span>
        {unreadCount > 0 ? (
          <Typography.Text type="secondary" className="small">
            {unreadCount} 条未读
          </Typography.Text>
        ) : null}
      </div>
      {latestNotifications.length === 0 ? (
        <div className="console-notify-panel__state">
          <Empty description="暂无通知" />
        </div>
      ) : (
        <List
          className="console-notify-list"
          dataSource={latestNotifications}
          split={false}
          renderItem={(item) => (
            <List.Item className="console-notify-list__item">
              <button
                type="button"
                className={`console-notify-item${
                  item.status === 'unread' ? ' console-notify-item--unread' : ''
                }`}
                onClick={() => handleNotificationClick(item)}
              >
                <span className="console-notify-item__head">
                  {item.notification?.priority === 2 ? (
                    <Tag color="red">紧急</Tag>
                  ) : item.notification?.priority === 1 ? (
                    <Tag color="orange">重要</Tag>
                  ) : null}
                  <span className="console-notify-item__title">
                    {item.notification?.title}
                  </span>
                  <span className="console-notify-item__time">
                    {formatShortTime(item.createdAt)}
                  </span>
                </span>
                <span className="console-notify-item__body">
                  {item.notification?.content}
                </span>
              </button>
            </List.Item>
          )}
        />
      )}
      <div className="console-notify-panel__foot">
        <Typography.Link
          onClick={() => {
            setNotificationPopoverOpen(false);
            navigate('/notification');
          }}
        >
          查看全部通知
        </Typography.Link>
      </div>
    </div>
  );

  // 强制改密：顶掉整个布局，不给任何绕过入口。
  // 用 profile 里的标记判断，所以刷新页面、直接输 URL 都拦得住。
  if (user?.mustChangePassword) {
    return <ForcePasswordChange />;
  }

  return (
    <Layout className="console-shell" style={{ height: '100vh' }}>
      <SideMenu />
      <Layout className="console-shell__right">
        <Header className="console-header">
          <div className="console-header__left">
            <Button
              type="text"
              shape="circle"
              className="console-header__toggle"
              onClick={toggleMenuCollapsed}
              aria-label={menuCollapsed ? '展开菜单' : '收起菜单'}
              title={menuCollapsed ? '展开菜单' : '收起菜单'}
              icon={menuCollapsed ? <MenuUnfoldOutlined /> : <MenuFoldOutlined />}
            />
            <div className="console-header__tenant-group">
              <span className="console-header__tenant" title={brandName}>
                {brandName}
              </span>
            </div>
          </div>
          <div className="console-header__right">
            <Tooltip title="全局搜索（Ctrl / ⌘ + K）">
              <Button
                type="text"
                shape="circle"
                className="console-header__icon"
                onClick={() => setSearchModalOpen(true)}
                aria-label="全局搜索"
                icon={<SearchOutlined />}
              />
            </Tooltip>
            <Popover
              content={notificationContent}
              trigger="click"
              placement="bottomRight"
              arrow={false}
              overlayClassName="console-notify-popover"
              open={notificationPopoverOpen}
              onOpenChange={setNotificationPopoverOpen}
            >
              <Button
                type="text"
                shape="circle"
                className="console-header__icon"
                aria-label="通知"
                icon={
                  <Badge count={unreadCount} size="small" offset={[2, -2]}>
                    <BellOutlined style={{ fontSize: 17 }} />
                  </Badge>
                }
              />
            </Popover>
            <Tooltip title={themeMode === 'dark' ? '切换亮色模式' : '切换暗色模式'}>
              <Button
                type="text"
                shape="circle"
                className="console-header__icon"
                onClick={toggleThemeMode}
                aria-label={themeMode === 'dark' ? '切换亮色模式' : '切换暗色模式'}
                icon={themeMode === 'dark' ? <SunOutlined /> : <MoonOutlined />}
              />
            </Tooltip>
            <span className="console-header__divider" />
            <Dropdown menu={{ items: userMenuItems }} placement="bottomRight">
              <button type="button" className="console-header__user" aria-label="用户菜单">
                <Avatar
                  size={30}
                  src={user?.avatar}
                  icon={!user?.avatar ? <UserOutlined /> : undefined}
                />
                <span>{user?.nickname || user?.username || 'Admin'}</span>
              </button>
            </Dropdown>
          </div>
        </Header>

        <Content className="console-content">
          <div className="console-crumbs">
            <div className="console-crumbs__main">
              <span className="console-crumbs__lead" aria-hidden>
                <HomeOutlined />
              </span>
              <Breadcrumb
                items={breadcrumbItems.map((item, index) => ({
                  title:
                    item.path && index < breadcrumbItems.length - 1 ? (
                      <button
                        type="button"
                        className="console-crumbs__link"
                        onClick={() => navigate(item.path as string)}
                      >
                        {item.title}
                      </button>
                    ) : (
                      item.title
                    ),
                }))}
              />
            </div>
            <div className="console-crumbs__recent" aria-label="最近访问">
              {recentViews.map((view) => {
                const active = view.path === location.pathname;
                const closable = view.path !== HOME_VIEW.path;
                return (
                  <Tag
                    key={view.path}
                    className={`console-crumb-tag${active ? ' console-crumb-tag--active' : ''}`}
                    closable={closable}
                    closeIcon={closable ? undefined : null}
                    onClose={(event) => {
                      event.preventDefault();
                      event.stopPropagation();
                      const next = removeRecentView(recentViews, view.path, HOME_VIEW.path);
                      setRecentViews([...next]);
                      if (active) {
                        navigate(next[next.length - 1]?.path ?? HOME_VIEW.path);
                      }
                    }}
                  >
                    <button
                      type="button"
                      className="console-crumb-tag__link"
                      onClick={() => navigate(view.path)}
                    >
                      {view.title}
                    </button>
                  </Tag>
                );
              })}
            </div>
          </div>
          <div className="console-content__inner">
            <PageHeader title={pageTitle} />
            <ErrorBoundary>
              <div className="console-page" key={location.pathname}>
                <Outlet />
              </div>
            </ErrorBoundary>
          </div>
        </Content>
      </Layout>

      {/* 通知详情抽屉 */}
      <Drawer
        title="通知详情"
        className="console-drawer"
        open={detailOpen}
        onClose={() => setDetailOpen(false)}
        size={480}
      >
        {detail?.notification && (
          <div className="stack">
            <Typography.Title level={4} style={{ margin: 0 }}>
              {detail.notification.title}
            </Typography.Title>
            <Space size={8}>
              <Tag>{detail.notification.type === 'role_change' ? '角色变更' : '通知公告'}</Tag>
              <Tag
                color={
                  detail.notification.priority === 2
                    ? 'red'
                    : detail.notification.priority === 1
                      ? 'orange'
                      : 'default'
                }
              >
                {detail.notification.priority === 2
                  ? '紧急'
                  : detail.notification.priority === 1
                    ? '重要'
                    : '普通'}
              </Tag>
              <Tag color={detail.status === 'unread' ? 'blue' : 'default'}>
                {detail.status === 'unread' ? '未读' : '已读'}
              </Tag>
            </Space>
            <div className="faint small">
              {detail.createdAt ? new Date(detail.createdAt).toLocaleString() : '-'}
              {detail.readAt && (
                <span style={{ marginLeft: 16 }}>
                  已读于 {new Date(detail.readAt).toLocaleString()}
                </span>
              )}
            </div>
            <div
              style={{
                background: 'var(--fill)',
                padding: 16,
                borderRadius: 'var(--radius)',
                whiteSpace: 'pre-wrap',
                wordBreak: 'break-word',
                lineHeight: 1.8,
              }}
            >
              {detail.notification.content}
            </div>
            {detail.notification.link && (
              <div>
                <Typography.Text type="secondary">相关链接：</Typography.Text>
                <Typography.Link
                  onClick={() => {
                    setDetailOpen(false);
                    navigate(detail.notification?.link ?? '/dashboard');
                  }}
                >
                  {detail.notification.link}
                </Typography.Link>
              </div>
            )}
          </div>
        )}
      </Drawer>

      {/* 全局搜索弹窗 */}
      <SearchModal open={searchModalOpen} onClose={() => setSearchModalOpen(false)} />
    </Layout>
  );
};

export default AdminLayout;
