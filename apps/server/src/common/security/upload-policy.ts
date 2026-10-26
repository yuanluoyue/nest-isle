/**
 * 上传白名单。
 *
 * 之前只靠 @fastify/multipart 的 10MB 限制，不校验类型——
 * 把 payload.html 或 .svg 传上来，MinIO 会按 Content-Type 原样返回，
 * 打开就是同源下的一个可执行页面（存储域名和主站同域时就是 XSS）。
 *
 * 策略：扩展名 + MIME 双重校验，两者必须同时命中同一行配置。
 * 只校验 MIME 不够——客户端可以随便伪造 Content-Type；
 * 只校验扩展名也不够——同一扩展名下的解析行为由浏览器按 MIME 决定。
 */

/** 扩展名 → 允许的 MIME 列表 */
const ALLOWED_TYPES: Record<string, string[]> = {
  '.jpg': ['image/jpeg'],
  '.jpeg': ['image/jpeg'],
  '.png': ['image/png'],
  '.gif': ['image/gif'],
  '.webp': ['image/webp'],
  '.pdf': ['application/pdf'],
  '.txt': ['text/plain'],
  '.csv': ['text/csv', 'application/vnd.ms-excel', 'text/plain'],
  '.doc': ['application/msword'],
  '.docx': [
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  ],
  '.xls': ['application/vnd.ms-excel'],
  '.xlsx': [
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ],
  '.ppt': ['application/vnd.ms-powerpoint'],
  '.pptx': [
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  ],
  '.zip': ['application/zip', 'application/x-zip-compressed'],
};

const IMAGE_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.gif', '.webp']);

/** 明确拉黑：这些即使 MIME 伪装成图片也不收 */
const BLOCKED_EXTENSIONS = new Set([
  '.html',
  '.htm',
  '.xhtml',
  '.svg',
  '.svgz',
  '.js',
  '.mjs',
  '.php',
  '.jsp',
  '.asp',
  '.aspx',
  '.sh',
  '.bat',
  '.exe',
  '.dll',
  '.jar',
  '.war',
]);

export interface UploadCandidate {
  originalname: string;
  mimetype: string;
  size: number;
}

export interface UploadCheckOptions {
  /** 只允许图片（头像、富文本插图） */
  imagesOnly?: boolean;
  /** 单个文件最大字节数，默认 10MB */
  maxSize?: number;
}

export interface UploadCheckResult {
  /** 小写、带点的扩展名，如 .png */
  ext: string;
}

export class UploadRejectedError extends Error {}

export const DEFAULT_MAX_UPLOAD_SIZE = 10 * 1024 * 1024;
export const MAX_AVATAR_SIZE = 2 * 1024 * 1024;

/**
 * 校验不通过直接抛错，通过则返回规范化后的扩展名。
 * 返回 ext 而不是让调用方自己再 split 一次，是为了避免两处解析规则不一致。
 */
export function assertUploadAllowed(
  file: UploadCandidate,
  options: UploadCheckOptions = {},
): UploadCheckResult {
  const maxSize = options.maxSize ?? DEFAULT_MAX_UPLOAD_SIZE;

  if (file.size <= 0) {
    throw new UploadRejectedError('文件内容为空');
  }
  if (file.size > maxSize) {
    throw new UploadRejectedError(
      `文件超过大小上限（${Math.floor(maxSize / 1024 / 1024)} MB）`,
    );
  }

  const match = /\.([a-zA-Z0-9]+)$/.exec(file.originalname ?? '');
  if (!match) {
    throw new UploadRejectedError('文件缺少扩展名');
  }
  const ext = `.${match[1].toLowerCase()}`;

  if (BLOCKED_EXTENSIONS.has(ext)) {
    throw new UploadRejectedError(`不允许上传 ${ext} 文件`);
  }
  if (options.imagesOnly && !IMAGE_EXTENSIONS.has(ext)) {
    throw new UploadRejectedError('只允许上传图片');
  }

  const allowedMimes = ALLOWED_TYPES[ext];
  if (!allowedMimes) {
    throw new UploadRejectedError(`不支持的文件类型：${ext}`);
  }

  const mime = (file.mimetype ?? '').toLowerCase().split(';')[0].trim();
  if (!allowedMimes.includes(mime)) {
    throw new UploadRejectedError(
      `文件类型与内容不匹配（${ext} 不允许 ${mime || '未知类型'}）`,
    );
  }

  return { ext };
}
