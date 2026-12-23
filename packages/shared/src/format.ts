/** 分 → 展示用金额，去掉多余的小数位 */
export function formatCny(cents: number): string {
  const yuan = cents / 100;
  return Number.isInteger(yuan) ? String(yuan) : yuan.toFixed(2);
}
