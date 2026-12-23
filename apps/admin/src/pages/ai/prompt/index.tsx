import { useState, useEffect, useCallback } from 'react';
import {
  Button,
  Input,
  Select,
  Space,
  Modal,
  Form,
  message,
  Row,
  Col,
  InputNumber,
  Badge,
  Switch,
  Tag,
  Popconfirm,
} from '../../../components/ui';
import {
  PlusOutlined,
  EditOutlined,
  DeleteOutlined,
  ClearOutlined,
} from '@ant-design/icons';
import type { ColumnsType } from 'antd/es/table';
import type { AiPromptItem, QueryAiPromptParams, CreateAiPromptParams, UpdateAiPromptParams } from '../../../types/api';
import {
  getPromptList,
  createPrompt,
  updatePrompt,
  deletePrompt,
  clearSeedPrompts,
} from '../../../api/ai-prompt';
import { useListQuery } from '../../../hooks/useListQuery';
import { DataTable } from '../../../components/DataTable';
import { SearchCard } from '../../../components/SearchCard';
import { TableAction } from '../../../components/TableAction';
import { actionColumnWidth } from '../../../utils/table';

const PromptPage = () => {
  const [data, setData] = useState<AiPromptItem[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [query, setQuery] = useListQuery<QueryAiPromptParams>(
    { page: 1, pageSize: 10 },
    { numbers: ['enabled'] },
  );

  // 弹窗
  const [modalOpen, setModalOpen] = useState(false);
  const [editRecord, setEditRecord] = useState<AiPromptItem | null>(null);
  const [modalLoading, setModalLoading] = useState(false);
  const [form] = Form.useForm();

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getPromptList(query);
      setData(res.list);
      setTotal(res.total);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, [query]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleSearch = () => {
    setQuery((prev) => ({ ...prev, page: 1 }));
  };

  const handleReset = () => {
    setQuery({ page: 1, pageSize: 10 });
  };

  const handleAdd = () => {
    setEditRecord(null);
    form.resetFields();
    form.setFieldsValue({ enabled: 0, version: 1 });
    setModalOpen(true);
  };

  const handleEdit = (record: AiPromptItem) => {
    setEditRecord(record);
    form.setFieldsValue({
      code: record.code ?? '',
      name: record.name ?? '',
      content: record.content ?? '',
      version: record.version ?? 1,
      enabledSwitch: record.enabled === 0,
      remark: record.remark ?? '',
    });
    setModalOpen(true);
  };

  const handleModalOk = async () => {
    try {
      const values = await form.validateFields();
      const { enabledSwitch, ...rest } = values;
      const payload = { ...rest, enabled: enabledSwitch ? 0 : 1 };
      setModalLoading(true);
      if (editRecord) {
        await updatePrompt(editRecord.id, payload as UpdateAiPromptParams);
        message.success('更新成功');
      } else {
        await createPrompt(payload as CreateAiPromptParams);
        message.success('创建成功');
      }
      setModalOpen(false);
      fetchData();
    } catch (err: any) {
      if (err?.errorFields) return;
    } finally {
      setModalLoading(false);
    }
  };

  const handleClearSeed = async () => {
    setClearing(true);
    try {
      const res = await clearSeedPrompts();
      message.success(`已清理 ${res.deleted} 个演示 Prompt`);
      fetchData();
    } catch {
      // 拦截器已提示
    } finally {
      setClearing(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deletePrompt(id);
      message.success('删除成功');
      fetchData();
    } catch {
      // ignore
    }
  };

  const columns: ColumnsType<AiPromptItem> = [
    { title: '编码', dataIndex: 'code', width: 160 },
    {
      title: '名称',
      dataIndex: 'name',
      width: 220,
      render: (_, record) => (
        <Space size={6}>
          <span>{record.name}</span>
          {record.seedKey ? <Tag color="gold">演示数据</Tag> : null}
        </Space>
      ),
    },
    { title: '版本', dataIndex: 'version', width: 80 },
    {
      title: '启用',
      dataIndex: 'enabled',
      width: 80,
      render: (v) => (
        <Badge status={v === 0 ? 'success' : 'default'} text={v === 0 ? '启用' : '禁用'} />
      ),
    },
    { title: '备注', dataIndex: 'remark', ellipsis: true },
    {
      title: '操作',
      width: actionColumnWidth(2),
      fixed: 'right',
      render: (_, record) => (
        <Space size={0}>
          <TableAction title="编辑" icon={<EditOutlined />} onClick={() => handleEdit(record)} />
          <TableAction
            title="删除"
            icon={<DeleteOutlined />}
            danger
            confirm={{ title: '确认删除？', onConfirm: () => handleDelete(record.id) }}
          />
        </Space>
      ),
    },
  ];

  return (
    <div>
      <SearchCard>
        <Col>
          <Input
            placeholder="编码"
            value={query.code ?? ''}
            onChange={(e) => setQuery((prev) => ({ ...prev, code: e.target.value || undefined }))}
            onPressEnter={handleSearch}
            allowClear
            style={{ width: 160 }}
          />
        </Col>
        <Col>
          <Input
            placeholder="名称"
            value={query.name ?? ''}
            onChange={(e) => setQuery((prev) => ({ ...prev, name: e.target.value || undefined }))}
            onPressEnter={handleSearch}
            allowClear
            style={{ width: 160 }}
          />
        </Col>
        <Col>
          <Select
            placeholder="启用状态"
            value={query.enabled}
            onChange={(v) => setQuery((prev) => ({ ...prev, enabled: v }))}
            allowClear
            style={{ width: 120 }}
            options={[
              { label: '启用', value: 0 },
              { label: '禁用', value: 1 },
            ]}
          />
        </Col>
        <Col>
          <Space>
            <Button type="primary" onClick={handleSearch}>搜索</Button>
            <Button onClick={handleReset}>重置</Button>
          </Space>
        </Col>
      </SearchCard>

      <DataTable<AiPromptItem>
        rowKey="id"
        columns={columns}
        dataSource={data}
        loading={loading}
        scroll={{ x: 700 }}
        page={query.page}
        pageSize={query.pageSize}
        total={total}
        onPageChange={(page, pageSize) => setQuery((prev) => ({ ...prev, page, pageSize }))}
        onRefresh={fetchData}
        toolbar={
          <Space>
            <Button type="primary" icon={<PlusOutlined />} onClick={handleAdd}>新增</Button>
            <Popconfirm
              title="清理演示 Prompt？"
              description="会删除所有 seed 写入的 Prompt，业务自建的不受影响"
              onConfirm={handleClearSeed}
            >
              <Button danger icon={<ClearOutlined />} loading={clearing}>
                清理演示数据
              </Button>
            </Popconfirm>
          </Space>
        }
      />

      <Modal
        title={editRecord ? '编辑 Prompt' : '新增 Prompt'}
        open={modalOpen}
        onOk={handleModalOk}
        onCancel={() => setModalOpen(false)}
        confirmLoading={modalLoading}
        width={640}
        destroyOnHidden
      >
        <Form form={form} layout="vertical">
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item name="code" label="编码" rules={[{ required: true, message: '请输入编码' }]}>
                <Input placeholder="请输入编码" disabled={!!editRecord} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="name" label="名称" rules={[{ required: true, message: '请输入名称' }]}>
                <Input placeholder="请输入名称" />
              </Form.Item>
            </Col>
          </Row>
          <Form.Item name="content" label="内容" rules={[{ required: true, message: '请输入内容' }]}>
            <Input.TextArea rows={6} placeholder="请输入 Prompt 内容" />
          </Form.Item>
          <Row gutter={16}>
            <Col span={8}>
              <Form.Item name="version" label="版本" initialValue={1}>
                <InputNumber min={1} style={{ width: '100%' }} />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item name="enabledSwitch" label="启用" valuePropName="checked" initialValue={true}>
                <Switch checkedChildren="启用" unCheckedChildren="禁用" />
              </Form.Item>
            </Col>
          </Row>
          <Form.Item name="remark" label="备注">
            <Input.TextArea rows={3} maxLength={500} showCount placeholder="请输入备注" />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
};

export default PromptPage;
