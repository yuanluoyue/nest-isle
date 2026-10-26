import { Link } from 'react-router-dom';

export function NotFoundPage() {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center px-6 py-32 text-center">
      <p className="font-mono text-sm text-slate-500">404</p>
      <h1 className="mt-3 text-2xl font-semibold tracking-tight text-white">
        这个页面不存在
      </h1>
      <p className="mt-2 text-sm text-slate-400">
        链接可能过期了，或者你手抖漏了一个字符。
      </p>
      <Link
        to="/"
        className="mt-7 inline-flex h-11 items-center rounded-xl bg-brand-500 px-5 text-sm font-medium text-white transition hover:bg-brand-400"
      >
        回首页
      </Link>
    </div>
  );
}
