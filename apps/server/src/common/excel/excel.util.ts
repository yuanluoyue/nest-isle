import ExcelJS from 'exceljs';
import { APP_NAME } from '../../config/app.constants';

/**
 * Excel 导入导出的小工具。
 *
 * 只做两件事：把对象数组写成 xlsx、把 xlsx 读成对象数组。
 * 业务侧只描述「有哪几列」，不碰单元格、样式和流。
 */

export interface ExcelColumn<T = Record<string, unknown>> {
  /** 内部字段名 */
  key: string;
  /** 表头文字，导入时按它反查 key */
  header: string;
  width?: number;
  transform?: (row: T) => string | number | null | undefined;
}

/** 表头样式：深底白字，冻结首行，方便几千行时滚动 */
const HEADER_FILL: ExcelJS.Fill = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: 'FF4B5563' },
};

export async function buildWorkbook<T>(
  sheetName: string,
  columns: ExcelColumn<T>[],
  rows: T[],
): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = APP_NAME;
  workbook.created = new Date();

  const sheet = workbook.addWorksheet(sheetName, {
    views: [{ state: 'frozen', ySplit: 1 }],
  });

  sheet.columns = columns.map((col) => ({
    header: col.header,
    key: col.key,
    width: col.width ?? 18,
  }));

  sheet.getRow(1).eachCell((cell) => {
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = HEADER_FILL;
    cell.alignment = { vertical: 'middle', horizontal: 'left' };
  });
  sheet.getRow(1).height = 22;

  for (const row of rows) {
    sheet.addRow(
      columns.reduce<Record<string, unknown>>((acc, col) => {
        acc[col.key] = col.transform ? col.transform(row) : row[col.key];
        return acc;
      }, {}),
    );
  }

  // 首列内容可能被 Excel 当成日期或科学计数法（如纯数字工号），统一按文本处理
  sheet.getColumn(1).numFmt = '@';

  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}

export interface ParsedSheet {
  /** 每行一个对象，key 是表头文字 */
  rows: Record<string, string>[];
  /** 数据行数（不含表头） */
  count: number;
}

/**
 * 解析上传的 xlsx。
 *
 * 只用第一张表：运维导模板时经常多留一张「填写说明」，按名字找表反而脆。
 * 所有单元格统一转字符串并 trim，避免 13800000000 和 "13800000000" 两种类型
 * 在业务层各写一遍兼容。
 */
export async function parseWorkbook(buffer: Buffer): Promise<ParsedSheet> {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer as unknown as ExcelJS.Buffer);

  const sheet = workbook.worksheets[0];
  if (!sheet) return { rows: [], count: 0 };

  const headerRow = sheet.getRow(1);
  const headers: string[] = [];
  headerRow.eachCell((cell, colNumber) => {
    headers[colNumber] = cellToString(cell.value);
  });

  const rows: Record<string, string>[] = [];
  sheet.eachRow((row, rowNumber) => {
    if (rowNumber === 1) return;

    const record: Record<string, string> = {};
    let hasValue = false;
    for (let col = 1; col < headers.length; col++) {
      const header = headers[col];
      if (!header) continue;
      const raw = row.getCell(col).value;
      const value = cellToString(raw);
      if (value) hasValue = true;
      record[header] = value;
    }
    // 整行空的时候跳过：模板末尾常有一堆空行，不跳过会报「第 38 行用户名为空」
    if (hasValue) rows.push(record);
  });

  return { rows, count: rows.length };
}

function cellToString(raw: ExcelJS.CellValue): string {
  if (raw === null || raw === undefined) return '';
  if (typeof raw === 'string') return raw.trim();
  if (typeof raw === 'number' || typeof raw === 'boolean') return String(raw);
  if (raw instanceof Date) return raw.toISOString();

  // 富文本 / 公式 / 超链接单元格
  if (typeof raw === 'object') {
    if ('text' in raw && typeof raw.text === 'string') return raw.text.trim();
    if ('result' in raw && raw.result !== undefined) {
      return cellToString(raw.result);
    }
    if ('richText' in raw && Array.isArray(raw.richText)) {
      return raw.richText
        .map((part) => part.text ?? '')
        .join('')
        .trim();
    }
  }
  // 走到这里说明是未识别的单元格类型（如共享公式对象），宁可留空也不要
  // 把 [object Object] 当成数据导进系统
  return '';
}
