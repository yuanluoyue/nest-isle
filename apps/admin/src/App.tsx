import { useEffect, useMemo, type CSSProperties } from 'react';
import { RouterProvider, createBrowserRouter } from 'react-router-dom';
import { App as AntdApp, ConfigProvider } from 'antd';
import zhCN from 'antd/locale/zh_CN';
import { routeObjects } from './router/routes';
import { ErrorBoundary } from './components/ErrorBoundary';
import { bindAntdAppApi } from './components/ui';
import { useSettingsStore } from './stores/settings';
import { themeOf } from './theme';

const router = createBrowserRouter(routeObjects);

/**
 * 把 AntdApp 提供的 context-aware 命令式 API 注入 UI 层。
 * 静态 Modal.confirm / message 渲染在 body 的独立 React 树里，
 * 拿不到 ConfigProvider 的主题与语言；走这里的实例才能跟随主题。
 */
const AntdApiBridge = () => {
  const api = AntdApp.useApp();
  useEffect(() => {
    bindAntdAppApi(api);
    return () => bindAntdAppApi(null);
  }, [api]);
  return null;
};

function App() {
  const themeMode = useSettingsStore((s) => s.themeMode);
  const theme = useMemo(() => themeOf(themeMode), [themeMode]);

  // antd 弹窗/抽屉挂到 body，拿不到 .console-root 上的变量；
  // 同步一份到根节点，让弹窗里的边框/文字/背景与页面保持同一套主题。
  useEffect(() => {
    const root = document.documentElement;
    const vars = theme.cssVars;
    const keys = Object.keys(vars);
    for (const key of keys) root.style.setProperty(key, vars[key]);
    root.dataset.theme = themeMode;
    return () => {
      for (const key of keys) root.style.removeProperty(key);
      delete root.dataset.theme;
    };
  }, [theme, themeMode]);

  return (
    <ErrorBoundary>
      <ConfigProvider locale={zhCN} theme={theme.antd}>
        <AntdApp>
          <AntdApiBridge />
          <div
            className="console-root"
            data-theme={themeMode}
            style={theme.cssVars as CSSProperties}
          >
            <RouterProvider router={router} />
          </div>
        </AntdApp>
      </ConfigProvider>
    </ErrorBoundary>
  );
}

export default App;
