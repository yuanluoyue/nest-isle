import { useCallback, useMemo, type Dispatch, type SetStateAction } from 'react';
import { useSearchParams } from 'react-router-dom';

export type ListQueryRecord = Record<string, unknown>;

export interface ListQueryOptions {
  /** 需要按数字解析的字段；page / pageSize 默认已包含 */
  readonly numbers?: readonly string[];
  /** 需要按布尔解析的字段，仅 'true' 视为 true */
  readonly booleans?: readonly string[];
}

const DEFAULT_NUMBER_KEYS = ['page', 'pageSize'];

/**
 * 把 URL query 解析成列表查询对象：缺省字段回退到 defaults，
 * 数字 / 布尔按 options 转换，空值直接忽略。
 */
export const parseListQuery = <T extends object>(
  search: string,
  defaults: T,
  options: ListQueryOptions = {},
): T => {
  const numbers = new Set([...DEFAULT_NUMBER_KEYS, ...(options.numbers ?? [])]);
  const booleans = new Set(options.booleans ?? []);
  const result: ListQueryRecord = { ...(defaults as ListQueryRecord) };

  for (const [key, raw] of new URLSearchParams(search)) {
    if (!raw) continue;
    if (numbers.has(key)) {
      const value = Number(raw);
      if (Number.isFinite(value)) result[key] = value;
    } else if (booleans.has(key)) {
      result[key] = raw === 'true';
    } else {
      result[key] = raw;
    }
  }

  return result as unknown as T;
};

/**
 * 把查询对象写成 query string：与默认值相同的字段不写入，空值不写入。
 * 列表页的 query string 整体由这里接管。
 */
export const buildListSearch = <T extends object>(
  defaults: T,
  next: T,
): string => {
  const params = new URLSearchParams();
  const defaultRecord = defaults as ListQueryRecord;
  for (const [key, value] of Object.entries(next)) {
    if (value === undefined || value === null || value === '' || value === defaultRecord[key]) {
      continue;
    }
    params.set(key, String(value));
  }
  return params.toString();
};

/**
 * 列表页查询状态：筛选条件、页码与 URL 双向同步，刷新/复制链接后仍能还原。
 * 写入使用 replace，避免每次输入都堆一条浏览器历史。
 */
export function useListQuery<T extends object>(
  defaults: T,
  options: ListQueryOptions = {},
): [T, Dispatch<SetStateAction<T>>] {
  const [searchParams, setSearchParams] = useSearchParams();
  const search = searchParams.toString();
  // defaults / options 每次渲染都是新字面量，用序列化结果做依赖，保证 query 引用稳定
  const defaultsKey = JSON.stringify(defaults);
  const optionsKey = JSON.stringify(options);

  const query = useMemo(
    () =>
      parseListQuery<T>(
        search,
        JSON.parse(defaultsKey) as T,
        JSON.parse(optionsKey) as ListQueryOptions,
      ),
    [search, defaultsKey, optionsKey],
  );

  const setQuery = useCallback<Dispatch<SetStateAction<T>>>(
    (updater) => {
      const parsedDefaults = JSON.parse(defaultsKey) as T;
      const parsedOptions = JSON.parse(optionsKey) as ListQueryOptions;
      const current = parseListQuery<T>(window.location.search, parsedDefaults, parsedOptions);
      const next =
        typeof updater === 'function' ? (updater as (prev: T) => T)(current) : updater;
      const nextSearch = buildListSearch(parsedDefaults, next);
      setSearchParams(new URLSearchParams(nextSearch), { replace: true });
    },
    [setSearchParams, defaultsKey, optionsKey],
  );

  return [query, setQuery];
}
