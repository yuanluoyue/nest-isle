import { Outlet } from 'react-router-dom';
import { SiteFooter, SiteHeader } from '@/components/SiteChrome';

export function MarketingLayout() {
  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main className="flex-1">
        <Outlet />
      </main>
      <SiteFooter />
    </div>
  );
}
