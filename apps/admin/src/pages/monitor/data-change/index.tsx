import { useState, useEffect, useCallback } from 'react';
import {
  Table,
  Card,
  Button,
  Input,
  Select,
  Space,
  Tag,
  Row,
  Col,
  Typography,
  Empty,
} from 'antd';
import { ReloadOutlined } from '@ant-design/icons';
import type { ColumnsType } from 'antd/es/table';
import type { DataChangeItem, QueryDataChangeParams } from '../../../types/api';
import { getDataChangeList } from '../../../api/data-change';

const actionMap: Record<string, { color: string; text: string }> = {
  create: { color: 'green', text: '新增' },
  update: { color: 'blue', text: '修改' },
  delete: { color: 'red', text: '删除' },
};

/** 表格里只放常用的中文表名，没映射到的直接显示原表名 */
const tableLabelMap: Record<string, string> = {
  sys_user: '用户',
  sys_role: '角色',
  sys_dept: '部门',
  sys_plan: '套餐',
};

function renderValue(value: unknown): string {
  if (value === null || value === undefined || value === '') {
    return '空';
  }
  if (typeof value === 'object') {
    return JSON.stringify(value);
  }
  return String(value);
}

const DataChangePage = () => {
  const [data, setData] = useState<DataChangeItem[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [query, setQuery] = useState<QueryDataChangeParams>({
    page: 1,
    pageSize: 20,
  });

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getDataChangeList(query);
      setData(res.list);
      setTotal(res.total);
    } catch {
      // 拦截器已提示
    } finally {
      setLoading(false);
    }
  }, [query]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const columns: ColumnsType<DataChangeItem> = [
    {
      title: '时间',
      dataIndex: 'createdAt',
      width: 180,
      render: (v: string) => new Date(v).toLocaleString(),
    },
    {
      title: '对象',
      dataIndex: 'tableName',
      width: 180,
      render: (_, record) => (
        <Space direction="vertical" size={0}>
          <span>{tableLabelMap[record.tableName] ?? record.tableName}</span>
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            {record.recordLabel ?? record.recordId.slice(0, 8)}
          </Typography.Text>
        </Space>
      ),
    },
    {
      title: '动作',
      dataIndex: 'action',
      width: 90,
      render: (v: string) => {
        const item = actionMap[v] ?? { color: 'default', text: v };
        return <Tag color={item.color}>{item.text}</Tag>;
      },
    },
    {
      title: '变更字段数',
      dataIndex: 'changes',
      width: 110,
      render: (changes: DataChangeItem['changes']) => changes?.length ?? 0,
    },
    {
      title: '操作人',
      dataIndex: 'operatorName',
      width: 140,
      render: (v: string | null) => v ?? '-',
    },
    { title: 'IP', dataIndex: 'ip', width: 140 },
    { title: '备注', dataIndex: 'remark', ellipsis: true },
  ];

  return (
    <div>
      <Card style={{ marginBottom: 16 }}>
        <Row gutter={16}>
          <Col>
            <Select
              placeholder="对象"
              value={query.tableName}
              onChange={(v) =>
                setQuery((prev) => ({ ...prev, tableName: v, page: 1 }))
              }
              allowClear
              style={{ width: 160 }}
              options={Object.entries(tableLabelMap).map(([value, label]) => ({
                label,
                value,
              }))}
            />
          </Col>
          <Col>
            <Select
              placeholder="动作"
              value={query.action}
              onChange={(v) =>
                setQuery((prev) => ({ ...prev, action: v, page: 1 }))
              }
              allowClear
              style={{ width: 120 }}
              options={[
                { label: '新增', value: 'create' },
                { label: '修改', value: 'update' },
                { label: '删除', value: 'delete' },
              ]}
            />
          </Col>
          <Col>
            <Input
              placeholder="记录 ID"
              value={query.recordId}
              onChange={(e) =>
                setQuery((prev) => ({
                  ...prev,
                  recordId: e.target.value || undefined,
                }))
              }
              allowClear
              style={{ width: 280 }}
            />
          </Col>
          <Col>
            <Space>
              <Button type="primary" onClick={() => setQuery((p) => ({ ...p, page: 1 }))}>
                搜索
              </Button>
              <Button onClick={() => setQuery({ page: 1, pageSize: 20 })}>
                重置
              </Button>
            </Space>
          </Col>
        </Row>
      </Card>

      <Card>
        <div
          style={{
            marginBottom: 16,
            display: 'flex',
            justifyContent: 'space-between',
          }}
        >
          <Typography.Text type="secondary">
            记录字段级修改，用于回答「这个值是谁在什么时候改的」
          </Typography.Text>
          <Button icon={<ReloadOutlined />} onClick={fetchData}>
            刷新
          </Button>
        </div>

        <Table<DataChangeItem>
          rowKey="id"
          columns={columns}
          dataSource={data}
          loading={loading}
          scroll={{ x: 1000 }}
          expandable={{
            expandRowByClick: true,
            expandedRowRender: (record) => {
              const changes = record.changes ?? [];
              if (!changes.length) {
                return <Empty description="没有字段级差异" />;
              }
              return (
                <table style={{ width: '100%', fontSize: 13 }}>
                  <thead>
                    <tr style={{ color: '#888', textAlign: 'left' }}>
                      <th style={{ width: 160, padding: '4px 8px' }}>字段</th>
                      <th style={{ padding: '4px 8px' }}>改前</th>
                      <th style={{ padding: '4px 8px' }}>改后</th>
                    </tr>
                  </thead>
                  <tbody>
                    {changes.map((item) => (
                      <tr key={item.field}>
                        <td style={{ padding: '4px 8px' }}>
                          {item.label ?? item.field}
                        </td>
                        <td style={{ padding: '4px 8px', color: '#cf1322' }}>
                          {renderValue(item.before)}
                        </td>
                        <td style={{ padding: '4px 8px', color: '#389e0d' }}>
                          {renderValue(item.after)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              );
            },
          }}
          pagination={{
            current: query.page,
            pageSize: query.pageSize,
            total,
            showSizeChanger: true,
            showTotal: (t) => `共 ${t} 条`,
            onChange: (page, pageSize) =>
              setQuery((prev) => ({ ...prev, page, pageSize })),
          }}
        />
      </Card>
    </div>
  );
};

export default DataChangePage;
