import React from 'react';
import { Skeleton } from './ui';

/**
 * 路由级加载态。
 * 用骨架屏而不是 Spin：骨架占位尺寸接近真实内容，切换页面时不会出现
 * 「转圈 → 内容突然撑开」的布局抖动。
 */
const PageLoading: React.FC = () => (
  <div style={{ padding: 24 }} aria-busy="true">
    <Skeleton active title={{ width: 180 }} paragraph={{ rows: 2 }} />
    <div style={{ height: 32 }} />
    <Skeleton active title={false} paragraph={{ rows: 6 }} />
  </div>
);

export default PageLoading;
