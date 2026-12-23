import { useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Tabs } from '../../../components/ui';
import AiModelPage from '../model';
import AiProviderPage from '../provider';
import AiPromptPage from '../prompt';
import AiPlaygroundPage from '../playground';

/**
 * AI 配置（对齐 autumnwater 的「AI 设置」单入口）。
 *
 * 原「Provider 管理 / Model 管理 / Playground / Prompt 管理」四个并列菜单，
 * 合并成一个页面里的 Tab：模型是高频主视图，供应商、提示词、调试台按需切换。
 * Tab 状态放在 location.hash（#model / #provider / #prompt / #playground），
 * 不占用 query，避免和列表页筛选参数互相覆盖，也支持直接复制链接定位。
 */
const TABS = [
  { key: 'model', label: '模型管理', render: () => <AiModelPage /> },
  { key: 'provider', label: '供应商', render: () => <AiProviderPage /> },
  { key: 'prompt', label: '提示词', render: () => <AiPromptPage /> },
  { key: 'playground', label: '调试台', render: () => <AiPlaygroundPage /> },
] as const;

type TabKey = (typeof TABS)[number]['key'];

const isTabKey = (value: string): value is TabKey =>
  TABS.some((tab) => tab.key === value);

const readTabFromHash = (): TabKey => {
  const hash = window.location.hash.replace(/^#/, '');
  return isTabKey(hash) ? hash : 'model';
};

export default function AiConfigPage() {
  const location = useLocation();
  const [activeKey, setActiveKey] = useState<TabKey>(readTabFromHash);

  // 从 Dashboard 快捷入口 / 旧链接跳进来时 hash 会变，同步切 Tab
  const hashTab = location.hash.replace(/^#/, '');
  const currentKey: TabKey = isTabKey(hashTab) ? hashTab : activeKey;

  const handleChange = (key: string) => {
    if (!isTabKey(key)) return;
    setActiveKey(key);
    // 只改 hash，不触发路由重渲染；刷新后仍能停在当前 Tab
    window.history.replaceState(
      null,
      '',
      `${window.location.pathname}${window.location.search}#${key}`,
    );
  };

  return (
    <Tabs
      className="console-tabs"
      activeKey={currentKey}
      onChange={handleChange}
      items={TABS.map((tab) => ({
        key: tab.key,
        label: tab.label,
        children: tab.render(),
      }))}
    />
  );
}
