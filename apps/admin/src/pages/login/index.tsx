import {
  useState,
  useEffect,
  useCallback,
  useRef,
  type CSSProperties,
} from 'react';
import { Form, Input, Button, Checkbox, Alert, message, theme } from '../../components/ui';
import {
  UserOutlined,
  LockOutlined,
  SafetyOutlined,
  SunOutlined,
  MoonOutlined,
} from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import { login, getCaptcha } from '../../api/auth';
import {
  useAuthStore,
  saveRememberedUsername,
  getRememberedUsername,
  clearRememberedUsername,
} from '../../stores/auth';
import { useTenantStore, getBrandName } from '../../stores/tenant';
import { useSettingsStore } from '../../stores/settings';

/** 左侧主视觉的要点，只放短标题 + 一句说明 */
const HERO_POINTS = [
  { title: '账号与权限', desc: '用户、角色、菜单、部门与会话统一管理' },
  { title: '订阅与计费', desc: '套餐、额度、订单与分销一处看清' },
  { title: '可观测与审计', desc: '日志、链路、指标与操作留痕全程可追溯' },
];

interface CaptchaInputProps {
  id?: string;
  value?: string;
  onChange?: (value: string) => void;
  svg: string;
  onRefresh: () => void;
}

/** 验证码输入 + 可点击刷新的图片，由 Form.Item 注入 id/value/onChange */
function CaptchaInput({
  id,
  value,
  onChange,
  svg,
  onRefresh,
}: CaptchaInputProps) {
  return (
    <div className="login-captcha-row">
      <Input
        id={id}
        value={value}
        onChange={(e) => onChange?.(e.target.value)}
        size="large"
        prefix={<SafetyOutlined />}
        placeholder="请输入验证码"
        maxLength={4}
        autoComplete="off"
        style={{ flex: 1, minWidth: 0, textTransform: 'uppercase' }}
      />
      <button
        type="button"
        className="login-captcha-image"
        title="点击刷新验证码"
        aria-label="点击刷新验证码"
        tabIndex={-1}
        onClick={onRefresh}
        dangerouslySetInnerHTML={{ __html: svg }}
      />
    </div>
  );
}

const LoginPage = () => {
  const { token } = theme.useToken();
  const [form] = Form.useForm();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [captchaSvg, setCaptchaSvg] = useState('');
  const [captchaId, setCaptchaId] = useState('');
  const navigate = useNavigate();
  const { setTokens, setUser, accessToken } = useAuthStore();
  const themeMode = useSettingsStore((s) => s.themeMode);
  const toggleThemeMode = useSettingsStore((s) => s.toggleThemeMode);

  // 登录页未登录也要显示正确的品牌名（公开接口，失败静默兜底）
  const profile = useTenantStore((s) => s.profile);
  const fetchProfile = useTenantStore((s) => s.fetch);
  useEffect(() => {
    void fetchProfile();
  }, [fetchProfile]);

  // StrictMode 下挂载 effect 会跑两次，慢的旧响应若晚到会把图片和 id 一起换掉，
  // 用户按看到的图输入就会「第一次必错」；用递增序号只接受最后一次请求的结果。
  const captchaSeq = useRef(0);
  const refreshCaptcha = useCallback(async () => {
    const seq = ++captchaSeq.current;
    try {
      const data = await getCaptcha();
      if (seq !== captchaSeq.current) return;
      setCaptchaId(data.captchaId);
      setCaptchaSvg(data.svg);
    } catch {
      if (seq === captchaSeq.current) {
        message.error('获取验证码失败');
      }
    }
  }, []);

  useEffect(() => {
    if (accessToken) {
      navigate('/dashboard');
      return;
    }
    void refreshCaptcha();
    const remembered = getRememberedUsername();
    if (remembered) {
      form.setFieldsValue({ username: remembered, remember: true });
    }
  }, [accessToken, form, navigate, refreshCaptcha]);

  const handleSubmit = async (values: {
    username: string;
    password: string;
    captchaCode: string;
    remember: boolean;
  }) => {
    setError(null);
    if (!captchaId) {
      setError('验证码加载中，请稍候再试');
      void refreshCaptcha();
      return;
    }
    setLoading(true);
    try {
      const result = await login({
        username: values.username,
        password: values.password,
        captchaId,
        captchaCode: values.captchaCode,
      });
      setTokens(result.accessToken, result.refreshToken);
      setUser(result.user);

      // 只记住用户名，不保存密码
      if (values.remember) {
        saveRememberedUsername(values.username);
      } else {
        clearRememberedUsername();
      }

      message.success('登录成功');
      navigate('/dashboard');
    } catch (err) {
      setError(err instanceof Error ? err.message : '登录失败');
      form.setFieldsValue({ captchaCode: '' });
      refreshCaptcha();
    } finally {
      setLoading(false);
    }
  };

  const brandName = getBrandName(profile);

  // 颜色全部取 antd token，亮/暗主题自动跟随
  const cssVars = {
    '--login-bg': token.colorBgLayout,
    '--login-surface': token.colorBgContainer,
    '--login-border': token.colorBorderSecondary,
    '--login-text': token.colorText,
    '--login-text-muted': token.colorTextSecondary,
    '--login-text-faint': token.colorTextTertiary,
    '--login-primary': token.colorPrimary,
    '--login-warn': token.colorWarning,
  } as CSSProperties;

  return (
    <div className="login-page" data-theme={themeMode} style={cssVars}>
      <section className="login-hero">
        <div>
          <div className="login-brand">
            <div className="login-brand-mark">
              <img src={profile?.logo || '/logo.svg'} alt={brandName} />
            </div>
            <div>
              <div className="login-brand-name">{brandName}</div>
              <div className="login-brand-sub">Admin Console</div>
            </div>
          </div>

          <h1 className="login-hero-title">把后台交给底座，把时间留给业务</h1>

          <div className="login-points">
            {HERO_POINTS.map((point, index) => (
              <div className="login-point" key={point.title}>
                <i>{String(index + 1).padStart(2, '0')}</i>
                <div>
                  <strong>{point.title}</strong>
                  <span>{point.desc}</span>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="login-hero-foot">
          © {new Date().getFullYear()} {brandName} · 仅限授权人员访问
        </div>
      </section>

      <section className="login-panel">
        <div className="login-card">
          <div className="login-card-top">
            <span className="login-tag">登录</span>
            <Button
              type="text"
              size="small"
              aria-label={
                themeMode === 'dark' ? '切换到浅色主题' : '切换到深色主题'
              }
              title={
                themeMode === 'dark' ? '切换到浅色主题' : '切换到深色主题'
              }
              icon={themeMode === 'dark' ? <SunOutlined /> : <MoonOutlined />}
              onClick={toggleThemeMode}
            />
          </div>

          <h2>欢迎回来</h2>
          <p className="login-card-sub">
            登录 {brandName} 管理后台，继续处理今天的业务
          </p>

          <Form
            form={form}
            layout="vertical"
            requiredMark={false}
            className="login-form"
            onFinish={handleSubmit}
          >
            <Form.Item
              label="用户名"
              name="username"
              rules={[{ required: true, message: '请输入用户名' }]}
            >
              <Input
                size="large"
                prefix={<UserOutlined />}
                placeholder="请输入用户名"
                autoComplete="username"
                allowClear={{ tabIndex: -1 }}
              />
            </Form.Item>
            <Form.Item
              label="密码"
              name="password"
              rules={[{ required: true, message: '请输入密码' }]}
            >
              <Input.Password
                size="large"
                prefix={<LockOutlined />}
                placeholder="请输入密码"
                autoComplete="current-password"
                visibilityToggle={{ tabIndex: -1 }}
              />
            </Form.Item>
            <Form.Item
              label="验证码"
              name="captchaCode"
              rules={[{ required: true, message: '请输入验证码' }]}
            >
              <CaptchaInput svg={captchaSvg} onRefresh={refreshCaptcha} />
            </Form.Item>
            <Form.Item
              name="remember"
              valuePropName="checked"
              className="login-remember"
            >
              <Checkbox>记住用户名</Checkbox>
            </Form.Item>

            {error ? (
              <Alert
                type="error"
                showIcon
                message={error}
                style={{ marginBottom: 16 }}
              />
            ) : null}

            <Form.Item style={{ marginBottom: 0 }}>
              <Button
                type="primary"
                htmlType="submit"
                size="large"
                loading={loading}
                block
              >
                登录
              </Button>
            </Form.Item>
          </Form>
        </div>
      </section>
    </div>
  );
};

export default LoginPage;
