import { Suspense } from 'react';
import { Outlet } from 'react-router-dom';
import { SiteFooter, SiteHeader } from '@/components/SiteChrome';
import { PageSkeleton } from '@/components/ui/Skeleton';

export function MarketingLayout() {
  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main className="flex-1">
        {/* 骨架屏放在 layout 内，切页时导航不会消失 */}
        <Suspense fallback={<PageSkeleton />}>
          <Outlet />
        </Suspense>
      </main>
      <SiteFooter />
    </div>
  );
}
