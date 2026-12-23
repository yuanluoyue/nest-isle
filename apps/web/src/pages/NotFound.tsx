import { Link } from 'react-router-dom';

export function NotFoundPage() {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center px-6 py-32 text-center">
      <p className="font-mono text-sm text-slate-400">404</p>
      <h1 className="mt-3 text-2xl font-semibold tracking-tight text-slate-900">
        这个页面不存在
      </h1>
      <Link
        to="/"
        className="mt-7 inline-flex h-11 items-center rounded-xl bg-brand-500 px-5 text-sm font-medium text-white transition hover:bg-brand-600"
      >
        回首页
      </Link>
    </div>
  );
}
