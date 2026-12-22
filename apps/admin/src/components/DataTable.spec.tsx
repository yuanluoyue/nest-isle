import { describe, it, expect, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { DataTable } from './DataTable';

interface Row {
  id: string;
  name: string;
}

const columns = [
  { title: '名称', dataIndex: 'name' },
];

describe('DataTable', () => {
  it('渲染卡片、工具条、附加操作与刷新按钮', () => {
    const html = renderToStaticMarkup(
      <DataTable<Row>
        rowKey="id"
        columns={columns}
        dataSource={[{ id: '1', name: 'Alice' }]}
        total={1}
        page={1}
        pageSize={10}
        toolbar={<button type="button">新增</button>}
        extra={<button type="button">刷新缓存</button>}
        onRefresh={vi.fn()}
      />,
    );

    expect(html).toContain('ant-card');
    expect(html).toContain('新增');
    expect(html).toContain('刷新缓存');
    expect(html).toContain('刷新');
    expect(html).toContain('Alice');
    expect(html).toContain('共 1 条');
  });

  it('渲染 banner 插槽', () => {
    const html = renderToStaticMarkup(
      <DataTable<Row>
        rowKey="id"
        columns={columns}
        dataSource={[]}
        banner={<div data-testid="batch-bar">已选 2 项</div>}
      />,
    );

    expect(html).toContain('batch-bar');
    expect(html).toContain('已选 2 项');
  });

  it('没有工具条/刷新时不渲染工具条容器', () => {
    const html = renderToStaticMarkup(
      <DataTable<Row>
        rowKey="id"
        columns={columns}
        dataSource={[]}
      />,
    );

    expect(html).not.toContain('刷新');
    expect(html).not.toContain('justify-content:space-between');
  });

  it('paginated=false 时不渲染分页器', () => {
    const html = renderToStaticMarkup(
      <DataTable<Row>
        rowKey="id"
        columns={columns}
        dataSource={[{ id: '1', name: 'Alice' }]}
        paginated={false}
      />,
    );

    expect(html).not.toContain('ant-pagination');
  });

  it('默认展示分页并显示总数', () => {
    const html = renderToStaticMarkup(
      <DataTable<Row>
        rowKey="id"
        columns={columns}
        dataSource={[{ id: '1', name: 'Alice' }]}
        total={30}
        page={2}
      />,
    );

    expect(html).toContain('ant-pagination');
    expect(html).toContain('共 30 条');
  });
});
