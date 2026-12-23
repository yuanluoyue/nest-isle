import { useCallback, useEffect, useRef, useState } from 'react';

export interface ApiDataState<T> {
  data: T | null;
  loading: boolean;
  error: Error | null;
  reload: () => void;
}

/**
 * 通用数据请求 hook：返回 { data, loading, error, reload }。
 * 自带竞态防护（组件卸载或依赖变化后丢弃旧请求结果），
 * 列表/详情页可以直接替换裸 useEffect + 三组 state。
 */
export function useApiData<T>(
  fetcher: () => Promise<T>,
  deps: readonly unknown[] = [],
): ApiDataState<T> {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);
  const [tick, setTick] = useState(0);
  const fetcherRef = useRef(fetcher);

  useEffect(() => {
    fetcherRef.current = fetcher;
  }, [fetcher]);

  const reload = useCallback(() => setTick((value) => value + 1), []);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError(null);
    fetcherRef
      .current()
      .then((result) => {
        if (alive) setData(result);
      })
      .catch((err: unknown) => {
        if (alive) {
          setError(err instanceof Error ? err : new Error(String(err)));
        }
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
    // 依赖由调用方以数组传入，语义与 useEffect deps 一致
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tick, ...deps]);

  return { data, loading, error, reload };
}
