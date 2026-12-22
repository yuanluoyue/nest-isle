import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '@/lib/api';
import { useBilling } from '@/lib/use-billing';
import { useAuthStore } from '@/stores/auth';
import { Button } from '@/components/ui/Button';
import { Card, Field, Input } from '@/components/ui/Primitives';
import {
  AffiliateCard,
  OrdersCard,
  PlanSummaryCard,
} from '@/components/BillingPanels';

export function SettingsPage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const billingRef = useRef<HTMLDivElement>(null);
  const user = useAuthStore((s) => s.user);
  const setUser = useAuthStore((s) => s.setUser);
  const clear = useAuthStore((s) => s.clear);
  const billing = useBilling();

  useEffect(() => {
    if (params.get('tab') === 'billing') {
      billingRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [params]);

  const [nickname, setNickname] = useState(user?.nickname ?? '');
  const [email, setEmail] = useState(user?.email ?? '');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null,
  );

  useEffect(() => {
    setNickname(user?.nickname ?? '');
    setEmail(user?.email ?? '');
  }, [user]);

  const save = async (event: FormEvent) => {
    event.preventDefault();
    setMessage(null);
    setSaving(true);
    try {
      const updated = await api.updateProfile({
        nickname: nickname.trim(),
        email: email.trim(),
      });
      setUser(updated);
      setMessage({ type: 'ok', text: '已保存' });
    } catch (err) {
      setMessage({ type: 'err', text: err instanceof Error ? err.message : '保存失败' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-4xl space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight text-white">账户设置</h1>

      <Card>
        <form onSubmit={save} className="space-y-5">
          <Field label="用户名" hint="不可修改">
            <Input value={user?.username ?? ''} disabled />
          </Field>

          <Field label="昵称">
            <Input
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              placeholder="怎么称呼你"
              maxLength={50}
            />
          </Field>

          <Field label="邮箱" hint="用于通知与找回密码">
            <Input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
            />
          </Field>

          {message ? (
            <div
              className={`rounded-xl border px-3.5 py-2.5 text-sm ${
                message.type === 'ok'
                  ? 'border-mint-400/30 bg-mint-400/10 text-mint-400'
                  : 'border-rose-500/30 bg-rose-500/10 text-rose-300'
              }`}
            >
              {message.text}
            </div>
          ) : null}

          <Button type="submit" disabled={saving}>
            {saving ? '保存中…' : '保存修改'}
          </Button>
        </form>
      </Card>

      <div ref={billingRef} className="space-y-6 scroll-mt-24">
        <PlanSummaryCard data={billing.data} loading={billing.loading} />
        <OrdersCard />
      </div>
      <AffiliateCard />

      <Card>
        <Button
          variant="outline"
          onClick={async () => {
            try {
              await api.logout();
            } catch {
              // ignore
            }
            clear();
            navigate('/');
          }}
        >
          退出登录
        </Button>
      </Card>
    </div>
  );
}
