import React from 'react';
import { PageSkeleton } from './ui';

/**
 * 路由级加载态：骨架屏而不是 Spin，
 * 占位尺寸接近真实内容，切换页面时不会出现「转圈 → 内容突然撑开」的布局抖动。
 */
const PageLoading: React.FC = () => (
  <div style={{ padding: 24 }}>
    <PageSkeleton />
  </div>
);

export default PageLoading;
