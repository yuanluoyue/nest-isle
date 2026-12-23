import {
  APP_NAME,
  APP_TITLE,
  DB_NAME,
  DEFAULT_EMAIL_FROM,
  DEFAULT_TENANT_CODE,
  DEFAULT_TENANT_NAME,
  STORAGE_BUCKET,
} from './app.constants';

/**
 * 配置分三类，别混：
 *   ① 业务常量   → app.constants.ts（写死，改代码即改）
 *   ② 连接信息   → env，生产缺失直接崩（required）
 *   ③ 运行时可变 → sys_config 表（后台维护）
 *
 * 这里只处理 ②。所有键统一 camelCase 嵌套，
 * 不再出现「驼峰键 + 原始大写 env 名」两套命名并存的情况。
 */

export class ConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ConfigError';
  }
}

const isProduction = () => process.env.NODE_ENV === 'production';

function str(key: string, fallback: string): string {
  const value = process.env[key];
  return value === undefined || value.trim() === '' ? fallback : value;
}

function int(key: string, fallback: number): number {
  const raw = process.env[key];
  if (raw === undefined || raw.trim() === '') return fallback;
  const parsed = Number.parseInt(raw, 10);
  if (Number.isNaN(parsed)) {
    throw new ConfigError(
      `Environment variable ${key} must be an integer, got "${raw}"`,
    );
  }
  return parsed;
}

function bool(key: string, fallback: boolean): boolean {
  const raw = process.env[key];
  if (raw === undefined || raw.trim() === '') return fallback;
  return ['1', 'true', 'yes', 'on'].includes(raw.trim().toLowerCase());
}

function num(key: string, fallback: number): number {
  const raw = process.env[key];
  if (raw === undefined || raw.trim() === '') return fallback;
  const parsed = Number(raw);
  return Number.isNaN(parsed) ? fallback : parsed;
}

/**
 * 生产必填；仅开发环境允许兜底。
 * 生产缺 key 时直接抛错阻止启动 —— 宁可起不来，也别带公开默认值对外服务。
 */
function required(key: string, devFallback: string): string {
  const value = process.env[key];
  if (value !== undefined && value.trim() !== '') {
    if (isProduction() && value.length < 16) {
      throw new ConfigError(
        `Environment variable ${key} must be at least 16 chars in production`,
      );
    }
    return value;
  }
  if (isProduction()) {
    throw new ConfigError(
      `Missing required environment variable: ${key}. Refusing to start in production.`,
    );
  }
  return devFallback;
}

function list(key: string, fallback: string[]): string[] {
  const raw = process.env[key];
  if (raw === undefined || raw.trim() === '') return fallback;
  return raw
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

export type ObservabilityMode = 'none' | 'stdout' | 'otel';

function observabilityMode(): ObservabilityMode {
  const raw = str('OBSERVABILITY', 'stdout').toLowerCase();
  if (raw === 'none' || raw === 'stdout' || raw === 'otel') return raw;
  throw new ConfigError(
    `OBSERVABILITY must be one of: none | stdout | otel, got "${raw}"`,
  );
}

/**
 * 组织模式：
 *   single —— 一个部署只服务一个组织（默认）。数据全库共享，没有任何租户过滤。
 *   multi  —— 一个部署服务多个组织。**当前代码尚未实现数据隔离**，
 *             打开会直接拒绝启动，避免"以为隔离了其实没有"。
 */
export type TenantMode = 'single' | 'multi';

function tenantMode(): TenantMode {
  const raw = str('TENANT_MODE', 'single').toLowerCase();
  if (raw === 'single' || raw === 'multi') return raw;
  throw new ConfigError(
    `TENANT_MODE must be one of: single | multi, got "${raw}"`,
  );
}

export default () => {
  return {
    appName: APP_NAME,
    appTitle: APP_TITLE,
    env: str('NODE_ENV', 'development'),
    port: int('PORT', 3000),
    /** 允许的前端来源，逗号分隔 */
    corsOrigins: list('CORS_ORIGINS', [
      'http://localhost:5173',
      'http://localhost:5174',
    ]),
    database: {
      host: str('DB_HOST', 'localhost'),
      port: int('DB_PORT', 5432),
      // 显式默认值，不再由 APP_NAME 派生
      name: str('DB_NAME', DB_NAME),
      user: str('DB_USER', 'postgres'),
      password: str('DB_PASSWORD', 'postgres'),
      // 连接池：postgres.js 默认 max=10 且没有空闲/建连超时。
      // 多副本部署时每个副本各占 max 条连接，副本一多就容易打满 PG 的
      // max_connections，所以这里全部显式化并允许用环境变量按实例调。
      poolMax: int('DB_POOL_MAX', 10),
      idleTimeout: int('DB_POOL_IDLE_TIMEOUT', 20),
      connectTimeout: int('DB_POOL_CONNECT_TIMEOUT', 10),
      maxLifetime: int('DB_POOL_MAX_LIFETIME', 1800),
    },
    payment: {
      // mock = 本地模拟通道（仍走验签，可完整跑通订阅闭环）
      provider: str('PAYMENT_PROVIDER', 'mock'),
      mockSecret: str('PAYMENT_MOCK_SECRET', 'mock-pay-secret-change-me'),
    },
    email: {
      // console = 只写日志不发信（开发态）；接真实通道时新增 provider
      provider: str('EMAIL_PROVIDER', 'console'),
      from: str('EMAIL_FROM', DEFAULT_EMAIL_FROM),
      // 邮件里的链接要指向前端站点，不能是 API 域名
      appUrl: str('APP_PUBLIC_URL', 'http://localhost:5174'),
    },
    jwt: {
      secret: required('JWT_SECRET', 'dev-only-insecure-secret-change-me'),
      expiresIn: str('JWT_EXPIRES_IN', '7d'),
      refreshExpiresIn: str('JWT_REFRESH_EXPIRES_IN', '30d'),
    },
    minio: {
      endpoint: str('MINIO_ENDPOINT', 'localhost'),
      port: int('MINIO_PORT', 9000),
      accessKey: str('MINIO_ACCESS_KEY', 'minioadmin'),
      secretKey: str('MINIO_SECRET_KEY', 'minioadmin'),
      useSSL: bool('MINIO_USE_SSL', false),
      bucket: str('MINIO_BUCKET', STORAGE_BUCKET),
      publicUrl: str('MINIO_PUBLIC_URL', 'http://localhost:9000'),
    },
    redis: {
      host: str('REDIS_HOST', 'localhost'),
      port: int('REDIS_PORT', 6379),
      password: str('REDIS_PASSWORD', ''),
      db: int('REDIS_DB', 0),
    },
    /** 启动时执行迁移 / 种子（容器 entrypoint 打开） */
    bootstrap: {
      runMigrations: bool('RUN_MIGRATIONS', false),
      runSeed: bool('RUN_SEED', false),
    },
    /**
     * 组织 / 租户。
     * single 模式下 code/name 只在「首次建库」时决定那一行初始值，
     * 之后以数据库里的为准（后台可改），改 env 不会覆盖已有数据。
     */
    tenant: {
      mode: tenantMode(),
      code: str('TENANT_CODE', DEFAULT_TENANT_CODE),
      name: str('TENANT_NAME', DEFAULT_TENANT_NAME),
    },
    observability: {
      mode: observabilityMode(),
      serviceName: str('OTEL_SERVICE_NAME', APP_NAME),
      otlpEndpoint: str('OTEL_EXPORTER_OTLP_ENDPOINT', 'http://localhost:4318'),
      sampleRatio: num('OTEL_TRACES_SAMPLER_ARG', 0.1),
      logPretty: bool('LOG_PRETTY', !isProduction()),
      logToFile: bool('LOG_TO_FILE', false),
    },
    /** 表单 API 数据源 SSRF 防护 */
    datasource: {
      allowedHosts: list('DATASOURCE_ALLOWED_HOSTS', []),
      allowPrivateNetwork: bool('DATASOURCE_ALLOW_PRIVATE', false),
    },
    auth: {
      /** true 时所有登录必须带验证码（C 端默认免验证码，靠限流兜底） */
      requireCaptcha: bool('AUTH_REQUIRE_CAPTCHA', false),
      /** 是否开放 C 端自助注册 */
      allowRegistration: bool('AUTH_ALLOW_REGISTRATION', true),
      /**
       * 单会话模式：每次登录踢掉该用户其它会话。
       * 默认 false，允许多标签页 / 多设备同时在线；
       * 打开后旧 token 会立刻因 session 被删而失效（refresh 也救不回来）。
       */
      singleSession: bool('AUTH_SINGLE_SESSION', false),
    },
    throttle: {
      ttlSeconds: int('THROTTLE_TTL', 60),
      limit: int('THROTTLE_LIMIT', 200),
    },
  };
};
