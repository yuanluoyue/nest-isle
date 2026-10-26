/**
 * 骨架屏基础块。
 * 用低透明度白 + animate-pulse，在 dark 主题下比转圈更能减少布局跳动：
 * 骨架的尺寸就是真实内容的尺寸，加载完成时不会「抖一下」。
 */
export function Skeleton({ className = '' }: { className?: string }) {
  return (
    <div
      aria-hidden
      className={`animate-pulse rounded-lg bg-white/8 ${className}`}
    />
  );
}

/** 内容区骨架：营销页与独立页面（登录/注册）路由切换时用 */
export function PageSkeleton() {
  return (
    <div className="mx-auto w-full max-w-6xl px-6 py-16" aria-busy="true">
      <Skeleton className="h-3 w-20" />
      <Skeleton className="mt-4 h-9 w-2/3 max-w-sm" />
      <Skeleton className="mt-4 h-4 w-full max-w-lg" />
      <Skeleton className="mt-2 h-4 w-4/5 max-w-md" />
      <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        <Skeleton className="h-40" />
        <Skeleton className="h-40" />
        <Skeleton className="h-40" />
      </div>
    </div>
  );
}

/** 控制台骨架：与 Dashboard 的卡片栅格对齐，切换 tab 时不跳版 */
export function DashboardSkeleton() {
  return (
    <div className="space-y-8" aria-busy="true">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <Skeleton className="h-3 w-20" />
          <Skeleton className="mt-2 h-7 w-40" />
        </div>
        <Skeleton className="h-6 w-28 rounded-full" />
      </div>
      <div className="grid gap-5 lg:grid-cols-3">
        <Skeleton className="h-60 lg:col-span-2" />
        <Skeleton className="h-60" />
      </div>
      <Skeleton className="h-64" />
    </div>
  );
}

/** 表单骨架：账户设置这类「左边表单右边说明」的页面 */
export function FormSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true">
      <Skeleton className="h-6 w-32" />
      <div className="space-y-5">
        {[0, 1, 2].map((i) => (
          <div key={i} className="space-y-2">
            <Skeleton className="h-3 w-16" />
            <Skeleton className="h-11 w-full" />
          </div>
        ))}
      </div>
      <Skeleton className="h-11 w-32" />
    </div>
  );
}
