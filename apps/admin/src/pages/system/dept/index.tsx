import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Table,
  Card,
  Button,
  Input,
  Space,
  Tag,
  Modal,
  Form,
  message,
  Popconfirm,
  Row,
  Col,
  InputNumber,
  Tooltip,
  TreeSelect,
  Alert,
  Select,
} from 'antd';
import {
  PlusOutlined,
  ReloadOutlined,
  EditOutlined,
  DeleteOutlined,
  ApartmentOutlined,
  LockOutlined,
} from '@ant-design/icons';
import type { ColumnsType } from 'antd/es/table';
import type {
  DeptItem,
  CreateDeptParams,
  QueryDeptParams,
} from '../../../types/api';
import {
  getDeptTree,
  createDept,
  updateDept,
  deleteDept,
} from '../../../api/dept';

/** 默认部门的标识，后端不允许改这个 code、也不允许删这个部门 */
const DEFAULT_DEPT_CODE = 'hq';

const statusMap: Record<number, { color: string; text: string }> = {
  0: { color: 'green', text: '正常' },
  1: { color: 'red', text: '停用' },
};

const DeptPage = () => {
  const [treeData, setTreeData] = useState<DeptItem[]>([]);
  /** 搜索时后端返回平铺列表，此时不能按树渲染 */
  const [isTree, setIsTree] = useState(true);
  /**
   * 上级部门候选用的完整树。
   * 不能复用 treeData：搜索状态下列表是过滤过的平铺结果，
   * 拿它做父级选择会让下拉只出现搜到的那几个部门，很容易把层级改错。
   */
  const [selectTree, setSelectTree] = useState<DeptItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [query, setQuery] = useState<QueryDeptParams>({});
  const [expandedKeys, setExpandedKeys] = useState<string[]>([]);

  const [modalOpen, setModalOpen] = useState(false);
  const [editRecord, setEditRecord] = useState<DeptItem | null>(null);
  const [modalLoading, setModalLoading] = useState(false);
  const [form] = Form.useForm();

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getDeptTree(query);
      setTreeData(res.list);
      setIsTree(res.tree);
      setExpandedKeys(res.tree ? collectAllIds(res.list) : []);
      // 未筛选时这份结果就是完整树，顺手复用，省一次请求
      if (res.tree) setSelectTree(res.list);
    } catch {
      message.error('获取部门列表失败');
    } finally {
      setLoading(false);
    }
  }, [query]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  /** 搜索状态下打开弹窗前补一份完整树，供上级部门选择 */
  const ensureSelectTree = async () => {
    if (isTree && selectTree.length > 0) return;
    try {
      const res = await getDeptTree();
      setSelectTree(res.list);
    } catch {
      // 拉不到就退回当前数据，至少还能用
    }
  };

  const handleAdd = async (parentId?: string) => {
    setEditRecord(null);
    form.resetFields();
    await ensureSelectTree();
    form.setFieldsValue({ sort: 0, status: 0, parentId });
    setModalOpen(true);
  };

  const handleEdit = async (record: DeptItem) => {
    setEditRecord(record);
    form.resetFields();
    await ensureSelectTree();
    setModalOpen(true);
    form.setFieldsValue({
      name: record.name,
      code: record.code,
      parentId: record.parentId ?? undefined,
      sort: record.sort ?? 0,
      leader: record.leader,
      phone: record.phone,
      email: record.email,
      status: record.status ?? 0,
    });
  };

  const handleModalOk = async () => {
    try {
      const values = await form.validateFields();
      setModalLoading(true);
      if (editRecord) {
        await updateDept(editRecord.id, values);
        message.success('更新成功');
      } else {
        await createDept(values as CreateDeptParams);
        message.success('创建成功');
      }
      setModalOpen(false);
      fetchData();
    } catch (err: any) {
      // 校验失败时 antd 已经高亮字段，不要再弹一条无意义的提示
      if (err?.message && !err?.errorFields) message.error(err.message);
    } finally {
      setModalLoading(false);
    }
  };

  const handleDelete = async (record: DeptItem) => {
    try {
      const res = await deleteDept(record.id);
      if (res.movedUsers > 0) {
        message.success(
          `已删除「${record.name}」，${res.movedUsers} 个用户转移到「${res.movedToDeptName ?? '上级部门'}」`,
        );
      } else {
        message.success('删除成功');
      }
      fetchData();
    } catch (err: any) {
      message.error(err?.message || '删除失败');
    }
  };

  /** 编辑时父级候选里要排除自己及所有子孙，否则会把树挂成环 */
  const parentTreeData = useMemo(() => {
    const excluded = editRecord ? collectSubtreeIds(editRecord) : new Set<string>();
    return buildSelectTree(selectTree, excluded);
  }, [selectTree, editRecord]);

  const columns: ColumnsType<DeptItem> = [
    {
      title: '部门名称',
      dataIndex: 'name',
      width: 240,
      render: (v, record) => (
        <Space size={6}>
          <span>{v || '-'}</span>
          {record.code === DEFAULT_DEPT_CODE && (
            <Tag color="blue" icon={<LockOutlined />}>
              默认
            </Tag>
          )}
        </Space>
      ),
    },
    {
      title: '标识',
      dataIndex: 'code',
      width: 110,
      render: (v) => (v ? <Tag>{v}</Tag> : '-'),
    },
    {
      title: '负责人',
      dataIndex: 'leader',
      width: 110,
      render: (v) => v || '-',
    },
    {
      title: '电话',
      dataIndex: 'phone',
      width: 130,
      render: (v) => v || '-',
    },
    {
      title: '邮箱',
      dataIndex: 'email',
      width: 180,
      render: (v) => v || '-',
    },
    {
      title: '排序',
      dataIndex: 'sort',
      width: 70,
    },
    {
      title: '状态',
      dataIndex: 'status',
      width: 80,
      render: (v) => {
        const s = statusMap[v ?? 0];
        return <Tag color={s.color}>{s.text}</Tag>;
      },
    },
    {
      title: '创建时间',
      dataIndex: 'createdAt',
      width: 170,
      render: (v) => (v ? new Date(v).toLocaleString('zh-CN') : '-'),
    },
    {
      title: '操作',
      width: 150,
      fixed: 'right',
      render: (_, record) => {
        const isDefault = record.code === DEFAULT_DEPT_CODE;
        return (
          <Space size="small">
            <Tooltip title="新增子部门">
              <Button
                type="link"
                size="small"
                icon={<ApartmentOutlined />}
                onClick={() => handleAdd(record.id)}
              />
            </Tooltip>
            <Tooltip title="编辑">
              <Button
                type="link"
                size="small"
                icon={<EditOutlined />}
                onClick={() => handleEdit(record)}
              />
            </Tooltip>
            {isDefault ? (
              <Tooltip title="默认部门不能删除（新用户默认挂在这里）">
                <Button type="link" size="small" disabled icon={<DeleteOutlined />} />
              </Tooltip>
            ) : (
              <Popconfirm
                title="确定删除该部门吗？"
                description="部门下的用户会自动转移到上级部门"
                onConfirm={() => handleDelete(record)}
              >
                <Tooltip title="删除">
                  <Button type="link" size="small" danger icon={<DeleteOutlined />} />
                </Tooltip>
              </Popconfirm>
            )}
          </Space>
        );
      },
    },
  ];

  return (
    <div>
      <Card style={{ marginBottom: 16 }}>
        <Row gutter={16} align="middle">
          <Col>
            <Input
              placeholder="部门名称"
              value={query.name}
              onChange={(e) =>
                setQuery((prev) => ({ ...prev, name: e.target.value || undefined }))
              }
              onPressEnter={fetchData}
              allowClear
              style={{ width: 180 }}
            />
          </Col>
          <Col>
            <Space>
              <Button type="primary" onClick={fetchData}>
                搜索
              </Button>
              <Button onClick={() => setQuery({})}>重置</Button>
            </Space>
          </Col>
        </Row>
      </Card>

      <Card>
        <Alert
          type="info"
          showIcon
          style={{ marginBottom: 16 }}
          message="部门决定了数据权限的可见范围"
          description="「本部门」「本部门及以下」档位的角色按这里的分支过滤数据；C 端注册的新用户默认挂在「默认」部门下。"
        />
        <div
          style={{
            marginBottom: 16,
            display: 'flex',
            justifyContent: 'space-between',
          }}
        >
          <Button type="primary" icon={<PlusOutlined />} onClick={() => handleAdd()}>
            新增部门
          </Button>
          <Button icon={<ReloadOutlined />} onClick={fetchData}>
            刷新
          </Button>
        </div>
        <Table<DeptItem>
          rowKey="id"
          columns={columns}
          dataSource={treeData}
          loading={loading}
          scroll={{ x: 1240 }}
          pagination={false}
          expandable={
            isTree
              ? {
                  expandedRowKeys: expandedKeys,
                  onExpandedRowsChange: (keys) =>
                    setExpandedKeys(keys as string[]),
                }
              : undefined
          }
        />
      </Card>

      <Modal
        title={editRecord ? '编辑部门' : '新增部门'}
        open={modalOpen}
        onOk={handleModalOk}
        onCancel={() => setModalOpen(false)}
        confirmLoading={modalLoading}
        width={640}
        destroyOnClose
      >
        <Form form={form} layout="vertical">
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item name="parentId" label="上级部门">
                <TreeSelect
                  placeholder="不选即顶级部门"
                  allowClear
                  treeData={parentTreeData}
                  treeDefaultExpandAll
                  showSearch
                  treeNodeFilterProp="title"
                  treeLine
                  style={{ width: '100%' }}
                />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item
                name="name"
                label="部门名称"
                rules={[{ required: true, message: '请输入部门名称' }]}
              >
                <Input placeholder="如 研发中心" maxLength={50} />
              </Form.Item>
            </Col>
          </Row>
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item
                name="code"
                label="部门标识"
                tooltip="稳定不变的英文标识，供程序引用（默认部门为 hq）。一般不填"
              >
                <Input
                  placeholder="可选，如 rd"
                  maxLength={50}
                  disabled={editRecord?.code === DEFAULT_DEPT_CODE}
                />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="sort" label="排序" initialValue={0}>
                <InputNumber min={0} style={{ width: '100%' }} />
              </Form.Item>
            </Col>
          </Row>
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item name="leader" label="负责人">
                <Input placeholder="选填" maxLength={50} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="phone" label="联系电话">
                <Input placeholder="选填" maxLength={20} />
              </Form.Item>
            </Col>
          </Row>
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item
                name="email"
                label="邮箱"
                rules={[{ type: 'email', message: '邮箱格式不正确' }]}
              >
                <Input placeholder="选填" maxLength={100} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="status" label="状态" initialValue={0}>
                <Select
                  options={[
                    { label: '正常', value: 0 },
                    { label: '停用', value: 1 },
                  ]}
                />
              </Form.Item>
            </Col>
          </Row>
        </Form>
      </Modal>
    </div>
  );
};

/** 收集所有节点 id，用于异步数据到达后一次性全展开 */
function collectAllIds(nodes: DeptItem[]): string[] {
  const ids: string[] = [];
  const walk = (list: DeptItem[]) => {
    list.forEach((node) => {
      ids.push(node.id);
      if (node.children?.length) walk(node.children);
    });
  };
  walk(nodes);
  return ids;
}

/** 自己 + 所有子孙的 id，作为父级候选的排除集 */
function collectSubtreeIds(node: DeptItem): Set<string> {
  const ids = new Set<string>();
  const walk = (current: DeptItem) => {
    ids.add(current.id);
    current.children?.forEach(walk);
  };
  walk(node);
  return ids;
}

function buildSelectTree(
  nodes: DeptItem[],
  excluded: Set<string>,
): { value: string; title: string; children?: any[] }[] {
  return nodes
    .filter((node) => !excluded.has(node.id))
    .map((node) => {
      const children = node.children?.length
        ? buildSelectTree(node.children, excluded)
        : undefined;
      return {
        value: node.id,
        title: node.name || '',
        children: children?.length ? children : undefined,
      };
    });
}

export default DeptPage;
