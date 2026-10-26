import type { InputHTMLAttributes, ReactNode } from 'react';

export function Container({
  children,
  className = '',
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={`mx-auto w-full max-w-6xl px-6 ${className}`}>{children}</div>
  );
}

export function Card({
  children,
  className = '',
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={`glass rounded-2xl p-6 ${className}`}>{children}</div>
  );
}

export function Badge({
  children,
  tone = 'brand',
}: {
  children: ReactNode;
  tone?: 'brand' | 'mint' | 'muted';
}) {
  const tones = {
    brand: 'border-brand-500/30 bg-brand-500/10 text-brand-400',
    mint: 'border-mint-400/30 bg-mint-400/10 text-mint-400',
    muted: 'border-white/10 bg-white/5 text-slate-400',
  } as const;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium ${tones[tone]}`}
    >
      {children}
    </span>
  );
}

export function Field({
  label,
  hint,
  error,
  children,
}: {
  label: string;
  hint?: string;
  error?: string;
  children: ReactNode;
}) {
  return (
    <label className="block">
      <span className="mb-1.5 flex items-baseline justify-between text-sm text-slate-300">
        {label}
        {hint ? <span className="text-xs text-slate-500">{hint}</span> : null}
      </span>
      {children}
      {error ? <span className="mt-1 block text-xs text-rose-400">{error}</span> : null}
    </label>
  );
}

export function Input(props: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      {...props}
      className={`h-11 w-full rounded-xl border border-white/10 bg-white/[0.03] px-3.5 text-[15px] text-slate-100 placeholder:text-slate-500 outline-none transition focus:border-brand-500/60 focus:bg-white/[0.05] focus:ring-4 focus:ring-brand-500/10 ${props.className ?? ''}`}
    />
  );
}

export function Divider({ className = '' }: { className?: string }) {
  return <div className={`h-px w-full bg-white/8 ${className}`} />;
}
