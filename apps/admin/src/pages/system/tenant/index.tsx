import { useEffect, useState } from 'react';
import {
  App,
  Alert,
  Button,
  Card,
  Descriptions,
  Form,
  Input,
  Space,
  Spin,
  Typography,
} from 'antd';
import { getTenantProfile, updateTenantProfile } from '../../../api/tenant';
import { useTenantStore } from '../../../stores/tenant';
import type { TenantProfile, UpdateTenantParams } from '../../../types/api';

/**
 * 组织信息（白标配置）。
 *
 * 定位要说清楚：这不是「多租户管理」，而是「这个部署属于谁」。
 * 单组织模式下全站只有一行数据，改完立即生效（后端有 30s 缓存）。
 */
export default function TenantPage() {
  const { message } = App.useApp();
  const [form] = Form.useForm<UpdateTenantParams>();
  const [profile, setProfile] = useState<TenantProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const setStoreProfile = useTenantStore((s) => s.setProfile);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const data = await getTenantProfile();
        if (cancelled) return;
        setProfile(data);
        form.setFieldsValue({
          name: data.name,
          logo: data.logo ?? '',
          brandColor: data.brandColor ?? '',
          contactName: data.contactName ?? '',
          contactPhone: data.contactPhone ?? '',
          contactEmail: data.contactEmail ?? '',
          remark: data.remark ?? '',
        });
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [form]);

  const onFinish = async (values: UpdateTenantParams) => {
    setSaving(true);
    try {
      const updated = await updateTenantProfile(values);
      setProfile(updated);
      setStoreProfile(updated);
      message.success('已保存，刷新页面后侧边栏名称生效');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <Spin style={{ display: 'block', margin: '80px auto' }} />;

  return (
    <Space direction="vertical" size={16} style={{ width: '100%', maxWidth: 880 }}>
      <Alert
        type="info"
        showIcon
        message="当前为单组织模式"
        description="一个部署服务一个组织，数据不做租户隔离。这里的名称、Logo 会显示在侧边栏，可作为交付给不同客户时的白标配置。将来需要「一个部署服务多个组织」时，再开启多租户（参见 docs/multi-tenant.md）。"
      />

      <Card title="组织信息">
        <Form form={form} layout="vertical" onFinish={onFinish} disabled={saving}>
          <Form.Item
            label="组织名称"
            name="name"
            rules={[{ required: true, message: '请输入组织名称' }]}
            extra="显示在侧边栏、登录页与邮件抬头"
          >
            <Input maxLength={100} placeholder="例如：某某科技有限公司" />
          </Form.Item>

          <Form.Item
            label="Logo 地址"
            name="logo"
            extra="留空则显示组织名称首字。建议使用 200×200 以内的 PNG/SVG 直链"
            rules={[{ max: 500, message: '地址过长' }]}
          >
            <Input placeholder="https://..." />
          </Form.Item>

          <Form.Item
            label="品牌色"
            name="brandColor"
            extra="六位十六进制色值，如 #1677ff；留空则使用主题默认色"
            rules={[
              {
                pattern: /^$|^#[0-9a-fA-F]{6}$/,
                message: '格式需为 #RRGGBB',
              },
            ]}
          >
            <Input placeholder="#1677ff" maxLength={7} />
          </Form.Item>

          <Form.Item label="联系人" name="contactName">
            <Input maxLength={50} />
          </Form.Item>
          <Form.Item label="联系电话" name="contactPhone">
            <Input maxLength={20} />
          </Form.Item>
          <Form.Item
            label="联系邮箱"
            name="contactEmail"
            rules={[{ type: 'email', message: '邮箱格式不正确' }]}
          >
            <Input maxLength={100} />
          </Form.Item>
          <Form.Item label="备注" name="remark">
            <Input.TextArea rows={3} maxLength={500} showCount />
          </Form.Item>

          <Form.Item style={{ marginBottom: 0 }}>
            <Button type="primary" htmlType="submit" loading={saving}>
              保存
            </Button>
          </Form.Item>
        </Form>
      </Card>

      <Card title="部署标识">
        <Descriptions column={1} size="small">
          <Descriptions.Item label="组织标识">
            <Typography.Text code>{profile?.code ?? '-'}</Typography.Text>
          </Descriptions.Item>
          <Descriptions.Item label="运行模式">
            {profile?.mode === 'single' ? '单组织（single）' : '多组织（multi）'}
          </Descriptions.Item>
          <Descriptions.Item label="数据隔离">
            未启用（业务表无 tenant_id）
          </Descriptions.Item>
        </Descriptions>
      </Card>
    </Space>
  );
}
