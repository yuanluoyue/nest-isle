/**
 * 表格操作列自适应宽度。
 *
 * 操作按钮统一是 TableAction（24px 高的小图标按钮），按钮间距 4px，
 * 单元格左右内边距合计 20px。按「最多可能出现的按钮数」算宽：
 * 不再给每张表手写 80/140/280 这种拍脑袋宽度，按钮增减时宽度跟着变，
 * 固定列也不会因为留白过多而挤压其它列。
 */
export const actionColumnWidth = (buttonCount: number): number => {
  const count = Math.max(1, Math.floor(buttonCount));
  return count * 24 + (count - 1) * 4 + 20;
};
