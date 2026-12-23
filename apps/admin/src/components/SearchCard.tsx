import type { ReactNode } from 'react';
import { Card, Row } from './ui';

/** 列表页顶部筛选区：统一卡片间距与栅格换行 */
export function SearchCard({ children }: { readonly children: ReactNode }) {
  return (
    <Card className="search-card" style={{ marginBottom: 16 }}>
      <Row gutter={[16, 16]} align="middle">
        {children}
      </Row>
    </Card>
  );
}
