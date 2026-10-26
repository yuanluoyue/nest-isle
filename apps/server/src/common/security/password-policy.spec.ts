import { validatePassword } from './password-policy';

describe('validatePassword', () => {
  it('接受长度足够且含字母数字的密码', () => {
    expect(validatePassword('Passw0rd2026').ok).toBe(true);
  });

  it('拒绝过短的密码', () => {
    const result = validatePassword('ab1');
    expect(result.ok).toBe(false);
    expect(result.message).toContain('至少 8 位');
  });

  it('拒绝纯字母或纯数字', () => {
    expect(validatePassword('abcdefgh').ok).toBe(false);
    expect(validatePassword('12345678').ok).toBe(false);
  });

  it('拒绝常见弱口令', () => {
    const result = validatePassword('password1');
    expect(result.ok).toBe(false);
    expect(result.message).toContain('太常见');
  });

  it('拒绝含空格的密码', () => {
    expect(validatePassword('Passw0rd 2026').ok).toBe(false);
  });

  it('拒绝超过 bcrypt 有效长度的密码', () => {
    expect(validatePassword(`a1${'x'.repeat(80)}`).ok).toBe(false);
  });

  it('弱口令判断不区分大小写', () => {
    expect(validatePassword('PassWord1').ok).toBe(false);
  });
});
