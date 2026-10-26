import {
  redactSensitive,
  redactAndStringify,
  AUDIT_MAX_LENGTH,
} from './redact';

describe('redactSensitive', () => {
  it('替换密码与密钥类字段', () => {
    const result = redactSensitive({
      username: 'admin',
      password: 'P@ssw0rd',
      apiKey: 'sk-live-123456',
    }) as Record<string, unknown>;

    expect(result.username).toBe('admin');
    expect(result.password).toBe('***');
    expect(result.apiKey).toBe('***');
  });

  it('按子串匹配字段名，大小写不敏感', () => {
    const result = redactSensitive({
      newPassword: 'a',
      refreshToken: 'b',
      clientSecret: 'c',
      Authorization: 'd',
    }) as Record<string, unknown>;

    expect(Object.values(result)).toEqual(['***', '***', '***', '***']);
  });

  it('递归处理嵌套对象与数组', () => {
    const result = redactSensitive({
      user: { name: 'x', password: 'p' },
      list: [{ token: 't' }, { safe: 'ok' }],
    }) as Record<string, unknown>;

    expect((result.user as Record<string, unknown>).password).toBe('***');
    const list = result.list as Array<Record<string, unknown>>;
    expect(list[0].token).toBe('***');
    expect(list[1].safe).toBe('ok');
  });

  it('保留 Date，不把它拍成空对象', () => {
    const date = new Date('2026-01-01T00:00:00Z');
    const result = redactSensitive({ createdAt: date }) as Record<
      string,
      unknown
    >;
    expect(result.createdAt).toBe(date);
  });

  it('非对象入参原样返回', () => {
    expect(redactSensitive('plain')).toBe('plain');
    expect(redactSensitive(null)).toBeNull();
    expect(redactSensitive(42)).toBe(42);
  });
});

describe('redactAndStringify', () => {
  it('序列化前先脱敏', () => {
    const json = redactAndStringify({ password: 'p', name: 'n' });
    expect(json).not.toContain('"p"');
    expect(json).toContain('***');
    expect(json).toContain('"n"');
  });

  it('超过上限时截断并标注原始长度', () => {
    const long = { content: 'x'.repeat(AUDIT_MAX_LENGTH + 100) };
    const json = redactAndStringify(long)!;
    expect(json.length).toBeLessThan(AUDIT_MAX_LENGTH + 100);
    expect(json).toContain('truncated');
  });

  it('空值返回 null', () => {
    expect(redactAndStringify(undefined)).toBeNull();
    expect(redactAndStringify(null)).toBeNull();
  });
});
