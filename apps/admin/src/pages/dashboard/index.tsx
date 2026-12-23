import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Card, StatCard, StatGrid } from '../../components/ui';
import {
  UserOutlined,
  FileOutlined,
  SafetyCertificateOutlined,
  MenuOutlined,
  ApartmentOutlined,
  ShoppingOutlined,
  RobotOutlined,
  SettingOutlined,
  FileTextOutlined,
} from '@ant-design/icons';
import { getDashboardStats } from '../../api/dashboard';
import type { DashboardStats } from '../../types/api';

function formatFileSize(bytes: number): string {
  if (bytes === 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(1024));
  return `${(bytes / Math.pow(1024, i)).toFixed(1)} ${units[i]}`;
}

const QUICK_LINKS = [
  { to: '/system/user', title: '用户管理', desc: '账号、状态与角色分配', icon: <UserOutlined /> },
  { to: '/system/role', title: '角色权限', desc: '角色与菜单权限配置', icon: <SafetyCertificateOutlined /> },
  { to: '/system/menu', title: '菜单管理', desc: '导航与权限点维护', icon: <MenuOutlined /> },
  { to: '/system/dept', title: '部门管理', desc: '组织架构与负责人', icon: <ApartmentOutlined /> },
  { to: '/ops/plan', title: '套餐管理', desc: '定价、额度与上下架', icon: <ShoppingOutlined /> },
  { to: '/ai/prompt', title: '提示词', desc: 'AI 提示词模板', icon: <RobotOutlined /> },
  { to: '/system/tenant', title: '组织信息', desc: '品牌名称、Logo 与联系方式', icon: <SettingOutlined /> },
  { to: '/monitor/operate-log', title: '操作日志', desc: '敏感操作留痕与审计', icon: <FileTextOutlined /> },
];

const DashboardPage = () => {
  const [stats, setStats] = useState<DashboardStats>({ userCount: 0, totalFileSize: 0 });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    getDashboardStats()
      .then(setStats)
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="stack">
      <StatGrid columns={4}>
        <StatCard
          label="用户总数"
          value={loading ? '—' : stats.userCount}
          suffix="人"
          tone="primary"
          icon={<UserOutlined />}
          hint="系统内全部账号"
        />
        <StatCard
          label="文件总大小"
          value={loading ? '—' : formatFileSize(stats.totalFileSize)}
          tone="success"
          icon={<FileOutlined />}
          hint="对象存储占用"
        />
      </StatGrid>

      <Card title="快捷入口" subtitle="常用管理功能">
        <div className="quick-grid">
          {QUICK_LINKS.map((item) => (
            <Link key={item.to} to={item.to} className="quick-link">
              <span className="quick-link__icon">{item.icon}</span>
              <span>
                <strong>{item.title}</strong>
                <span>{item.desc}</span>
              </span>
            </Link>
          ))}
        </div>
      </Card>
    </div>
  );
};

export default DashboardPage;
