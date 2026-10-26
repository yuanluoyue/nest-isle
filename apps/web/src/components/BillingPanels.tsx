import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  api,
  formatCny,
  type AffiliateStats,
  type CreditTransaction,
  type Order,
  type SubscriptionInfo,
} from '@/lib/api';
import { Badge, Card, Divider } from '@/components/ui/Primitives';
import { Button } from '@/components/ui/Button';
import { Skeleton } from '@/components/ui/Skeleton';

const ORDER_STATUS: Record<number, { text: string; tone: 'brand' | 'mint' | 'muted' }> = {
  0: { text: '待支付', tone: 'brand' },
  1: { text: '已支付', tone: 'mint' },
  2: { text: '已取消', tone: 'muted' },
  3: { text: '已退款', tone: 'muted' },
};

const COMMISSION_STATUS: Record<number, string> = {
  0: '待确认',
  1: '已确认',
  2: '已结算',
  3: '已作废',
};

const CREDIT_TYPE: Record<string, string> = {
  grant: '套餐发放',
  recharge: '充值',
  consume: '消耗',
  refund: '退还',
  expire: '过期回收',
};

function formatDate(value?: string | null): string {
  if (!value) return '—';
  return new Date(value).toLocaleDateString('zh-CN');
}

function formatDateTime(value?: string | null): string {
  if (!value) return '—';
  return new Date(value).toLocaleString('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/** 套餐 + 额度。Dashboard 与账户设置共用 */
export function PlanSummaryCard({
  data,
  loading,
}: {
  data: SubscriptionInfo | null;
  loading: boolean;
}) {
  if (loading && !data) {
    return (
      <Card>
        <Skeleton className="h-4 w-20" />
        <Skeleton className="mt-3 h-7 w-32" />
        <Skeleton className="mt-6 h-2 w-full" />
      </Card>
    );
  }

  const plan = data?.plan;
  const balance = data?.credits ?? 0;
  const quota = plan?.creditsPerCycle ?? 0;
  const ratio = quota > 0 ? Math.min(balance / quota, 1) : 0;

  return (
    <Card>
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-sm text-slate-400">当前套餐</p>
          <p className="mt-1 flex items-baseline gap-2">
            <span className="text-xl font-semibold text-white">
              {plan?.name ?? '免费版'}
            </span>
            {plan && plan.priceMonthly > 0 ? (
              <span className="text-xs text-slate-500">
                ¥{formatCny(plan.priceMonthly)}/月
              </span>
            ) : (
              <span className="text-xs text-slate-500">无需付费</span>
            )}
          </p>
          {data?.subscription ? (
            <p className="mt-1 text-xs text-slate-500">
              本期至 {formatDate(data.subscription.currentPeriodEnd)}
              {data.subscription.cancelAtPeriodEnd === 1 ? ' · 到期不续费' : ''}
            </p>
          ) : (
            <p className="mt-1 text-xs text-slate-500">
              还没有订阅记录，升级后额度会自动到账
            </p>
          )}
        </div>
        <Link
          to="/pricing"
          className="shrink-0 rounded-lg border border-white/12 px-3 py-1.5 text-xs text-slate-300 transition hover:bg-white/5"
        >
          {plan && plan.priceMonthly > 0 ? '变更套餐' : '升级套餐'}
        </Link>
      </div>

      <Divider className="my-5" />

      <div className="flex items-baseline justify-between text-sm">
        <span className="text-slate-400">可用额度</span>
        <span className="text-slate-200">
          {balance.toLocaleString('zh-CN')}
          {quota > 0 ? (
            <span className="text-slate-500">
              {' '}
              / {quota.toLocaleString('zh-CN')}
            </span>
          ) : null}
        </span>
      </div>
      <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-white/8">
        <div
          className="h-full rounded-full bg-gradient-to-r from-brand-500 to-mint-400 transition-all duration-500"
          style={{ width: `${Math.round(ratio * 100)}%` }}
        />
      </div>
      <p className="mt-3 text-xs text-slate-500">
        额度按 AI 调用消耗，余额为 0 时调用会被拒绝。订阅到期后额度按新套餐重置。
      </p>
    </Card>
  );
}

/** 额度流水 */
export function CreditHistoryCard({ compact = false }: { compact?: boolean }) {
  const [list, setList] = useState<CreditTransaction[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    api
      .creditTransactions(1, compact ? 5 : 20)
      .then((res) => alive && setList(res.list))
      .catch(() => undefined)
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [compact]);

  return (
    <Card>
      <div className="flex items-center justify-between">
        <p className="text-sm text-slate-400">额度流水</p>
        {loading ? (
          <span className="text-xs text-slate-500">加载中…</span>
        ) : (
          <span className="text-xs text-slate-500">{list.length} 条</span>
        )}
      </div>

      {!loading && list.length === 0 ? (
        <p className="mt-4 text-sm text-slate-500">
          还没有记录。调用一次 AI Playground 或升级套餐后会出现在这里。
        </p>
      ) : (
        <ul className="mt-4 divide-y divide-white/6">
          {list.map((item) => (
            <li key={item.id} className="flex items-center justify-between gap-3 py-3">
              <div className="min-w-0">
                <p className="truncate text-sm text-slate-200">
                  {item.remark || CREDIT_TYPE[item.type] || item.type}
                </p>
                <p className="mt-0.5 text-xs text-slate-500">
                  {formatDateTime(item.createdAt)} · 余额{' '}
                  {item.balanceAfter.toLocaleString('zh-CN')}
                </p>
              </div>
              <span
                className={`shrink-0 text-sm font-medium ${
                  item.amount >= 0 ? 'text-mint-400' : 'text-slate-300'
                }`}
              >
                {item.amount >= 0 ? '+' : ''}
                {item.amount.toLocaleString('zh-CN')}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

/** 订单记录 */
export function OrdersCard() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    api
      .orders()
      .then((list) => alive && setOrders(list))
      .catch(() => undefined)
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, []);

  return (
    <Card>
      <p className="text-sm text-slate-400">订单</p>

      {loading ? (
        <p className="mt-4 text-sm text-slate-500">加载中…</p>
      ) : orders.length === 0 ? (
        <p className="mt-4 text-sm text-slate-500">
          还没有订单。升级套餐后会生成一条。
        </p>
      ) : (
        <ul className="mt-4 divide-y divide-white/6">
          {orders.map((order) => {
            const status = ORDER_STATUS[order.status] ?? {
              text: '未知',
              tone: 'muted' as const,
            };
            return (
              <li key={order.id} className="flex items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="truncate font-mono text-xs text-slate-300">
                    {order.orderNo}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    {formatDateTime(order.createdAt)} ·{' '}
                    {order.billingCycle === 'year' ? '年付' : '月付'}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-3">
                  <span className="text-sm text-slate-200">
                    ¥{formatCny(order.amount)}
                  </span>
                  <Badge tone={status.tone}>{status.text}</Badge>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}

/** 推广（分销）面板 */
export function AffiliateCard() {
  const [stats, setStats] = useState<AffiliateStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState<'code' | 'link' | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api.affiliate();
      setStats(data);
    } catch {
      // 推广码是注册时按需创建的，这里是首次进入时的正常失败路径
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const link = stats
    ? `${window.location.origin}/register?aff=${stats.code}`
    : '';

  const copy = async (value: string, kind: 'code' | 'link') => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(kind);
      setTimeout(() => setCopied(null), 1500);
    } catch {
      // 非 HTTPS 或权限被拒时降级：选中文本由用户自己复制
      window.prompt('复制下面的内容', value);
    }
  };

  return (
    <Card>
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-sm text-slate-400">推广计划</p>
          <p className="mt-1 text-xs text-slate-500">
            对方通过你的链接注册并付费，你拿订单金额的{' '}
            {stats ? `${(stats.commissionRate / 100).toFixed(0)}%` : '—'}{' '}
            作为佣金。
          </p>
        </div>
      </div>

      {loading ? (
        <p className="mt-4 text-sm text-slate-500">加载中…</p>
      ) : !stats ? (
        <div className="mt-4">
          <p className="text-sm text-slate-400">推广码将在首次进入时自动生成。</p>
          <Button variant="outline" className="mt-3" onClick={() => void load()}>
            重试
          </Button>
        </div>
      ) : (
        <>
          <div className="mt-5 grid gap-3 sm:grid-cols-3">
            <Stat label="已邀请" value={`${stats.referralCount} 人`} />
            <Stat label="累计佣金" value={`¥${formatCny(stats.totalEarned)}`} />
            <Stat label="已结算" value={`¥${formatCny(stats.totalSettled)}`} />
          </div>

          <div className="mt-5 rounded-xl border border-white/8 bg-white/[0.02] p-4">
            <p className="text-xs text-slate-500">你的推广码</p>
            <div className="mt-2 flex flex-wrap items-center gap-3">
              <code className="rounded-lg bg-black/40 px-3 py-1.5 font-mono text-sm tracking-wider text-brand-300">
                {stats.code}
              </code>
              <button
                className="text-xs text-slate-400 underline-offset-2 hover:text-white hover:underline"
                onClick={() => void copy(stats.code, 'code')}
              >
                {copied === 'code' ? '已复制' : '复制推广码'}
              </button>
            </div>

            <p className="mt-4 text-xs text-slate-500">推广链接</p>
            <div className="mt-2 flex flex-wrap items-center gap-3">
              <code className="max-w-full truncate rounded-lg bg-black/40 px-3 py-1.5 font-mono text-xs text-slate-300">
                {link}
              </code>
              <button
                className="text-xs text-slate-400 underline-offset-2 hover:text-white hover:underline"
                onClick={() => void copy(link, 'link')}
              >
                {copied === 'link' ? '已复制' : '复制链接'}
              </button>
            </div>
          </div>

          <div className="mt-5">
            <p className="text-xs text-slate-500">最近佣金</p>
            {stats.recent.length === 0 ? (
              <p className="mt-2 text-sm text-slate-500">
                还没有佣金记录。被推荐人完成付费后会出现在这里。
              </p>
            ) : (
              <ul className="mt-2 divide-y divide-white/6">
                {stats.recent.map((item) => (
                  <li
                    key={item.id}
                    className="flex items-center justify-between gap-3 py-2.5 text-sm"
                  >
                    <span className="text-slate-400">
                      {formatDate(item.createdAt)} · 订单 ¥
                      {formatCny(item.orderAmount)}
                    </span>
                    <span className="flex items-center gap-3">
                      <span className="text-mint-400">¥{formatCny(item.amount)}</span>
                      <span className="text-xs text-slate-500">
                        {COMMISSION_STATUS[item.status] ?? '未知'}
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <p className="mt-4 text-xs text-slate-500">
            佣金有「待确认」状态：订单支付后还有退款窗口，确认后才可结算。
          </p>
        </>
      )}
    </Card>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-white/8 bg-white/[0.02] px-4 py-3">
      <p className="text-[11px] text-slate-500">{label}</p>
      <p className="mt-1 text-lg font-medium text-slate-100">{value}</p>
    </div>
  );
}
