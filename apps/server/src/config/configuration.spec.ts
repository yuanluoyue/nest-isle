import configuration, { ConfigError } from './configuration';
import { APP_NAME, DB_NAME, STORAGE_BUCKET } from './app.constants';

const KEYS = [
  'NODE_ENV',
  'PORT',
  'DB_HOST',
  'DB_PORT',
  'DB_NAME',
  'DB_USER',
  'DB_PASSWORD',
  'JWT_SECRET',
  'JWT_EXPIRES_IN',
  'MINIO_ENDPOINT',
  'MINIO_PORT',
  'MINIO_ACCESS_KEY',
  'MINIO_SECRET_KEY',
  'MINIO_USE_SSL',
  'MINIO_BUCKET',
  'MINIO_PUBLIC_URL',
  'MINIO_USE_SSL',
  'REDIS_HOST',
  'REDIS_PORT',
  'REDIS_PASSWORD',
  'REDIS_DB',
  'OBSERVABILITY',
  'CORS_ORIGINS',
  'DATASOURCE_ALLOWED_HOSTS',
  'TENANT_MODE',
  'TENANT_CODE',
  'TENANT_NAME',
] as const;

describe('configuration', () => {
  const original: Record<string, string | undefined> = {};

  beforeEach(() => {
    KEYS.forEach((k) => {
      original[k] = process.env[k];
      delete process.env[k];
    });
  });

  afterEach(() => {
    KEYS.forEach((k) => {
      if (original[k] === undefined) delete process.env[k];
      else process.env[k] = original[k];
    });
  });

  it('默认值来自常量，不做任何派生', () => {
    const cfg = configuration();

    expect(cfg.appName).toBe(APP_NAME);
    expect(cfg.port).toBe(3000);
    expect(cfg.database.name).toBe(DB_NAME);
    expect(cfg.minio.bucket).toBe(STORAGE_BUCKET);
    expect(cfg.jwt.expiresIn).toBe('7d');
    expect(cfg.observability.mode).toBe('stdout');
  });

  it('APP_NAME 不再影响 DB_NAME / bucket / JWT_SECRET', () => {
    process.env.APP_NAME = 'my-cool-app';

    const cfg = configuration();

    expect(cfg.appName).toBe(APP_NAME);
    expect(cfg.database.name).toBe(DB_NAME);
    expect(cfg.minio.bucket).toBe(STORAGE_BUCKET);
    expect(cfg.jwt.secret).not.toContain('my-cool-app');
  });

  it('显式 env 覆盖默认值', () => {
    process.env.PORT = '4000';
    process.env.DB_HOST = 'db-host';
    process.env.DB_PORT = '6543';
    process.env.DB_NAME = 'custom_db';
    process.env.JWT_EXPIRES_IN = '1h';
    process.env.MINIO_USE_SSL = 'true';
    process.env.REDIS_DB = '2';

    const cfg = configuration();

    expect(cfg.port).toBe(4000);
    expect(cfg.database.host).toBe('db-host');
    expect(cfg.database.port).toBe(6543);
    expect(cfg.database.name).toBe('custom_db');
    expect(cfg.jwt.expiresIn).toBe('1h');
    expect(cfg.minio.useSSL).toBe(true);
    expect(cfg.redis.db).toBe(2);
  });

  it.each(['true', '1', 'yes', 'on', 'TRUE'])('布尔解析接受 %s', (value) => {
    process.env.MINIO_USE_SSL = value;
    expect(configuration().minio.useSSL).toBe(true);
  });

  it('非法整数直接抛错，而不是静默变成 NaN', () => {
    process.env.PORT = 'abc';
    expect(() => configuration()).toThrow(ConfigError);
  });

  it('生产环境缺少 JWT_SECRET 时拒绝启动', () => {
    process.env.NODE_ENV = 'production';
    expect(() => configuration()).toThrow(/JWT_SECRET/);
  });

  it('生产环境 JWT_SECRET 过短时拒绝启动', () => {
    process.env.NODE_ENV = 'production';
    process.env.JWT_SECRET = 'short';
    expect(() => configuration()).toThrow(/at least 16/);
  });

  it('生产环境提供合法 JWT_SECRET 时正常返回', () => {
    process.env.NODE_ENV = 'production';
    process.env.JWT_SECRET = 'a-very-long-production-secret-value';
    expect(configuration().jwt.secret).toBe(
      'a-very-long-production-secret-value',
    );
  });

  it('OBSERVABILITY 只接受白名单值', () => {
    process.env.OBSERVABILITY = 'otel';
    expect(configuration().observability.mode).toBe('otel');

    process.env.OBSERVABILITY = 'jaeger';
    expect(() => configuration()).toThrow(/OBSERVABILITY/);
  });

  it('CORS_ORIGINS 按逗号切分并去空格', () => {
    process.env.CORS_ORIGINS = 'https://a.com, https://b.com';
    expect(configuration().corsOrigins).toEqual([
      'https://a.com',
      'https://b.com',
    ]);
  });

  it('组织模式默认 single，且只接受白名单值', () => {
    expect(configuration().tenant.mode).toBe('single');

    process.env.TENANT_MODE = 'multi';
    expect(configuration().tenant.mode).toBe('multi');

    process.env.TENANT_MODE = 'saas';
    expect(() => configuration()).toThrow(/TENANT_MODE/);
  });

  it('组织标识可覆盖，默认 code 为 default', () => {
    expect(configuration().tenant.code).toBe('default');

    process.env.TENANT_CODE = 'acme';
    process.env.TENANT_NAME = 'Acme 科技';
    const tenant = configuration().tenant;
    expect(tenant.code).toBe('acme');
    expect(tenant.name).toBe('Acme 科技');
  });
});
