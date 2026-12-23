import type { ReactNode } from 'react';
import { Button, Card, Table, type TableProps } from './ui';
import { ReloadOutlined } from '@ant-design/icons';

export interface DataTableProps<T extends object>
  extends Omit<TableProps<T>, 'dataSource' | 'pagination' | 'title'> {
  readonly dataSource: T[];
  readonly total?: number;
  readonly page?: number;
  readonly pageSize?: number;
  readonly onPageChange?: (page: number, pageSize: number) => void;
  /** 表格上方左侧的操作按钮（新增、导出等） */
  readonly toolbar?: ReactNode;
  /** 表格上方右侧、刷新按钮之前的附加操作（如刷新缓存） */
  readonly extra?: ReactNode;
  readonly onRefresh?: () => void;
  /** 工具条与表格之间的提示条（如批量操作栏） */
  readonly banner?: ReactNode;
  /** 默认开启分页；树形表传 false */
  readonly paginated?: boolean;
}

/**
 * 列表页统一表格：卡片容器 + 工具条 + 分页配置（每页条数、跳页、总数）。
 * 分页状态由调用方（通常来自 useListQuery）受控，刷新/分享 URL 后可还原。
 */
export function DataTable<T extends object>({
  dataSource,
  total,
  page,
  pageSize,
  onPageChange,
  toolbar,
  extra,
  onRefresh,
  banner,
  paginated = true,
  size = 'small',
  ...tableProps
}: DataTableProps<T>) {
  const showToolbar = Boolean(toolbar) || Boolean(extra) || Boolean(onRefresh);

  return (
    <Card className="data-table-card">
      {showToolbar && (
        <div className="data-table__toolbar">
          <div className="data-table__tools">{toolbar}</div>
          <div className="data-table__extra">
            {extra}
            {onRefresh && (
              <Button icon={<ReloadOutlined />} onClick={onRefresh}>
                刷新
              </Button>
            )}
          </div>
        </div>
      )}
      {banner}
      <Table<T>
        {...tableProps}
        size={size}
        dataSource={dataSource}
        pagination={
          paginated
            ? {
                current: page ?? 1,
                pageSize: pageSize ?? 10,
                total: total ?? dataSource.length,
                showSizeChanger: true,
                showQuickJumper: true,
                showTotal: (count) => `共 ${count} 条`,
                onChange: (nextPage, nextPageSize) =>
                  onPageChange?.(nextPage, nextPageSize),
              }
            : false
        }
      />
    </Card>
  );
}
