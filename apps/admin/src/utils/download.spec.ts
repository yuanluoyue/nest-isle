import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { filenameFromDisposition, downloadBlob } from './download';

describe('filenameFromDisposition', () => {
  it('没有响应头时使用兜底文件名', () => {
    expect(filenameFromDisposition(undefined, 'users.xlsx')).toBe('users.xlsx');
    expect(filenameFromDisposition('', 'users.xlsx')).toBe('users.xlsx');
  });

  it('优先解析 RFC 5987 的 filename* 并做 URL 解码', () => {
    const disposition =
      'attachment; filename="fallback.xlsx"; filename*=UTF-8\'\'%E7%94%A8%E6%88%B7%E5%AF%BC%E5%87%BA.xlsx';

    expect(filenameFromDisposition(disposition, 'users.xlsx')).toBe(
      '用户导出.xlsx',
    );
  });

  it('filename* 解码失败时退回普通 filename', () => {
    const disposition = 'attachment; filename="plain.xlsx"; filename*=UTF-8\'\'%E0%A4%A';

    expect(filenameFromDisposition(disposition, 'users.xlsx')).toBe(
      'plain.xlsx',
    );
  });

  it('支持带引号与不带引号的普通 filename', () => {
    expect(
      filenameFromDisposition('attachment; filename="report.xlsx"', 'f.xlsx'),
    ).toBe('report.xlsx');
    expect(
      filenameFromDisposition('attachment; filename=report.xlsx', 'f.xlsx'),
    ).toBe('report.xlsx');
  });

  it('既没有 filename 也没有 filename* 时使用兜底文件名', () => {
    expect(filenameFromDisposition('attachment', 'f.xlsx')).toBe('f.xlsx');
  });
});

describe('downloadBlob', () => {
  const originalDocument = (globalThis as any).document;
  const originalCreate = URL.createObjectURL;
  const originalRevoke = URL.revokeObjectURL;

  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    (globalThis as any).document = originalDocument;
    URL.createObjectURL = originalCreate;
    URL.revokeObjectURL = originalRevoke;
  });

  it('创建临时链接触发下载并在 1 秒后释放 URL', () => {
    const link = {
      href: '',
      download: '',
      click: vi.fn(),
    };
    const appendChild = vi.fn();
    const removeChild = vi.fn();
    (globalThis as any).document = {
      createElement: vi.fn(() => link),
      body: { appendChild, removeChild },
    };
    URL.createObjectURL = vi.fn(() => 'blob:mock-url');
    URL.revokeObjectURL = vi.fn();

    const blob = new Blob(['x']);
    downloadBlob(blob, 'users.xlsx');

    expect(URL.createObjectURL).toHaveBeenCalledWith(blob);
    expect(link.href).toBe('blob:mock-url');
    expect(link.download).toBe('users.xlsx');
    expect(appendChild).toHaveBeenCalledWith(link);
    expect(link.click).toHaveBeenCalled();
    expect(removeChild).toHaveBeenCalledWith(link);
    expect(URL.revokeObjectURL).not.toHaveBeenCalled();

    vi.advanceTimersByTime(1000);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:mock-url');
  });
});
