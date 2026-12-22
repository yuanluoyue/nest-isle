import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Table,
  Card,
  Button,
  Input,
  Select,
  Space,
  Tag,
  Modal,
  Form,
  message,
  Popconfirm,
  Row,
  Col,
  Transfer,
  Tooltip,
  TreeSelect,
  Checkbox,
  Upload,
  Alert,
  Typography,
  theme,
} from 'antd';
import {
  PlusOutlined,
  ReloadOutlined,
  KeyOutlined,
  TeamOutlined,
  EditOutlined,
  DeleteOutlined,
  ExportOutlined,
  ImportOutlined,
  DownloadOutlined,
  UnlockOutlined,
  UploadOutlined,
} from '@ant-design/icons';
import type { ColumnsType } from 'antd/es/table';
import type {
  UserItem,
  CreateUserParams,
  QueryUserParams,
  RoleItem,
  DeptItem,
  ImportUsersResult,
} from '../../../types/api';
import {
  getUserList,
  createUser,
  updateUser,
  deleteUser,
  resetPassword,
  assignUserRoles,
  getUserDetail,
  unlockUser,
  batchDeleteUsers,
  batchUpdateUserStatus,
  exportUsers,
  downloadImportTemplate,
  importUsers,
} from '../../../api/user';
import { getRoleList } from '../../../api/role';
import { getDeptTree } from '../../../api/dept';
import { downloadBlob, filenameFromDisposition } from '../../../utils/download';

/** 与后端 password-policy 保持一致，前端只做即时提示，最终以后端校验为准 */
const passwordRules = [
  { required: true, message: '请输入密码' },
  { min: 8, message: '密码至少 8 位' },
  {
    pattern: /^(?=.*[a-zA-Z])(?=.*\d)\S+$/,
    message: '密码需同时包含字母和数字，且不能有空格',
  },
];

const genderMap: Record<number, string> = { 0: '未知', 1: '男', 2: '女' };
const statusMap: Record<number, { color: string; text: string }> = {
  0: { color: 'green', text: '正常' },
  1: { color: 'red', text: '禁用' },
};

const UserPage = () => {
  const { token } = theme.useToken();
  const [data, setData] = useState<UserItem[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [query, setQuery] = useState<QueryUserParams>({ page: 1, pageSize: 10 });

  // 弹窗
  const [modalOpen, setModalOpen] = useState(false);
  const [editRecord, setEditRecord] = useState<UserItem | null>(null);
  const [modalLoading, setModalLoading] = useState(false);
  const [form] = Form.useForm();

  // 重置密码弹窗
  const [resetModalOpen, setResetModalOpen] = useState(false);
  const [resetUserId, setResetUserId] = useState<string>('');
  const [resetForm] = Form.useForm();

  // 分配角色弹窗
  const [roleModalOpen, setRoleModalOpen] = useState(false);
  const [roleUserId, setRoleUserId] = useState<string>('');
  const [roleLoading, setRoleLoading] = useState(false);
  const [allRoles, setAllRoles] = useState<RoleItem[]>([]);
  const [selectedRoleIds, setSelectedRoleIds] = useState<string[]>([]);

  // 部门树：筛选与表单共用，只拉一次
  const [deptTree, setDeptTree] = useState<DeptItem[]>([]);

  // 批量操作
  const [selectedRowKeys, setSelectedRowKeys] = useState<React.Key[]>([]);
  const [batchLoading, setBatchLoading] = useState(false);

  // 导入
  const [importOpen, setImportOpen] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState<ImportUsersResult | null>(
    null,
  );

  const deptTreeOptions = useMemo(() => buildDeptOptions(deptTree), [deptTree]);

  useEffect(() => {
    getDeptTree()
      .then((res) => setDeptTree(res.list))
      .catch(() => undefined);
  }, []);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getUserList(query);
      setData(res.list);
      setTotal(res.total);
    } catch {
      message.error('获取用户列表失败');
    } finally {
      setLoading(false);
    }
  }, [query]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // 搜索
  const handleSearch = () => {
    setQuery((prev) => ({ ...prev, page: 1 }));
  };

  const handleReset = () => {
    setQuery({ page: 1, pageSize: 10 });
  };

  // 新增/编辑
  const handleAdd = () => {
    setEditRecord(null);
    form.resetFields();
    setModalOpen(true);
  };

  const handleEdit = (record: UserItem) => {
    setEditRecord(record);
    setModalOpen(true);
  };

  const handleModalOk = async () => {
    try {
      const values = await form.validateFields();
      setModalLoading(true);
      if (editRecord) {
        await updateUser(editRecord.id, values);
        message.success('更新成功');
      } else {
        await createUser(values as CreateUserParams);
        message.success('创建成功');
      }
      setModalOpen(false);
      fetchData();
    } catch (err: any) {
      if (err.message) message.error(err.message);
    } finally {
      setModalLoading(false);
    }
  };

  // 删除
  const handleDelete = async (id: string) => {
    try {
      await deleteUser(id);
      message.success('删除成功');
      fetchData();
    } catch {
      message.error('删除失败');
    }
  };

  // 重置密码
  const handleResetPassword = (record: UserItem) => {
    setResetUserId(record.id);
    resetForm.resetFields();
    setResetModalOpen(true);
  };

  const handleResetPasswordOk = async () => {
    try {
      const values = await resetForm.validateFields();
      await resetPassword(resetUserId, values.newPassword);
      message.success('重置密码成功');
      setResetModalOpen(false);
    } catch (err: any) {
      if (err.message) message.error(err.message);
    }
  };

  // 分配角色
  const handleAssignRole = async (record: UserItem) => {
    setRoleUserId(record.id);
    setRoleLoading(true);
    try {
      const [rolesRes, userDetail] = await Promise.all([
        getRoleList({ page: 1, pageSize: 999 }),
        getUserDetail(record.id),
      ]);
      setAllRoles(rolesRes.list);
      setSelectedRoleIds(userDetail.roles?.map((r) => r.id) || []);
      setRoleModalOpen(true);
    } catch {
      message.error('获取角色数据失败');
    } finally {
      setRoleLoading(false);
    }
  };

  const handleRoleOk = async () => {
    setRoleLoading(true);
    try {
      await assignUserRoles(roleUserId, selectedRoleIds);
      message.success('分配角色成功');
      setRoleModalOpen(false);
      fetchData();
    } catch {
      message.error('分配角色失败');
    } finally {
      setRoleLoading(false);
    }
  };

  // ==================== 批量 ====================

  const handleBatchDelete = async () => {
    if (!selectedRowKeys.length) return;
    setBatchLoading(true);
    try {
      const res = await batchDeleteUsers(selectedRowKeys as string[]);
      const skipped = res.skipped ?? [];
      if (skipped.length) {
        Modal.warning({
          title: `已删除 ${res.deleted ?? 0} 个，跳过 ${skipped.length} 个`,
          content: (
            <ul style={{ paddingLeft: 18, margin: '8px 0 0' }}>
              {skipped.slice(0, 10).map((s) => (
                <li key={s.id}>
                  {s.label ?? s.id}：{s.reason}
                </li>
              ))}
            </ul>
          ),
        });
      } else {
        message.success(`已删除 ${res.deleted ?? 0} 个用户`);
      }
      setSelectedRowKeys([]);
      fetchData();
    } catch (err: any) {
      message.error(err?.message || '批量删除失败');
    } finally {
      setBatchLoading(false);
    }
  };

  const handleBatchStatus = async (status: number) => {
    if (!selectedRowKeys.length) return;
    setBatchLoading(true);
    try {
      const res = await batchUpdateUserStatus(
        selectedRowKeys as string[],
        status,
      );
      const skipped = res.skipped ?? [];
      if (skipped.length) {
        message.warning(
          `已更新 ${res.updated ?? 0} 个，跳过 ${skipped.length} 个（${skipped
            .map((s) => s.reason)
            .join('、')}）`,
        );
      } else {
        message.success(`已更新 ${res.updated ?? 0} 个用户`);
      }
      setSelectedRowKeys([]);
      fetchData();
    } catch (err: any) {
      message.error(err?.message || '批量操作失败');
    } finally {
      setBatchLoading(false);
    }
  };

  const handleUnlock = async (id: string) => {
    try {
      await unlockUser(id);
      message.success('已解除登录锁定');
    } catch (err: any) {
      message.error(err?.message || '解锁失败');
    }
  };

  // ==================== 导入导出 ====================

  const handleExport = async () => {
    try {
      // 带上当前筛选条件，导出的就是「我看到的这批」，而不是全表
      const res = await exportUsers(query);
      const disposition = res.headers?.['content-disposition'] as
        | string
        | undefined;
      downloadBlob(
        res.data,
        filenameFromDisposition(disposition, 'users.xlsx'),
      );
      message.success('导出成功');
    } catch (err: any) {
      message.error(err?.message || '导出失败');
    }
  };

  const handleDownloadTemplate = async () => {
    try {
      const res = await downloadImportTemplate();
      const disposition = res.headers?.['content-disposition'] as
        | string
        | undefined;
      downloadBlob(
        res.data,
        filenameFromDisposition(disposition, 'user-import-template.xlsx'),
      );
    } catch (err: any) {
      message.error(err?.message || '下载模板失败');
    }
  };

  const handleImport = async (file: File) => {
    setImporting(true);
    setImportResult(null);
    try {
      const res = await importUsers(file);
      setImportResult(res);
      if (res.failed === 0) {
        message.success(`导入完成，新增 ${res.created} 个用户`);
        setImportOpen(false);
        fetchData();
      } else {
        message.warning(
          `新增 ${res.created} 个，失败 ${res.failed} 个，请查看明细`,
        );
        fetchData();
      }
    } catch (err: any) {
      message.error(err?.message || '导入失败');
    } finally {
      setImporting(false);
    }
  };

  const columns: ColumnsType<UserItem> = [
    { title: '用户名', dataIndex: 'username', width: 120 },
    { title: '昵称', dataIndex: 'nickname', width: 120 },
    { title: '性别', dataIndex: 'gender', width: 80, render: (v) => genderMap[v ?? 0] ?? '未知' },
    { title: '手机号', dataIndex: 'phone', width: 140 },
    { title: '邮箱', dataIndex: 'email', width: 180, ellipsis: true },
    {
      title: '部门',
      dataIndex: 'deptName',
      width: 140,
      render: (v: string | null) => v || <span style={{ color: '#bbb' }}>未分配</span>,
    },
    {
      title: '角色',
      dataIndex: 'roles',
      width: 160,
      render: (roles: UserItem['roles']) =>
        roles?.map((r) => <Tag key={r.id} color="blue">{r.name}</Tag>),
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
      width: 180,
      render: (v) => v ? new Date(v).toLocaleString() : '-',
    },
    {
      title: '操作',
      width: 200,
      fixed: 'right',
      render: (_, record) => (
        <Space size="small">
          <Tooltip title="编辑">
            <Button type="link" size="small" icon={<EditOutlined />} onClick={() => handleEdit(record)} />
          </Tooltip>
          <Tooltip title="分配角色">
            <Button type="link" size="small" icon={<TeamOutlined />} onClick={() => handleAssignRole(record)} />
          </Tooltip>
          <Tooltip title="重置密码">
            <Button type="link" size="small" icon={<KeyOutlined />} onClick={() => handleResetPassword(record)} />
          </Tooltip>
          <Popconfirm
            title="解除该账号的登录锁定？"
            onConfirm={() => handleUnlock(record.id)}
          >
            <Tooltip title="解除锁定">
              <Button type="link" size="small" icon={<UnlockOutlined />} />
            </Tooltip>
          </Popconfirm>
          {record.username !== 'admin' && (
            <Popconfirm title="确定删除该用户吗？" onConfirm={() => handleDelete(record.id)}>
              <Tooltip title="删除">
                <Button type="link" size="small" danger icon={<DeleteOutlined />} />
              </Tooltip>
            </Popconfirm>
          )}
        </Space>
      ),
    },
  ];

  return (
    <div>
      {/* 搜索区域 */}
      <Card style={{ marginBottom: 16 }}>
        <Row gutter={16}>
          <Col>
            <Input
              placeholder="用户名"
              value={query.username}
              onChange={(e) => setQuery((prev) => ({ ...prev, username: e.target.value || undefined }))}
              onPressEnter={handleSearch}
              allowClear
              style={{ width: 160 }}
            />
          </Col>
          <Col>
            <Input
              placeholder="昵称"
              value={query.nickname}
              onChange={(e) => setQuery((prev) => ({ ...prev, nickname: e.target.value || undefined }))}
              onPressEnter={handleSearch}
              allowClear
              style={{ width: 160 }}
            />
          </Col>
          <Col>
            <Input
              placeholder="手机号"
              value={query.phone}
              onChange={(e) => setQuery((prev) => ({ ...prev, phone: e.target.value || undefined }))}
              onPressEnter={handleSearch}
              allowClear
              style={{ width: 160 }}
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
                { label: '正常', value: 0 },
                { label: '禁用', value: 1 },
              ]}
            />
          </Col>
          <Col>
            <TreeSelect
              placeholder="所属部门"
              value={query.deptId}
              onChange={(v) =>
                setQuery((prev) => ({ ...prev, deptId: v, page: 1 }))
              }
              allowClear
              treeData={deptTreeOptions}
              treeDefaultExpandAll
              showSearch
              treeNodeFilterProp="title"
              treeLine
              style={{ width: 180 }}
            />
          </Col>
          <Col>
            <Checkbox
              checked={!!query.includeChildDept}
              onChange={(e) =>
                setQuery((prev) => ({
                  ...prev,
                  includeChildDept: e.target.checked || undefined,
                  page: 1,
                }))
              }
            >
              含子部门
            </Checkbox>
          </Col>
          <Col>
            <Space>
              <Button type="primary" onClick={handleSearch}>搜索</Button>
              <Button onClick={handleReset}>重置</Button>
            </Space>
          </Col>
        </Row>
      </Card>

      {/* 表格区域 */}
      <Card>
        <div style={{ marginBottom: 16, display: 'flex', justifyContent: 'space-between' }}>
          <Space>
            <Button type="primary" icon={<PlusOutlined />} onClick={handleAdd}>新增用户</Button>
            <Button icon={<ImportOutlined />} onClick={() => setImportOpen(true)}>导入</Button>
            <Button icon={<ExportOutlined />} onClick={handleExport}>导出</Button>
          </Space>
          <Button icon={<ReloadOutlined />} onClick={fetchData}>刷新</Button>
        </div>

        {/* 批量操作条：没选中时不占位，避免长期挂一排禁用按钮 */}
        {selectedRowKeys.length > 0 && (
          <Alert
            type="info"
            style={{ marginBottom: 12 }}
            message={
              <Space>
                <span>已选 {selectedRowKeys.length} 项</span>
                <Button
                  size="small"
                  loading={batchLoading}
                  onClick={() => handleBatchStatus(0)}
                >
                  批量启用
                </Button>
                <Button
                  size="small"
                  loading={batchLoading}
                  onClick={() => handleBatchStatus(1)}
                >
                  批量停用
                </Button>
                <Popconfirm
                  title={`确认删除选中的 ${selectedRowKeys.length} 个用户？`}
                  description="admin 与当前登录账号会被自动跳过"
                  onConfirm={handleBatchDelete}
                >
                  <Button size="small" danger loading={batchLoading}>
                    批量删除
                  </Button>
                </Popconfirm>
                <Button size="small" type="link" onClick={() => setSelectedRowKeys([])}>
                  取消选择
                </Button>
              </Space>
            }
          />
        )}

        <Table<UserItem>
          rowKey="id"
          columns={columns}
          dataSource={data}
          loading={loading}
          scroll={{ x: 1300 }}
          rowSelection={{
            selectedRowKeys,
            onChange: setSelectedRowKeys,
            // admin 不允许批量操作，直接从可选范围里排除，比选中后再报错友好
            getCheckboxProps: (record) => ({
              disabled: record.username === 'admin',
            }),
          }}
          pagination={{
            current: query.page,
            pageSize: query.pageSize,
            total,
            showSizeChanger: true,
            showQuickJumper: true,
            showTotal: (t) => `共 ${t} 条`,
            onChange: (page, pageSize) => setQuery((prev) => ({ ...prev, page, pageSize })),
          }}
        />
      </Card>

      {/* 导入弹窗 */}
      <Modal
        title="导入用户"
        open={importOpen}
        onCancel={() => {
          setImportOpen(false);
          setImportResult(null);
        }}
        footer={
          <Space>
            <Button icon={<DownloadOutlined />} onClick={handleDownloadTemplate}>
              下载模板
            </Button>
            <Button onClick={() => setImportOpen(false)}>关闭</Button>
          </Space>
        }
        width={640}
        destroyOnHidden
      >
        <Alert
          type="info"
          showIcon
          style={{ marginBottom: 16 }}
          message="逐行导入，失败的行不影响其他行"
          description="用户名、密码为必填；部门需与系统中已有部门名称一致；导入的账号首次登录需修改密码。"
        />
        <Upload
          accept=".xlsx"
          maxCount={1}
          showUploadList={false}
          beforeUpload={(file) => {
            handleImport(file as File);
            // 返回 false 阻止 antd 自己上传，交给上面的接口处理
            return false;
          }}
          disabled={importing}
        >
          <Button icon={<UploadOutlined />} loading={importing}>
            选择 .xlsx 文件
          </Button>
        </Upload>

        {importResult && (
          <div style={{ marginTop: 16 }}>
            <Typography.Paragraph style={{ marginBottom: 8 }}>
              共 {importResult.total} 行，成功 {importResult.created} 行，失败{' '}
              {importResult.failed} 行
            </Typography.Paragraph>
            {importResult.errors.length > 0 && (
              <div
                style={{
                  maxHeight: 240,
                  overflow: 'auto',
                  background: token.colorFillQuaternary,
                  color: token.colorText,
                  borderRadius: 6,
                  padding: 12,
                }}
              >
                {importResult.errors.map((e, index) => (
                  <div key={index} style={{ fontSize: 12, lineHeight: '20px' }}>
                    第 {e.row} 行：{e.message}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* 新增/编辑弹窗 */}
      <Modal
        title={editRecord ? '编辑用户' : '新增用户'}
        open={modalOpen}
        onOk={handleModalOk}
        onCancel={() => setModalOpen(false)}
        confirmLoading={modalLoading}
        width={600}
        destroyOnClose
        afterOpenChange={(open) => {
          if (open && editRecord) {
            form.setFieldsValue(editRecord);
          }
        }}
      >
        <Form form={form} layout="vertical">
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item name="username" label="用户名" rules={[{ required: true, message: '请输入用户名' }]}>
                <Input disabled={!!editRecord} placeholder="请输入用户名" />
              </Form.Item>
            </Col>
            {!editRecord && (
              <Col span={12}>
                <Form.Item
                  name="password"
                  label="初始密码"
                  extra="至少 8 位且同时含字母和数字；该账号首次登录会被要求改密"
                  rules={passwordRules}
                >
                  <Input.Password placeholder="请输入初始密码" />
                </Form.Item>
              </Col>
            )}
          </Row>
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item name="nickname" label="昵称">
                <Input placeholder="请输入昵称" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="gender" label="性别">
                <Select placeholder="请选择性别" options={[
                  { label: '未知', value: 0 },
                  { label: '男', value: 1 },
                  { label: '女', value: 2 },
                ]} />
              </Form.Item>
            </Col>
          </Row>
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item name="phone" label="手机号">
                <Input placeholder="请输入手机号" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="email" label="邮箱">
                <Input placeholder="请输入邮箱" />
              </Form.Item>
            </Col>
          </Row>
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item
                name="deptId"
                label="所属部门"
                tooltip="不选则落在默认部门；部门决定数据权限的可见范围"
              >
                <TreeSelect
                  placeholder="默认部门"
                  allowClear
                  treeData={deptTreeOptions}
                  treeDefaultExpandAll
                  showSearch
                  treeNodeFilterProp="title"
                  treeLine
                />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="status" label="状态" initialValue={0}>
                <Select options={[
                  { label: '正常', value: 0 },
                  { label: '禁用', value: 1 },
                ]} />
              </Form.Item>
            </Col>
          </Row>
          <Form.Item name="remark" label="备注">
            <Input.TextArea rows={3} placeholder="请输入备注" />
          </Form.Item>
        </Form>
      </Modal>

      {/* 重置密码弹窗 */}
      <Modal
        title="重置密码"
        open={resetModalOpen}
        onOk={handleResetPasswordOk}
        onCancel={() => setResetModalOpen(false)}
        destroyOnClose
      >
        <Form form={resetForm} layout="vertical" preserve={false}>
          <Form.Item
            name="newPassword"
            label="新密码"
            extra="重置后该账号会被踢下线，下次登录需修改密码"
            rules={passwordRules}
          >
            <Input.Password placeholder="请输入新密码" />
          </Form.Item>
        </Form>
      </Modal>

      {/* 分配角色弹窗 */}
      <Modal
        title="分配角色"
        open={roleModalOpen}
        onOk={handleRoleOk}
        onCancel={() => setRoleModalOpen(false)}
        confirmLoading={roleLoading}
        width={600}
        destroyOnClose
      >
        <Transfer
          dataSource={allRoles.map((r) => ({ key: r.id, title: r.name, description: r.code }))}
          targetKeys={selectedRoleIds}
          onChange={(targetKeys) => setSelectedRoleIds(targetKeys as string[])}
          render={(item) => item.title!}
          listStyle={{ width: 250, height: 400 }}
          showSearch
          filterOption={(inputValue, item) => (item.title ?? '').toLowerCase().includes(inputValue.toLowerCase())}
        />
      </Modal>
    </div>
  );
};

/** DeptItem 树 → TreeSelect 需要的数据结构 */
function buildDeptOptions(
  nodes: DeptItem[],
): { value: string; title: string; children?: any[] }[] {
  return nodes.map((node) => {
    const children = node.children?.length
      ? buildDeptOptions(node.children)
      : undefined;
    return {
      value: node.id,
      title: node.name || '',
      children: children?.length ? children : undefined,
    };
  });
}

export default UserPage;
