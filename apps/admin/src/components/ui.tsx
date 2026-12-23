/* eslint-disable react-refresh/only-export-components -- UI 适配层同时导出组件与命令式 API */
import type { CSSProperties, ReactNode } from 'react';
import {
  App as AntdApp,
  Alert as AntAlert,
  Button as AntButton,
  Card as AntCard,
  Empty as AntEmpty,
  Modal as AntModal,
  Skeleton,
  Spin,
  Tag,
  Tooltip,
  Typography,
} from 'antd';
import type {
  AlertProps,
  CardProps as AntCardProps,
  EmptyProps as AntEmptyProps,
} from 'antd';
import { message as staticMessage } from 'antd';

/**
 * 管理后台 UI 适配层（唯一组件出口）。
 *
 * 对齐 autumnwater console-kit：页面不直接 import antd，
 * 通用件统一从这里取，将来换组件库或调主题只改这一层。
 * 命令式 message/confirm 走 AntdApp.useApp() 注入的实例，
 * 才能继承 ConfigProvider 的主题与语言。
 */
export {
  App,
  Avatar,
  Badge,
  Breadcrumb,
  Button,
  Checkbox,
  Col,
  Descriptions,
  Drawer,
  Dropdown,
  Form,
  Input,
  InputNumber,
  Layout,
  List,
  Menu,
  Modal,
  Popconfirm,
  Popover,
  Result,
  Row,
  Select,
  Skeleton,
  Space,
  Spin,
  Statistic,
  Switch,
  Table,
  Tabs,
  Tag,
  theme,
  Tooltip,
  Transfer,
  Tree,
  TreeSelect,
  Typography,
  Upload,
} from 'antd';
export type { AlertProps, ButtonProps, MenuProps, TableProps } from 'antd';

/** 提示条默认允许关闭；需要常驻时显式传 closable={false}。 */
export const Alert = ({ closable = true, ...props }: AlertProps) => (
  <AntAlert closable={closable} {...props} />
);

/** 卡片：在 antd Card 上补 subtitle / action 语义，其余属性原样透传。 */
export const Card = ({
  title,
  subtitle,
  action,
  extra,
  children,
  ...rest
}: AntCardProps & {
  readonly subtitle?: ReactNode;
  readonly action?: ReactNode;
}) => (
  <AntCard
    {...rest}
    title={
      title || subtitle ? (
        <span>
          {title}
          {subtitle ? <span className="console-card__sub">{subtitle}</span> : null}
        </span>
      ) : undefined
    }
    extra={action ?? extra}
  >
    {children}
  </AntCard>
);

/** 空态：默认不显示插图，与全站紧凑风格一致。 */
export const Empty = ({ image = null, ...props }: AntEmptyProps) => (
  <AntEmpty image={image} {...props} />
);

type AntdAppApi = ReturnType<typeof AntdApp.useApp>;
let antdAppApi: AntdAppApi | null = null;

/** 由外壳里的 bridge 在挂载时注入 context-aware 的 message / modal 实例。 */
export const bindAntdAppApi = (api: AntdAppApi | null): void => {
  antdAppApi = api;
};

export const confirm: typeof AntModal.confirm = (props) =>
  (antdAppApi?.modal.confirm ?? AntModal.confirm)(props);

export const message: typeof staticMessage = new Proxy(staticMessage, {
  get(_target, prop) {
    const source = (antdAppApi?.message ?? staticMessage) as typeof staticMessage;
    const value = Reflect.get(source, prop, source);
    return typeof value === 'function' ? value.bind(source) : value;
  },
});

/* ── 页面标题 ─────────────────────────────────────────── */

export interface PageHeaderProps {
  readonly title: ReactNode;
  readonly description?: ReactNode;
  readonly extra?: ReactNode;
}

export const PageHeader = ({ title, description, extra }: PageHeaderProps) => (
  <div className="console-page-header">
    <div>
      <Typography.Title level={3} className="console-page-header__title">
        {title}
      </Typography.Title>
      {description ? (
        <Typography.Paragraph className="console-page-header__desc">
          {description}
        </Typography.Paragraph>
      ) : null}
    </div>
    {extra ? <div className="console-page-header__extra">{extra}</div> : null}
  </div>
);

/* ── 语义标签 ─────────────────────────────────────────── */

export type Tone = 'neutral' | 'primary' | 'success' | 'warning' | 'danger';

const TONE_COLOR: Readonly<Record<Tone, string | undefined>> = {
  neutral: undefined,
  primary: 'blue',
  success: 'green',
  warning: 'orange',
  danger: 'red',
};

export interface StatusTagProps {
  readonly tone?: Tone;
  readonly children: ReactNode;
  readonly className?: string;
}

export const StatusTag = ({ tone = 'neutral', children, className }: StatusTagProps) => (
  <Tag color={TONE_COLOR[tone]} className={className} bordered={tone === 'neutral'}>
    {children}
  </Tag>
);

/* ── 统计卡 ───────────────────────────────────────────── */

export type StatTone = 'default' | 'primary' | 'success' | 'warning' | 'danger';

export interface StatCardProps {
  readonly label: ReactNode;
  readonly value: ReactNode;
  readonly suffix?: ReactNode;
  readonly hint?: ReactNode;
  readonly tone?: StatTone;
  readonly icon?: ReactNode;
}

export const StatCard = ({
  label,
  value,
  suffix,
  hint,
  tone = 'default',
  icon,
}: StatCardProps) => (
  <div className={`console-stat${tone === 'default' ? '' : ` console-stat--${tone}`}`}>
    <div className="console-stat__label">
      {icon ? <span className="console-stat__icon">{icon}</span> : null}
      <span>{label}</span>
    </div>
    <div className="console-stat__value">
      <span>{value}</span>
      {suffix ? <small>{suffix}</small> : null}
    </div>
    {hint !== undefined && hint !== null ? (
      <div className="console-stat__hint">{hint}</div>
    ) : null}
  </div>
);

export const StatGrid = ({
  children,
  columns,
}: {
  readonly children: ReactNode;
  readonly columns?: number;
}) => (
  <div
    className="console-stat-grid"
    style={
      columns
        ? ({ '--stat-columns': columns } as CSSProperties)
        : undefined
    }
  >
    {children}
  </div>
);

/* ── 图标动作按钮：列表里只露图标，hover 显示文字 ─────── */

export const IconButton = ({
  label,
  icon,
  onClick,
  danger,
  disabled,
}: {
  readonly label: string;
  readonly icon: ReactNode;
  readonly onClick?: () => void;
  readonly danger?: boolean;
  readonly disabled?: boolean;
}) => (
  <Tooltip title={label}>
    <AntButton
      type="text"
      size="small"
      shape="circle"
      icon={icon}
      onClick={onClick}
      danger={danger}
      disabled={disabled}
      aria-label={label}
    />
  </Tooltip>
);

/* ── 加载占位 ─────────────────────────────────────────── */

export const Loading = ({ tip }: { readonly tip?: ReactNode }) => (
  <div className="console-loading">
    <Spin tip={tip} />
  </div>
);

/** 页面级骨架屏：与真实页面同构的占位，避免加载完成时布局抖动 */
export const PageSkeleton = ({ rows = 6 }: { readonly rows?: number }) => (
  <div className="console-skeleton" aria-busy="true">
    <Skeleton active title={{ width: 180 }} paragraph={{ rows: 2 }} />
    <div style={{ height: 16 }} />
    <Skeleton active title={false} paragraph={{ rows }} />
  </div>
);

/** 行内骨架：按钮/文本位置的小范围加载占位 */
export const InlineSkeleton = ({ width = 120 }: { readonly width?: number }) => (
  <Skeleton.Input active size="small" style={{ width }} />
);
