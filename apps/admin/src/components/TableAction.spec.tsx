import { describe, it, expect, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { EditOutlined } from '@ant-design/icons';
import { TableAction } from './TableAction';

describe('TableAction', () => {
  it('渲染为图标按钮（hover 文字由 Tooltip 承载）', () => {
    const html = renderToStaticMarkup(
      <TableAction title="编辑" icon={<EditOutlined />} onClick={vi.fn()} />,
    );

    expect(html).toContain('ant-btn');
    expect(html).toContain('anticon-edit');
    // 按钮内不展示文字，避免表格操作列变宽
    expect(html).not.toContain('>编辑<');
  });

  it('danger 渲染危险态样式', () => {
    const html = renderToStaticMarkup(
      <TableAction title="删除" icon={<EditOutlined />} danger onClick={vi.fn()} />,
    );

    expect(html).toContain('ant-btn-dangerous');
  });

  it('disabled 渲染禁用态', () => {
    const html = renderToStaticMarkup(
      <TableAction title="填写" icon={<EditOutlined />} disabled />,
    );

    expect(html).toContain('disabled');
  });

  it('loading 渲染加载态', () => {
    const html = renderToStaticMarkup(
      <TableAction title="测试" icon={<EditOutlined />} loading />,
    );

    expect(html).toContain('ant-btn-loading');
  });

  it('带二次确认时正常渲染按钮', () => {
    const html = renderToStaticMarkup(
      <TableAction
        title="删除"
        icon={<EditOutlined />}
        danger
        confirm={{ title: '确认删除？', description: '不可恢复', onConfirm: vi.fn() }}
      />,
    );

    expect(html).toContain('ant-btn');
    expect(html).toContain('ant-btn-dangerous');
  });
});
