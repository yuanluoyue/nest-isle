import { lazy, Suspense, useEffect, type ReactNode } from 'react';
import { BrowserRouter, Route, Routes, useLocation } from 'react-router-dom';
import { MarketingLayout } from '@/layouts/MarketingLayout';
import { AppLayout, RequireAuth } from '@/layouts/AppLayout';
import { Landing } from '@/pages/Landing';
import { NotFoundPage } from '@/pages/NotFound';
import { PageSkeleton } from '@/components/ui/Skeleton';

/**
 * 代码分割策略：首屏关键路径不 lazy。
 * Landing 是访客第一眼看到的页面，对它做 lazy 只会多一次请求往返；
 * 真正该拆出去的是登录/控制台这些「多数访客不会进入」的页面。
 */
const Pricing = lazy(() =>
  import('@/pages/Pricing').then((m) => ({ default: m.Pricing })),
);
const LoginPage = lazy(() =>
  import('@/pages/Login').then((m) => ({ default: m.LoginPage })),
);
const RegisterPage = lazy(() =>
  import('@/pages/Register').then((m) => ({ default: m.RegisterPage })),
);
const DashboardPage = lazy(() =>
  import('@/pages/Dashboard').then((m) => ({ default: m.DashboardPage })),
);
const SettingsPage = lazy(() =>
  import('@/pages/Settings').then((m) => ({ default: m.SettingsPage })),
);
const MockPayPage = lazy(() =>
  import('@/pages/MockPay').then((m) => ({ default: m.MockPayPage })),
);

/** 独立页面（不在任何 layout 内）的加载兜底 */
function Shell({ children }: { children: ReactNode }) {
  return <Suspense fallback={<PageSkeleton />}>{children}</Suspense>;
}

/** 路由切换回到顶部；带 hash 时滚到锚点（SPA 不会自动处理） */
function ScrollManager() {
  const { pathname, hash } = useLocation();

  useEffect(() => {
    if (hash) {
      const target = document.querySelector(hash);
      if (target) {
        target.scrollIntoView({ behavior: 'smooth', block: 'start' });
        return;
      }
    }
    window.scrollTo({ top: 0 });
  }, [pathname, hash]);

  return null;
}

export default function App() {
  return (
    <BrowserRouter>
      <ScrollManager />
      <Routes>
        <Route element={<MarketingLayout />}>
          <Route index element={<Landing />} />
          <Route
            path="pricing"
            element={
              <Shell>
                <Pricing />
              </Shell>
            }
          />
        </Route>

        <Route
          path="login"
          element={
            <Shell>
              <LoginPage />
            </Shell>
          }
        />
        <Route
          path="register"
          element={
            <Shell>
              <RegisterPage />
            </Shell>
          }
        />

        <Route
          path="mock-pay"
          element={
            <RequireAuth>
              <Shell>
                <MockPayPage />
              </Shell>
            </RequireAuth>
          }
        />

        <Route
          element={
            <RequireAuth>
              <AppLayout />
            </RequireAuth>
          }
        >
          <Route path="dashboard" element={<DashboardPage />} />
          <Route path="settings" element={<SettingsPage />} />
        </Route>

        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </BrowserRouter>
  );
}
