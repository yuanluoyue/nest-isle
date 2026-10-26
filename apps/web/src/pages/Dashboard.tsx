import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, type User } from '@/lib/api';
import { PLANS } from '@/lib/config';
import { useAuthStore } from '@/stores/auth';
import { Badge, Card } from '@/components/ui/Primitives';
import { DashboardSkeleton } from '@/components/ui/Skeleton';

const ONBOARDING = [
  { key: 'account', title: '创建账号', body: '已完成，双 Token 会话已生效。', done: true },
  { key: 'brand', title: '换成自己的品牌', body: '改 app.constants.ts 与 VITE_APP_NAME。', done: false },
  { key: 'billing', title: '接入订阅计费', body: '接 Stripe / 微信支付，把 PLANS 换成接口数据。', done: false },
  { key: 'observe', title: '打开链路追踪', body: '设置 OBSERVABILITY=otel，接 Tempo 或任意 OTLP 后端。', done: false },
];

export function DashboardPage() {
  const storeUser = useAuthStore((s) => s.user);
  const setUser = useAuthStore((s) => s.setUser);
  const [user, setLocalUser] = useState<User | null>(storeUser);
  const [loading, setLoading] = useState(!storeUser);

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

  const plan = PLANS[0];
  const doneCount = ONBOARDING.filter((item) => item.done).length;

  // 有缓存用户时首帧就有内容，不闪骨架；冷启动才走骨架屏
  if (loading) {
    return <DashboardSkeleton />;
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm text-slate-500">欢迎回来</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-white">
            {user?.nickname || user?.username || '朋友'}
          </h1>
        </div>
        <Badge tone="muted">账号 ID {user?.id?.slice(0, 8) ?? '—'}</Badge>
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        {/* 套餐与用量 */}
        <Card className="lg:col-span-2">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-sm text-slate-400">当前套餐</p>
              <p className="mt-1 flex items-baseline gap-2">
                <span className="text-xl font-semibold text-white">{plan.name}</span>
                <span className="text-xs text-slate-500">¥{plan.monthly}/月</span>
              </p>
            </div>
            <Link
              to="/pricing"
              className="rounded-lg border border-white/12 px-3 py-1.5 text-xs text-slate-300 transition hover:bg-white/5"
            >
              升级套餐
            </Link>
          </div>

          <div className="mt-6">
            <div className="flex items-baseline justify-between text-sm">
              <span className="text-slate-400">本月 API 调用</span>
              <span className="text-slate-300">
                0 <span className="text-slate-500">/ 500</span>
              </span>
            </div>
            <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-white/8">
              <div className="h-full w-0 rounded-full bg-gradient-to-r from-brand-500 to-mint-400" />
            </div>
            <p className="mt-3 text-xs text-slate-500">
              用量统计要等计费模块接入后才会写入 —— 这里刻意不造假数据。
            </p>
          </div>

          <div className="mt-7 grid gap-3 sm:grid-cols-3">
            {[
              { label: '请求', value: '—' },
              { label: 'P95 延迟', value: '—' },
              { label: '错误率', value: '—' },
            ].map((item) => (
              <div
                key={item.label}
                className="rounded-xl border border-white/8 bg-white/[0.02] px-4 py-3"
              >
                <p className="text-[11px] text-slate-500">{item.label}</p>
                <p className="mt-1 text-lg font-medium text-slate-200">{item.value}</p>
              </div>
            ))}
          </div>
        </Card>

        {/* 账号 */}
        <Card>
          <p className="text-sm text-slate-400">账号</p>
          <dl className="mt-4 space-y-3 text-sm">
            <div className="flex justify-between gap-3">
              <dt className="text-slate-500">用户名</dt>
              <dd className="truncate text-slate-200">{user?.username ?? '—'}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-slate-500">邮箱</dt>
              <dd className="truncate text-slate-200">{user?.email || '未绑定'}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-slate-500">角色</dt>
              <dd className="text-slate-200">member</dd>
            </div>
          </dl>

          <Link
            to="/settings"
            className="mt-6 flex h-10 items-center justify-center rounded-xl border border-white/12 text-sm text-slate-200 transition hover:bg-white/5"
          >
            编辑资料
          </Link>
        </Card>
      </div>

      {/* 上手清单 */}
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm text-slate-400">上线清单</p>
            <p className="mt-1 text-xs text-slate-500">
              从模板到一个能收款的产品，还需要这四步。
            </p>
          </div>
          <span className="text-xs text-slate-400">
            {doneCount}/{ONBOARDING.length} 完成
          </span>
        </div>

        <ul className="mt-5 space-y-3">
          {ONBOARDING.map((item) => (
            <li
              key={item.key}
              className="flex items-start gap-3 rounded-xl border border-white/8 bg-white/[0.02] px-4 py-3"
            >
              <span
                className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-[11px] ${
                  item.done
                    ? 'border-mint-400/40 bg-mint-400/15 text-mint-400'
                    : 'border-white/15 text-slate-500'
                }`}
              >
                {item.done ? '✓' : '·'}
              </span>
              <div>
                <p
                  className={`text-sm ${item.done ? 'text-slate-400 line-through' : 'text-slate-100'}`}
                >
                  {item.title}
                </p>
                <p className="mt-0.5 text-xs text-slate-500">{item.body}</p>
              </div>
            </li>
          ))}
        </ul>
      </Card>

      {/* 快速上手 */}
      <Card>
        <p className="text-sm text-slate-400">用 API 访问你的账号</p>
        <pre className="mt-4 overflow-x-auto rounded-xl border border-white/8 bg-black/50 p-4 font-mono text-[12px] leading-relaxed text-slate-300">
{`curl http://localhost:3000/api/v1/auth/profile \\
  -H "Authorization: Bearer <accessToken>"`}
        </pre>
        <p className="mt-3 text-xs text-slate-500">
          完整接口见 <code className="text-slate-400">/api-docs</code>（Swagger，生产环境默认关闭）。
        </p>
      </Card>
    </div>
  );
}
