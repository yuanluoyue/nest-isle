import * as path from 'path';
import * as winston from 'winston';
import DailyRotateFile from 'winston-daily-rotate-file';

/**
 * 日志输出策略：**默认只写 stdout**。
 *
 * 容器里写文件是反模式：
 *   - 不落卷就随容器销毁而丢；
 *   - 落了卷就要自己管轮转和清理；
 *   - 采集还得再挂一个 promtail 去读文件。
 * 交给容器运行时收 stdout，是唯一不会出错的做法。
 * 需要本地留档时显式打开 LOG_TO_FILE=true（仅建议开发/单机部署使用）。
 */

const isProduction = process.env.NODE_ENV === 'production';
const mode = (process.env.OBSERVABILITY ?? 'stdout').toLowerCase();
const pretty =
  process.env.LOG_PRETTY === 'true' ||
  (!isProduction && process.env.LOG_PRETTY !== 'false');
const toFile = process.env.LOG_TO_FILE === 'true';
/** none 模式仍然保留 warn/error —— 完全静默的进程无法排障 */
const level = mode === 'none' ? 'warn' : (process.env.LOG_LEVEL ?? 'info');

/** 结构化 JSON：一行一条，Loki / ES / CloudWatch 都能直接吃 */
const jsonFormat = winston.format.combine(
  winston.format.timestamp(),
  winston.format.errors({ stack: true }),
  winston.format.json(),
);

/** 控制台可读格式（仅开发） */
const prettyFormat = winston.format.combine(
  winston.format.timestamp({ format: 'HH:mm:ss.SSS' }),
  winston.format.errors({ stack: true }),
  winston.format.colorize(),
  winston.format.printf(
    ({
      timestamp,
      level: lvl,
      message,
      module,
      action,
      traceId,
      userId,
      duration,
      ...rest
    }) => {
      const prefix = [
        timestamp,
        `[${lvl}]`,
        module ? `[${module}]` : '',
        action ? `[${action}]` : '',
        traceId ? `trace:${traceId}` : '',
      ]
        .filter(Boolean)
        .join(' ');

      const parts = [prefix, message];
      if (userId) parts.push(`user:${userId}`);
      if (duration !== undefined) parts.push(`${duration}ms`);
      const extraKeys = Object.keys(rest).filter(
        (key) => key !== 'level' && key !== 'timestamp',
      );
      if (extraKeys.length > 0) {
        const extra = Object.fromEntries(
          extraKeys.map((key) => [key, rest[key]]),
        );
        parts.push(JSON.stringify(extra));
      }
      return parts.join(' ');
    },
  ),
);

export function createLoggerTransports(): winston.transport[] {
  const transports: winston.transport[] = [
    new winston.transports.Console({
      level,
      format: pretty ? prettyFormat : jsonFormat,
    }),
  ];

  if (toFile) {
    const dir = process.env.LOG_DIR ?? path.join(process.cwd(), 'logs');
    transports.push(
      new DailyRotateFile({
        dirname: path.join(dir, 'error'),
        filename: 'error-%DATE%.log',
        datePattern: 'YYYY-MM-DD',
        zippedArchive: true,
        maxSize: '20m',
        maxFiles: '14d',
        level: 'error',
        format: jsonFormat,
      }),
      new DailyRotateFile({
        dirname: path.join(dir, 'combined'),
        filename: 'combined-%DATE%.log',
        datePattern: 'YYYY-MM-DD',
        zippedArchive: true,
        maxSize: '20m',
        maxFiles: '14d',
        level,
        format: jsonFormat,
      }),
    );
  }

  return transports;
}

export function createWinstonConfig(): winston.LoggerOptions {
  return {
    level,
    transports: createLoggerTransports(),
    // 未捕获异常也要进日志，否则容器只会给你一个退出码
    exitOnError: false,
  };
}
