import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { api, formatCny, type Order } from '@/lib/api';
import { Logo } from '@/components/SiteChrome';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Primitives';

const ORDER_STATUS: Record<number, string> = {
  0: '待支付',
  1: '已支付',
  2: '已取消',
  3: '已退款',
};

/**
 * 模拟收银台。
 *
 * 存在的意义：mock 支付通道返回的 payUrl 指向这里，让「下单 → 支付 →
 * 订阅生效 → 额度到账 → 佣金入账」这条链路在 UI 上真的能点完。
 * 没有它，支付就只能靠 curl 调接口来验证，等于没验证。
 *
 * 它调用的是后端 `/billing/dev/pay/:orderNo`，而那个接口在
 * NODE_ENV=production 时直接 404，所以这个页面即使被带进生产也拿不到结果。
 */
export function MockPayPage() {
  const [params] = useSearchParams();
  const orderNo = params.get('orderNo') ?? '';
  const navigate = useNavigate();

  const [order, setOrder] = useState<Order | null>(null);
  const [paying, setPaying] = useState(false);
  const [paid, setPaid] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!orderNo) return;
    let alive = true;
    api
      .orders()
      .then((list) => {
        if (alive) setOrder(list.find((item) => item.orderNo === orderNo) ?? null);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [orderNo]);

  const handlePay = async () => {
    setError(null);
    setPaying(true);
    try {
      await api.mockPay(orderNo);
      setPaid(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : '支付失败，请稍后重试');
    } finally {
      setPaying(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-ink-950">
      <header className="flex items-center justify-between px-6 py-5">
        <Link to="/">
          <Logo />
        </Link>
        <span className="rounded-full border border-amber-400/30 bg-amber-400/10 px-3 py-1 text-xs text-amber-200">
          模拟通道 · 不会真实扣款
        </span>
      </header>

      <main className="flex flex-1 items-center justify-center px-6 py-10">
        <Card className="w-full max-w-md p-7">
          {paid ? (
            <div className="text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-mint-400/15">
                <svg
                  viewBox="0 0 24 24"
                  className="h-6 w-6 text-mint-400"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                >
                  <path d="M5 12.5l4.5 4.5L19 7" strokeLinecap="round" />
                </svg>
              </div>
              <h1 className="mt-5 text-lg font-semibold text-white">支付成功</h1>
              <p className="mt-2 text-sm leading-relaxed text-slate-400">
                订阅已生效，额度已到账。这部分在真实通道下由支付回调完成，
                本地走的是同一条代码路径。
              </p>
              <Button className="mt-6 w-full" onClick={() => navigate('/settings')}>
                查看订阅与额度
              </Button>
              <button
                className="mt-3 text-xs text-slate-500 hover:text-slate-300"
                onClick={() => navigate('/dashboard')}
              >
                返回控制台
              </button>
            </div>
          ) : (
            <>
              <h1 className="text-lg font-semibold text-white">确认支付</h1>
              <p className="mt-1 text-xs text-slate-500">
                订单号 {orderNo || '缺失'}
              </p>

              <dl className="mt-6 space-y-3 border-t border-white/8 pt-5 text-sm">
                <div className="flex justify-between">
                  <dt className="text-slate-400">金额</dt>
                  <dd className="font-medium text-white">
                    {order ? `¥${formatCny(order.amount)}` : '—'}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-400">计费周期</dt>
                  <dd className="text-slate-200">
                    {order
                      ? order.billingCycle === 'year'
                        ? '年付'
                        : '月付'
                      : '—'}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-400">状态</dt>
                  <dd className="text-slate-200">
                    {order ? (ORDER_STATUS[order.status] ?? '未知') : '—'}
                  </dd>
                </div>
              </dl>

              {error ? (
                <p className="mt-5 rounded-lg border border-rose-400/30 bg-rose-400/10 px-3 py-2 text-xs text-rose-200">
                  {error}
                </p>
              ) : null}

              <Button
                className="mt-6 w-full"
                disabled={!orderNo || paying || order?.status === 1}
                onClick={() => void handlePay()}
              >
                {paying ? '处理中…' : order?.status === 1 ? '该订单已支付' : '模拟支付成功'}
              </Button>
              <button
                className="mt-3 w-full text-xs text-slate-500 hover:text-slate-300"
                onClick={() => navigate('/pricing')}
              >
                放弃支付，返回定价
              </button>
            </>
          )}
        </Card>
      </main>
    </div>
  );
}
