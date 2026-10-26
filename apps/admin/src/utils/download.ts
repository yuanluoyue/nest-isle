/**
 * 从 Content-Disposition 里取文件名。
 * 后端同时给了 filename 和 filename*（RFC 5987），优先用后者，
 * 它才是 UTF-8 中文名的那份。
 */
export function filenameFromDisposition(
  disposition: string | undefined,
  fallback: string,
): string {
  if (!disposition) return fallback;

  const utf8 = /filename\*=UTF-8''([^;]+)/i.exec(disposition);
  if (utf8?.[1]) {
    try {
      return decodeURIComponent(utf8[1]);
    } catch {
      // 解码失败就退回普通 filename
    }
  }

  const plain = /filename="?([^";]+)"?/i.exec(disposition);
  return plain?.[1] ?? fallback;
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  // 立刻 revoke 在部分浏览器会让下载拿不到内容，下一帧再释放
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
