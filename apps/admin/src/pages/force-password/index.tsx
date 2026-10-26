import { useState } from 'react';
import { Form, Input, Button, Card, Alert, message } from 'antd';
import { LockOutlined } from '@ant-design/icons';
import { changePassword } from '../../api/auth';
import { useAuthStore } from '../../stores/auth';

/**
 * 强制改密页。
 *
 * 管理员重置密码、或在后台新建账号之后，mustChangePassword 为 1，
 * 这里会顶掉整个后台布局——不是弹窗，弹窗按 Esc 就绕过去了。
 *
 * 放在 AdminLayout 内部而不是独立路由：只要用户还在后台任何页面，
 * 刷新、直接输 URL、点菜单回来，都会被这一层拦住。
 */
const ForcePasswordChange = () => {
  const [form] = Form.useForm();
  const [loading, setLoading] = useState(false);
  const { user, setUser } = useAuthStore();

  const handleSubmit = async (values: {
    oldPassword: string;
    newPassword: string;
    confirmPassword: string;
  }) => {
    setLoading(true);
    try {
      await changePassword(values.oldPassword, values.newPassword);
      message.success('密码已修改，请牢记新密码');
      if (user) {
        setUser({ ...user, mustChangePassword: false });
      }
    } catch (err) {
      message.error(err instanceof Error ? err.message : '修改失败');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: '#f0f2f5',
        padding: 16,
      }}
    >
      <Card style={{ width: 460, boxShadow: '0 2px 8px rgba(0,0,0,0.08)' }}>
        <h2 style={{ marginBottom: 8 }}>请先修改密码</h2>
        <p style={{ color: '#888', marginBottom: 16 }}>
          当前账号
          <strong style={{ margin: '0 4px' }}>{user?.username}</strong>
          使用的是初始密码或管理员重置的密码，需要修改后才能继续使用后台。
        </p>

        <Alert
          type="info"
          showIcon
          style={{ marginBottom: 16 }}
          message="密码至少 8 位，需同时包含字母和数字"
        />

        <Form form={form} layout="vertical" onFinish={handleSubmit} size="large">
          <Form.Item
            name="oldPassword"
            label="当前密码"
            rules={[{ required: true, message: '请输入当前密码' }]}
          >
            <Input.Password prefix={<LockOutlined />} placeholder="当前密码" />
          </Form.Item>

          <Form.Item
            name="newPassword"
            label="新密码"
            rules={[
              { required: true, message: '请输入新密码' },
              { min: 8, message: '密码至少 8 位' },
              {
                pattern: /^(?=.*[a-zA-Z])(?=.*\d)\S+$/,
                message: '密码需同时包含字母和数字，且不能有空格',
              },
            ]}
          >
            <Input.Password prefix={<LockOutlined />} placeholder="新密码" />
          </Form.Item>

          <Form.Item
            name="confirmPassword"
            label="确认新密码"
            dependencies={['newPassword']}
            rules={[
              { required: true, message: '请再次输入新密码' },
              ({ getFieldValue }) => ({
                validator(_, value) {
                  if (!value || getFieldValue('newPassword') === value) {
                    return Promise.resolve();
                  }
                  return Promise.reject(new Error('两次输入的密码不一致'));
                },
              }),
            ]}
          >
            <Input.Password prefix={<LockOutlined />} placeholder="确认新密码" />
          </Form.Item>

          <Form.Item style={{ marginBottom: 0 }}>
            <Button type="primary" htmlType="submit" loading={loading} block>
              修改密码并继续
            </Button>
          </Form.Item>
        </Form>
      </Card>
    </div>
  );
};

export default ForcePasswordChange;
