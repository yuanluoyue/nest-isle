import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, type User } from '@/lib/api';
import { useBilling } from '@/lib/use-billing';
import { useAuthStore } from '@/stores/auth';
import { Badge, Card } from '@/components/ui/Primitives';
import { DashboardSkeleton } from '@/components/ui/Skeleton';
import {
  CreditHistoryCard,
  PlanSummaryCard,
} from '@/components/BillingPanels';

export function DashboardPage() {
  const storeUser = useAuthStore((s) => s.user);
  const setUser = useAuthStore((s) => s.setUser);
  const [user, setLocalUser] = useState<User | null>(storeUser);
  const [loading, setLoading] = useState(!storeUser);
  const billing = useBilling();

  useEffect(() => {
    let alive = true;
    api
      .profile()
      .then((profile) => {
        if (!alive) return;
        setLocalUser(profile);
        setUser(profile);
      })
      .catch(() => undefined)
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [setUser]);

  // 有缓存用户时首帧就有内容，不闪骨架；冷启动才走骨架屏
  if (loading) {
    return <DashboardSkeleton />;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm text-slate-500">欢迎回来</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">
            {user?.nickname || user?.username || '朋友'}
          </h1>
        </div>
        <Badge tone="muted">账号 ID {user?.id?.slice(0, 8) ?? '—'}</Badge>
      </div>

      {billing.error ? (
        <p className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-600">
          订阅信息加载失败：{billing.error}
        </p>
      ) : null}

      <div className="grid gap-5 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          <PlanSummaryCard data={billing.data} loading={billing.loading} />
          <CreditHistoryCard compact />
        </div>

        {/* 账号 */}
        <Card>
          <p className="text-sm text-slate-500">账号</p>
          <dl className="mt-4 space-y-3 text-sm">
            <div className="flex justify-between gap-3">
              <dt className="text-slate-500">用户名</dt>
              <dd className="truncate text-slate-800">{user?.username ?? '—'}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-slate-500">邮箱</dt>
              <dd className="truncate text-slate-800">{user?.email || '未绑定'}</dd>
            </div>
          </dl>

          <div className="mt-6 space-y-2">
            <Link
              to="/settings"
              className="flex h-10 items-center justify-center rounded-xl border border-slate-300 bg-white text-sm text-slate-700 transition hover:bg-slate-50"
            >
              编辑资料与订阅
            </Link>
            <Link
              to="/pricing"
              className="flex h-10 items-center justify-center rounded-xl bg-gradient-to-b from-brand-500 to-brand-600 text-sm font-medium text-white transition hover:brightness-110"
            >
              升级套餐
            </Link>
          </div>
        </Card>
      </div>
    </div>
  );
}
