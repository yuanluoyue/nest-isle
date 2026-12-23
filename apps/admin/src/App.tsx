import { RouterProvider, createBrowserRouter } from 'react-router-dom';
import { ConfigProvider, theme } from 'antd';
import zhCN from 'antd/locale/zh_CN';
import { routeObjects } from './router/routes';
import { ErrorBoundary } from './components/ErrorBoundary';
import { useSettingsStore } from './stores/settings';

const router = createBrowserRouter(routeObjects);

// 只覆盖颜色，尺寸、圆角、紧凑度等全部沿用 antd 默认
const lightTheme = {
  token: {
    colorPrimary: '#2E7D52',
    colorInfo: '#64A6BD',
    colorSuccess: '#3D9970',
    colorWarning: '#E6B86C',
    colorError: '#D15B47',
    colorTextBase: '#1F2925',
    colorBgLayout: '#F8FBF9',
    colorBorder: '#E2EBE7',
  },
};

const darkTheme = {
  token: {
    colorPrimary: '#2E7D52',
    colorInfo: '#64A6BD',
    colorSuccess: '#3D9970',
    colorWarning: '#E6B86C',
    colorError: '#D15B47',
  },
  algorithm: theme.darkAlgorithm,
};

function App() {
  const themeMode = useSettingsStore((s) => s.themeMode);

  return (
    <ErrorBoundary>
      <ConfigProvider
        locale={zhCN}
        theme={themeMode === 'dark' ? darkTheme : lightTheme}
      >
        <RouterProvider router={router} />
      </ConfigProvider>
    </ErrorBoundary>
  );
}

export default App;
