import type { ReactNode } from 'react';
import { Button, Popconfirm, Tooltip } from './ui';

export interface TableActionConfirm {
  readonly title: string;
  readonly description?: string;
  readonly onConfirm: () => void | Promise<void>;
}

export interface TableActionProps {
  readonly title: string;
  readonly icon: ReactNode;
  readonly onClick?: () => void;
  readonly danger?: boolean;
  readonly disabled?: boolean;
  readonly loading?: boolean;
  readonly confirm?: TableActionConfirm;
}

/**
 * 表格行内操作按钮：统一使用 icon + hover 文字提示。
 * 传 confirm 时自动包一层 Popconfirm 二次确认。
 */
export function TableAction({
  title,
  icon,
  onClick,
  danger,
  disabled,
  loading,
  confirm,
}: TableActionProps) {
  const button = (
    <Tooltip title={title}>
      <Button
        type="text"
        size="small"
        danger={danger}
        disabled={disabled}
        loading={loading}
        icon={icon}
        aria-label={title}
        onClick={confirm ? undefined : onClick}
      />
    </Tooltip>
  );

  if (!confirm) return button;
  return (
    <Popconfirm title={confirm.title} description={confirm.description} onConfirm={confirm.onConfirm}>
      {button}
    </Popconfirm>
  );
}
