import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { AuthShell } from '@/components/AuthShell';
import { Button } from '@/components/ui/Button';
import { Field, Input } from '@/components/ui/Primitives';
import { api } from '@/lib/api';
import { usePlans } from '@/lib/use-plans';
import { useAuthStore } from '@/stores/auth';

export function RegisterPage() {
  const navigate = useNavigate();
  const setSession = useAuthStore((s) => s.setSession);
  const [params] = useSearchParams();

  // 推广码：从 /register?aff=CODE 带过来，注册那一刻绑定推荐关系（后端永久归属）
  const affiliateCode = params.get('aff')?.trim().toUpperCase() || undefined;
  // 从定价页跳过来时会带 plan，注册完直接把用户送回定价页继续下单
  const pendingPlan = params.get('plan');
  const { plans } = usePlans();
  const pendingPlanName = plans.find((plan) => plan.code === pendingPlan)?.name ?? pendingPlan;

  const [form, setForm] = useState({
    username: '',
    email: '',
    password: '',
    confirm: '',
  });
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const update = (key: keyof typeof form) => (value: string) =>
    setForm((prev) => ({ ...prev, [key]: value }));

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);

    if (form.username.trim().length < 3) {
      setError('用户名至少 3 个字符');
      return;
    }
    if (form.password.length < 8) {
      setError('密码至少 8 位');
      return;
    }
    // 与后端 password-policy 保持一致：只在前端挡一遍，最终以后端校验为准
    if (!/[a-zA-Z]/.test(form.password) || !/\d/.test(form.password)) {
      setError('密码需同时包含字母和数字');
      return;
    }
    if (form.password !== form.confirm) {
      setError('两次输入的密码不一致');
      return;
    }

    setLoading(true);
    try {
      const result = await api.register({
        username: form.username.trim(),
        password: form.password,
        email: form.email.trim() || undefined,
        affiliateCode,
      });
      setSession(result);
      navigate(pendingPlan ? '/pricing' : '/dashboard');
    } catch (err) {
      setError(err instanceof Error ? err.message : '注册失败');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell
      title="创建账号"
      footer={
        <>
          已有账号？{' '}
          <Link to="/login" className="text-brand-400 hover:underline">
            直接登录
          </Link>
        </>
      }
    >
      <form onSubmit={submit} className="space-y-4">
        {affiliateCode ? (
          <div className="rounded-xl border border-brand-500/30 bg-brand-500/10 px-3.5 py-2.5 text-xs text-brand-200">
            邀请码 <code className="font-mono">{affiliateCode}</code> 已生效
          </div>
        ) : null}

        {pendingPlan ? (
          <div className="rounded-xl border border-white/10 bg-white/[0.03] px-3.5 py-2.5 text-xs text-slate-300">
            已选套餐 <span className="font-medium text-white">{pendingPlanName}</span>
          </div>
        ) : null}

        <Field label="用户名" hint="字母、数字、下划线">
          <Input
            value={form.username}
            onChange={(e) => update('username')(e.target.value)}
            placeholder="alice"
            autoComplete="username"
            required
          />
        </Field>

        <Field label="邮箱" hint="选填">
          <Input
            type="email"
            value={form.email}
            onChange={(e) => update('email')(e.target.value)}
            placeholder="alice@example.com"
            autoComplete="email"
          />
        </Field>

        <Field label="密码" hint="至少 8 位，需含字母和数字">
          <Input
            type="password"
            value={form.password}
            onChange={(e) => update('password')(e.target.value)}
            placeholder="输入密码"
            autoComplete="new-password"
            required
          />
        </Field>

        <Field label="确认密码">
          <Input
            type="password"
            value={form.confirm}
            onChange={(e) => update('confirm')(e.target.value)}
            placeholder="再次输入密码"
            autoComplete="new-password"
            required
          />
        </Field>

        {error ? (
          <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-sm text-rose-300">
            {error}
          </div>
        ) : null}

        <Button type="submit" className="w-full" disabled={loading}>
          {loading ? '创建中…' : '创建账号'}
        </Button>

        <p className="text-center text-xs leading-relaxed text-slate-500">
          注册即表示同意服务条款与隐私政策
        </p>
      </form>
    </AuthShell>
  );
}
