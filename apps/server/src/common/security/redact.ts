/**
 * 敏感字段脱敏 + 长文本截断。
 *
 * 两个使用方：结构化日志（logger.service）和操作审计表（operate-log.interceptor）。
 * 后者尤其重要——审计表是长期存档，一旦把用户密码、第三方 API Key
 * 原样写进去，删库都清不干净。
 */

const SENSITIVE_KEYS = [
  'password',
  'token',
  'accesstoken',
  'refreshtoken',
  'apikey',
  'secret',
  'authorization',
  'cookie',
  'signature',
  'privatekey',
];

/** 审计表里单字段的最大字符数。列表响应动辄几十 KB，不截断会把日志表撑爆。 */
export const AUDIT_MAX_LENGTH = 4000;

function isSensitiveKey(key: string): boolean {
  const lower = key.toLowerCase();
  return SENSITIVE_KEYS.some((sk) => lower.includes(sk));
}

/**
 * 递归替换敏感字段的值。
 * 只处理纯对象与数组，遇到 Date / Buffer / 类实例原样返回，
 * 避免把它们拍平成 `{}` 之后看不出问题。
 */
export function redactSensitive(data: unknown): unknown {
  if (!data || typeof data !== 'object') return data;
  if (Array.isArray(data)) return data.map(redactSensitive);
  if (data instanceof Date) return data;

  const proto = Object.getPrototypeOf(data) as object | null;
  if (proto !== null && proto !== Object.prototype) return data;

  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(data as Record<string, unknown>)) {
    if (isSensitiveKey(key)) {
      result[key] = '***';
    } else if (typeof value === 'object' && value !== null) {
      result[key] = redactSensitive(value);
    } else {
      result[key] = value;
    }
  }
  return result;
}

/**
 * 脱敏后序列化，并截断到 maxLength。
 * 超长时保留开头并标注原始长度，方便判断「是不是存错了东西」。
 */
export function redactAndStringify(
  data: unknown,
  maxLength = AUDIT_MAX_LENGTH,
): string | null {
  if (data === undefined || data === null) return null;

  let json: string;
  if (typeof data === 'string') {
    json = data;
  } else {
    try {
      json = JSON.stringify(redactSensitive(data));
    } catch {
      return '[unserializable]';
    }
  }
  if (json === undefined) return null;

  return json.length > maxLength
    ? `${json.slice(0, maxLength)}…[truncated, total ${json.length} chars]`
    : json;
}
