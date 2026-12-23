import { Suspense } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { getOrgName, useTenantStore } from '@/lib/tenant';
import { useBilling } from '@/lib/use-billing';
import { useAuthStore } from '@/stores/auth';
import { api } from '@/lib/api';
import { DashboardSkeleton, FormSkeleton } from '@/components/ui/Skeleton';
import { Logo } from '@/components/SiteChrome';

const tabs = [
  { to: '/dashboard', label: '概览' },
  { to: '/settings', label: '账户设置' },
];

export function AppLayout() {
  const navigate = useNavigate();
  const location = useLocation();
  const user = useAuthStore((s) => s.user);
  const clear = useAuthStore((s) => s.clear);
  const tenantProfile = useTenantStore((s) => s.profile);
  const orgName = getOrgName(tenantProfile);
  // 顶栏的套餐徽章用真实订阅，不再写死「Free」
  const { data: billing } = useBilling();

  const handleLogout = async () => {
    try {
      await api.logout();
    } catch {
      // 会话可能已失效，本地清理即可
    }
    clear();
    navigate('/');
  };

  return (
    <div className="min-h-screen bg-ink-950">
      <header className="border-b border-white/6 bg-ink-950/80 backdrop-blur-xl">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between px-6">
          <div className="flex items-center gap-6">
            <Logo />
            <nav className="hidden items-center gap-1 sm:flex">
              {tabs.map((tab) => (
                <NavLink
                  key={tab.to}
                  to={tab.to}
                  className={({ isActive }) =>
                    `rounded-lg px-3 py-2 text-sm transition ${
                      isActive
                        ? 'bg-white/8 text-white'
                        : 'text-slate-400 hover:text-white'
                    }`
                  }
                >
                  {tab.label}
                </NavLink>
              ))}
            </nav>
          </div>

          <div className="flex items-center gap-3">
            <span className="hidden text-sm text-slate-400 sm:inline">
              {user?.nickname || user?.username}
            </span>
            <span className="rounded-full border border-mint-400/30 bg-mint-400/10 px-2.5 py-1 text-xs font-medium text-mint-400">
              {billing?.plan?.name ?? '免费版'}
            </span>
            <button
              onClick={handleLogout}
              className="rounded-lg px-3 py-2 text-sm text-slate-400 transition hover:bg-white/5 hover:text-white"
            >
              退出
            </button>
          </div>
        </div>
      </header>

      <nav className="border-b border-white/6 sm:hidden">
        <div className="mx-auto flex w-full max-w-6xl items-center gap-1 px-6 py-2">
          {tabs.map((tab) => (
            <NavLink
              key={tab.to}
              to={tab.to}
              className={({ isActive }) =>
                `rounded-lg px-3 py-1.5 text-sm transition ${
                  isActive
                    ? 'bg-white/8 text-white'
                    : 'text-slate-400 hover:text-white'
                }`
              }
            >
              {tab.label}
            </NavLink>
          ))}
        </div>
      </nav>

      <main className="mx-auto w-full max-w-6xl px-6 py-10">
        <Suspense
          fallback={
            location.pathname.startsWith('/settings') ? (
              <FormSkeleton />
            ) : (
              <DashboardSkeleton />
            )
          }
        >
          <Outlet />
        </Suspense>
      </main>

      <footer className="mx-auto w-full max-w-6xl px-6 pb-10 text-xs text-slate-500">
        {orgName} · {new Date().getFullYear()}
      </footer>
    </div>
  );
}

export function RequireAuth({ children }: { children: React.ReactNode }) {
  const token = useAuthStore((s) => s.accessToken);
  if (!token) {
    return (
      <div className="mx-auto max-w-md px-6 py-24 text-center">
        <h1 className="text-xl font-semibold text-white">请先登录</h1>
        <Link
          to="/login"
          className="mt-6 inline-flex h-11 items-center rounded-xl bg-brand-500 px-5 text-sm font-medium text-white"
        >
          去登录
        </Link>
      </div>
    );
  }
  return <>{children}</>;
}
