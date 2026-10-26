import { useCallback, useEffect, useState } from 'react';
import { api, type SubscriptionInfo } from './api';

/**
 * 模块级缓存：AppLayout 顶栏、Dashboard、Settings 都会用到订阅信息，
 * 没有缓存时进入控制台会连打三次同一个接口。
 *
 * TTL 取 15 秒——足够覆盖「一次页面切换」，又短到支付回调后数据能自己刷新。
 */
const TTL_MS = 15_000;
let cache: { data: SubscriptionInfo; at: number } | null = null;

export function invalidateBilling() {
  cache = null;
}

export function useBilling() {
  const [data, setData] = useState<SubscriptionInfo | null>(cache?.data ?? null);
  const [loading, setLoading] = useState(!cache);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async (force = false) => {
    if (!force && cache && Date.now() - cache.at < TTL_MS) {
      setData(cache.data);
      setLoading(false);
      return;
    }

    setLoading(true);
    try {
      const info = await api.subscription();
      cache = { data: info, at: Date.now() };
      setData(info);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : '加载失败');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  return {
    data,
    loading,
    error,
    reload: () => reload(true),
  };
}
