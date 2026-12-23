/**
 * 面包屑右侧「最近访问」小标签的纯逻辑（对齐 autumnwater console-kit）。
 *
 * URL 是唯一事实源：这里只维护「最近去过哪些页」的可序列化快照，
 * 标签点击就是一次普通 navigate，不缓存页面实例。
 */
export interface RecentView {
  readonly path: string;
  readonly title: string;
}

/** 首页固定占一位，其余最近访问最多四位。 */
export const MAX_RECENT_VIEWS = 5;

export const RECENT_VIEWS_KEY = 'admin.recent-views';

export const recordRecentView = (
  views: readonly RecentView[],
  view: RecentView,
  homePath: string,
  limit: number = MAX_RECENT_VIEWS,
): readonly RecentView[] => {
  if (!view.path) return views;
  const max = Math.max(1, limit);
  const home =
    view.path === homePath
      ? { path: homePath, title: view.title }
      : views.find((candidate) => candidate.path === homePath);
  const others = views.filter(
    (candidate) => candidate.path !== homePath && candidate.path !== view.path,
  );
  if (view.path !== homePath) others.push(view);
  const room = home ? max - 1 : max;
  const kept = room <= 0 ? [] : others.slice(-room);
  return home ? [home, ...kept] : kept;
};

export const removeRecentView = (
  views: readonly RecentView[],
  path: string,
  homePath: string,
): readonly RecentView[] =>
  path === homePath ? views : views.filter((candidate) => candidate.path !== path);

export const parseRecentViews = (
  raw: string | null,
  homePath: string,
  isKnownPath: (path: string) => boolean,
  limit: number = MAX_RECENT_VIEWS,
): readonly RecentView[] => {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const max = Math.max(1, limit);
    const valid: RecentView[] = [];
    for (const item of parsed) {
      if (!item || typeof item !== 'object') continue;
      const candidate = item as { path?: unknown; title?: unknown };
      if (typeof candidate.path !== 'string' || typeof candidate.title !== 'string') {
        continue;
      }
      if (!candidate.path.startsWith('/') || !isKnownPath(candidate.path)) continue;
      if (valid.some((view) => view.path === candidate.path)) continue;
      valid.push({ path: candidate.path, title: candidate.title.slice(0, 40) });
    }
    const home = valid.find((view) => view.path === homePath);
    const room = home ? max - 1 : max;
    const others = room <= 0 ? [] : valid.filter((view) => view.path !== homePath).slice(-room);
    return home ? [home, ...others] : others;
  } catch {
    return [];
  }
};
