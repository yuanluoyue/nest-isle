import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { BRAND } from '@/lib/config';
import { Logo } from './SiteChrome';

export function AuthShell({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
  footer: ReactNode;
}) {
  return (
    <div className="flex min-h-screen bg-white">
      {/* 表单区 */}
      <div className="flex w-full flex-col justify-center px-6 py-12 lg:w-[52%] lg:px-16">
        <div className="mx-auto w-full max-w-sm">
          <Logo className="mb-10" />
          <h1 className="text-[26px] font-semibold tracking-tight text-slate-900">
            {title}
          </h1>
          {subtitle ? (
            <p className="mt-2 text-sm text-slate-600">{subtitle}</p>
          ) : null}

          <div className="mt-8">{children}</div>

          <div className="mt-6 text-sm text-slate-500">{footer}</div>
        </div>
      </div>

      {/* 装饰区 */}
      <div className="relative hidden flex-1 overflow-hidden border-l border-slate-200 bg-slate-50 lg:block">
        <div className="absolute inset-0 grid-bg opacity-60" />
        <div className="absolute -top-32 left-1/3 h-[420px] w-[420px] rounded-full bg-brand-500/10 blur-[120px]" />
        <div className="absolute bottom-0 right-0 h-[320px] w-[320px] rounded-full bg-mint-400/15 blur-[120px]" />

        <div className="relative flex h-full flex-col justify-between p-14">
          <p className="max-w-sm text-[22px] leading-snug font-medium text-slate-900/90">
            「{BRAND.tagline}」
          </p>

          <div className="space-y-3">
            {[
              '双 Token + Redis 会话，多副本不掉登录',
              'RBAC 权限与审计日志默认开启',
              '指标 / 日志 / 链路一个开关切换',
            ].map((item) => (
              <div
                key={item}
                className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-700 shadow-sm"
              >
                <span className="h-1.5 w-1.5 rounded-full bg-mint-500" />
                {item}
              </div>
            ))}
          </div>

          <Link to="/" className="text-xs text-slate-500 hover:text-slate-900">
            ← 返回首页
          </Link>
        </div>
      </div>
    </div>
  );
}
