import { describe, it, expect, beforeEach, vi } from 'vitest';

const { getUnreadCount } = vi.hoisted(() => ({
  getUnreadCount: vi.fn(),
}));

vi.mock('../api/notification', () => ({ getUnreadCount }));

import { useNotificationStore } from './notification';
import type { NotificationReceiverItem } from '../types/api';

describe('useNotificationStore', () => {
  beforeEach(() => {
    useNotificationStore.setState({ unreadCount: 0, latestNotifications: [] });
    getUnreadCount.mockReset();
  });

  it('fetchUnreadCount 写入未读数', async () => {
    getUnreadCount.mockResolvedValue({ count: 3 });

    await useNotificationStore.getState().fetchUnreadCount();

    expect(useNotificationStore.getState().unreadCount).toBe(3);
  });

  it('fetchUnreadCount 失败时静默保持原值', async () => {
    useNotificationStore.setState({ unreadCount: 2 });
    getUnreadCount.mockRejectedValue(new Error('network'));

    await expect(
      useNotificationStore.getState().fetchUnreadCount(),
    ).resolves.toBeUndefined();
    expect(useNotificationStore.getState().unreadCount).toBe(2);
  });

  it('incrementUnread 未读数 +1', () => {
    useNotificationStore.getState().incrementUnread();
    useNotificationStore.getState().incrementUnread();

    expect(useNotificationStore.getState().unreadCount).toBe(2);
  });

  it('setLatestNotifications 只保留最新 5 条', () => {
    const list = Array.from({ length: 7 }, (_, i) => ({
      id: `n${i}`,
    })) as NotificationReceiverItem[];

    useNotificationStore.getState().setLatestNotifications(list);

    expect(useNotificationStore.getState().latestNotifications).toHaveLength(5);
    expect(useNotificationStore.getState().latestNotifications[0].id).toBe('n0');
  });
});
