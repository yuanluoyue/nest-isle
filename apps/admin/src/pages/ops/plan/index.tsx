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
  Typography,
  Alert,
  Tag,
  Popconfirm,
} from '../../../components/ui';
import {
  PlusOutlined,
  EditOutlined,
  DeleteOutlined,
  CloudUploadOutlined,
  CloudDownloadOutlined,
  ClearOutlined,
} from '@ant-design/icons';
import type { ColumnsType } from 'antd/es/table';
import type {
  PlanItem,
  QueryPlanParams,
  CreatePlanParams,
  UpdatePlanParams,
} from '../../../types/api';
import {
  getPlanList,
  createPlan,
  updatePlan,
  deletePlan,
  clearSeedPlans,
} from '../../../api/plan';
import { useListQuery } from '../../../hooks/useListQuery';
import { DataTable } from '../../../components/DataTable';
import { SearchCard } from '../../../components/SearchCard';
import { TableAction } from '../../../components/TableAction';
import { actionColumnWidth } from '../../../utils/table';

/** 分 → 元，只用于展示 */
const fenToYuan = (fen: number | null | undefined) =>
  ((fen ?? 0) / 100).toFixed(2);

/** 表单里填的是元，提交时换成分。钱一律整数存，不做浮点运算。 */
const yuanToFen = (yuan: number | null | undefined) =>
  Math.round((yuan ?? 0) * 100);

const PlanPage = () => {
  const [data, setData] = useState<PlanItem[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [query, setQuery] = useListQuery<QueryPlanParams>(
    { page: 1, pageSize: 10 },
    { numbers: ['status'] },
  );

  const [modalOpen, setModalOpen] = useState(false);
  const [editRecord, setEditRecord] = useState<PlanItem | null>(null);
  const [modalLoading, setModalLoading] = useState(false);
  const [form] = Form.useForm();

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getPlanList(query);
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

  const handleSearch = () => {
    setQuery((prev) => ({ ...prev, page: 1 }));
  };

  const handleReset = () => {
    setQuery({ page: 1, pageSize: 10 });
  };

  const handleAdd = () => {
    setEditRecord(null);
    form.resetFields();
    form.setFieldsValue({
      status: 0,
      sort: 0,
      maxMembers: 1,
      priceMonthlyYuan: 0,
      priceYearlyYuan: 0,
      creditsPerCycle: 0,
      features: [],
    });
    setModalOpen(true);
  };

  const handleEdit = (record: PlanItem) => {
    setEditRecord(record);
    form.setFieldsValue({
      code: record.code,
      name: record.name,
      description: record.description ?? '',
      priceMonthlyYuan: (record.priceMonthly ?? 0) / 100,
      priceYearlyYuan: (record.priceYearly ?? 0) / 100,
      creditsPerCycle: record.creditsPerCycle ?? 0,
      maxMembers: record.maxMembers ?? 1,
      features: record.features ?? [],
      sort: record.sort ?? 0,
      status: record.status ?? 0,
    });
    setModalOpen(true);
  };

  const handleModalOk = async () => {
    try {
      const values = await form.validateFields();
      const { priceMonthlyYuan, priceYearlyYuan, ...rest } = values;
      const payload = {
        ...rest,
        priceMonthly: yuanToFen(priceMonthlyYuan),
        priceYearly: yuanToFen(priceYearlyYuan),
      };

      setModalLoading(true);
      if (editRecord) {
        await updatePlan(editRecord.id, payload as UpdatePlanParams);
        message.success('更新成功');
      } else {
        await createPlan(payload as CreatePlanParams);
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

  /** 上下架只是改 status，不需要弹窗，改完立刻刷新生效 */
  const handleToggleStatus = async (record: PlanItem) => {
    try {
      await updatePlan(record.id, { status: record.status === 0 ? 1 : 0 });
      message.success(record.status === 0 ? '已下架' : '已上架');
      fetchData();
    } catch {
      // 拦截器已提示
    }
  };

  const handleClearSeed = async () => {
    setClearing(true);
    try {
      const res = await clearSeedPlans();
      message.success(`已清理 ${res.deleted} 个演示套餐`);
      if (res.skipped.length > 0) {
        Modal.warning({
          title: '部分演示套餐未清理',
          width: 520,
          content: res.skipped
            .map((item) => `${item.name}（${item.code}）：${item.reason}`)
            .join('；'),
        });
      }
      fetchData();
    } catch {
      // 拦截器已提示
    } finally {
      setClearing(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deletePlan(id);
      message.success('删除成功');
      fetchData();
    } catch {
      // 拦截器已提示
    }
  };

  const columns: ColumnsType<PlanItem> = [
    {
      title: '套餐',
      dataIndex: 'name',
      width: 200,
      render: (_, record) => (
        <Space orientation="vertical" size={0}>
          <Space size={6}>
            <Typography.Text strong>{record.name}</Typography.Text>
            {record.seedKey ? <Tag color="gold">演示数据</Tag> : null}
          </Space>
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            {record.code}
          </Typography.Text>
        </Space>
      ),
    },
    {
      title: '月付 / 年付',
      dataIndex: 'priceMonthly',
      width: 150,
      render: (_, record) =>
        record.priceMonthly === 0 && record.priceYearly === 0 ? (
          <Badge status="default" text="免费" />
        ) : (
          <Space orientation="vertical" size={0}>
            <span>¥{fenToYuan(record.priceMonthly)} / 月</span>
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              ¥{fenToYuan(record.priceYearly)} / 年
            </Typography.Text>
          </Space>
        ),
    },
    {
      title: '周期额度',
      dataIndex: 'creditsPerCycle',
      width: 110,
      render: (v: number) =>
        v === 0 ? <span>不限量</span> : v.toLocaleString(),
    },
    { title: '成员数', dataIndex: 'maxMembers', width: 80 },
    {
      title: '生效订阅',
      dataIndex: 'activeSubscriptions',
      width: 100,
      render: (v: number) =>
        v > 0 ? <Badge color="blue" text={`${v} 个`} /> : <span>-</span>,
    },
    {
      title: '状态',
      dataIndex: 'status',
      width: 90,
      render: (v: number) => (
        <Badge
          status={v === 0 ? 'success' : 'default'}
          text={v === 0 ? '上架' : '下架'}
        />
      ),
    },
    { title: '排序', dataIndex: 'sort', width: 70 },
    {
      title: '操作',
      width: actionColumnWidth(3),
      fixed: 'right',
      render: (_, record) => (
        <Space size={0}>
          <TableAction title="编辑" icon={<EditOutlined />} onClick={() => handleEdit(record)} />
          <TableAction
            title={record.status === 0 ? '下架' : '上架'}
            icon={
              record.status === 0 ? <CloudDownloadOutlined /> : <CloudUploadOutlined />
            }
            confirm={{
              title: record.status === 0 ? '下架该套餐？' : '上架该套餐？',
              description:
                record.status === 0
                  ? '定价页将不再展示，已付费用户的订阅不受影响'
                  : '上架后会立即出现在定价页',
              onConfirm: () => handleToggleStatus(record),
            }}
          />
          <TableAction
            title="删除"
            icon={<DeleteOutlined />}
            danger
            confirm={{
              title: '确认删除？',
              description:
                record.activeSubscriptions > 0
                  ? `还有 ${record.activeSubscriptions} 个生效订阅，删除会被拒绝`
                  : '仅未产生过订单的套餐可删除',
              onConfirm: () => handleDelete(record.id),
            }}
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
            placeholder="名称或标识"
            value={query.keyword ?? ''}
            onChange={(e) =>
              setQuery((prev) => ({
                ...prev,
                keyword: e.target.value || undefined,
              }))
            }
            onPressEnter={handleSearch}
            allowClear
            style={{ width: 200 }}
          />
        </Col>
        <Col>
          <Select
            placeholder="状态"
            value={query.status}
            onChange={(v) => setQuery((prev) => ({ ...prev, status: v }))}
            allowClear
            style={{ width: 120 }}
            options={[
              { label: '上架', value: 0 },
              { label: '下架', value: 1 },
            ]}
          />
        </Col>
        <Col>
          <Space>
            <Button type="primary" onClick={handleSearch}>
              搜索
            </Button>
            <Button onClick={handleReset}>重置</Button>
          </Space>
        </Col>
      </SearchCard>

      <DataTable<PlanItem>
        rowKey="id"
        columns={columns}
        dataSource={data}
        loading={loading}
        scroll={{ x: 900 }}
        page={query.page}
        pageSize={query.pageSize}
        total={total}
        onPageChange={(page, pageSize) =>
          setQuery((prev) => ({ ...prev, page, pageSize }))
        }
        onRefresh={fetchData}
        toolbar={
          <Space>
            <Button type="primary" icon={<PlusOutlined />} onClick={handleAdd}>
              新增套餐
            </Button>
            <Popconfirm
              title="清理演示套餐？"
              description="会删除所有 seed 写入的套餐；有生效订阅或历史订单的会跳过"
              onConfirm={handleClearSeed}
            >
              <Button
                danger
                icon={<ClearOutlined />}
                loading={clearing}
              >
                清理演示数据
              </Button>
            </Popconfirm>
          </Space>
        }
      />

      <Modal
        title={editRecord ? '编辑套餐' : '新增套餐'}
        open={modalOpen}
        onOk={handleModalOk}
        onCancel={() => setModalOpen(false)}
        confirmLoading={modalLoading}
        width={720}
        destroyOnHidden
      >
        <Alert
          type="info"
          showIcon
          style={{ marginBottom: 16 }}
          message="改价只影响之后的新订单，已在生效期内的订阅按原价走完本周期。"
        />
        <Form form={form} layout="vertical">
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item
                name="code"
                label="套餐标识"
                rules={[
                  { required: true, message: '请输入标识' },
                  {
                    pattern: /^[a-z0-9_-]+$/,
                    message: '只能用小写字母、数字、下划线和中划线',
                  },
                ]}
                extra={editRecord ? '创建后不可修改，历史订单靠它回查' : undefined}
              >
                <Input placeholder="如 pro" disabled={!!editRecord} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item
                name="name"
                label="套餐名称"
                rules={[{ required: true, message: '请输入名称' }]}
              >
                <Input placeholder="如 专业版" />
              </Form.Item>
            </Col>
          </Row>

          <Form.Item name="description" label="一句话描述">
            <Input placeholder="展示在定价页套餐名下方" maxLength={500} />
          </Form.Item>

          <Row gutter={16}>
            <Col span={8}>
              <Form.Item
                name="priceMonthlyYuan"
                label="月付价格"
                tooltip="单位元，最多两位小数。0 表示免费"
              >
                <InputNumber
                  min={0}
                  precision={2}
                  addonBefore="¥"
                  style={{ width: '100%' }}
                />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item
                name="priceYearlyYuan"
                label="年付价格"
                tooltip="通常给月付的 10 倍左右，即两个月免费"
              >
                <InputNumber
                  min={0}
                  precision={2}
                  addonBefore="¥"
                  style={{ width: '100%' }}
                />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item
                name="creditsPerCycle"
                label="周期赠送额度"
                tooltip="0 表示不限量"
              >
                <InputNumber min={0} style={{ width: '100%' }} />
              </Form.Item>
            </Col>
          </Row>

          <Row gutter={16}>
            <Col span={8}>
              <Form.Item name="maxMembers" label="最大成员数">
                <InputNumber min={1} style={{ width: '100%' }} />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item name="sort" label="排序" tooltip="越小越靠前">
                <InputNumber min={0} style={{ width: '100%' }} />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item name="status" label="状态">
                <Select
                  options={[
                    { label: '上架', value: 0 },
                    { label: '下架', value: 1 },
                  ]}
                />
              </Form.Item>
            </Col>
          </Row>

          <Form.Item
            name="features"
            label="功能点"
            tooltip="仅用于定价页展示，回车添加一条"
          >
            <Select
              mode="tags"
              placeholder="如：5 万额度/月、邮件支持"
              tokenSeparators={[',', '，']}
            />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
};

export default PlanPage;
