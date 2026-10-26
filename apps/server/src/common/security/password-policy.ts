/**
 * 密码策略。
 *
 * 规则刻意保守但不过分：企业客户做安全评审时，一定会问
 * 「密码有没有复杂度要求」和「登录失败有没有锁定」，这两条是必答项。
 *
 * 不追求「必须含大小写+符号+数字」那种把用户逼去写 Post-it 的策略，
 * 只挡两类真问题：太短、太常见。
 */

export interface PasswordRule {
  /** 最小长度 */
  minLength: number;
  /** 最大长度（bcrypt 只处理前 72 字节，超长没有意义还浪费 CPU） */
  maxLength: number;
  /** 是否要求同时包含字母和数字 */
  requireLetterAndDigit: boolean;
}

export const DEFAULT_PASSWORD_RULE: PasswordRule = {
  minLength: 8,
  maxLength: 72,
  requireLetterAndDigit: true,
};

/**
 * 常见弱口令。不做完整字典（那是几百 MB 的事），
 * 只覆盖「运维图省事会顺手填」的那一批。
 */
const WEAK_PASSWORDS = new Set([
  '12345678',
  '123456789',
  '1234567890',
  'password',
  'password1',
  'passw0rd',
  'qwerty123',
  'abc12345',
  'admin123',
  'admin1234',
  'administrator',
  'iloveyou',
  'welcome123',
  'letmein123',
  'test1234',
  'aa123456',
  'a1234567',
]);

export interface PasswordCheckResult {
  ok: boolean;
  message?: string;
}

/** 密码强度校验。返回第一条不满足的规则，而不是一次列全部，提示更好读。 */
export function validatePassword(
  password: string,
  rule: PasswordRule = DEFAULT_PASSWORD_RULE,
): PasswordCheckResult {
  if (!password || password.length < rule.minLength) {
    return { ok: false, message: `密码至少 ${rule.minLength} 位` };
  }
  if (password.length > rule.maxLength) {
    return { ok: false, message: `密码不能超过 ${rule.maxLength} 位` };
  }
  if (/\s/.test(password)) {
    return { ok: false, message: '密码不能包含空格' };
  }
  if (WEAK_PASSWORDS.has(password.toLowerCase())) {
    return { ok: false, message: '这个密码太常见了，换一个' };
  }
  if (rule.requireLetterAndDigit) {
    const hasLetter = /[a-zA-Z]/.test(password);
    const hasDigit = /\d/.test(password);
    if (!hasLetter || !hasDigit) {
      return { ok: false, message: '密码需同时包含字母和数字' };
    }
  }
  return { ok: true };
}
