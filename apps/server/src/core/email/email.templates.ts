/**
 * 邮件模板。
 * 用纯字符串而不是模板引擎：目前只有两三封事务邮件，
 * 引入 ejs/handlebars 只会多一个依赖和一套转义规则要维护。
 */

import { APP_TITLE } from '../../config/app.constants';

const BRAND = APP_TITLE;

function layout(title: string, body: string): string {
  return `<!doctype html>
<html lang="zh-CN">
  <body style="margin:0;padding:24px;background:#0b1120;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;margin:0 auto;background:#111827;border-radius:12px;padding:32px;color:#e5e7eb;">
      <tr><td>
        <p style="margin:0 0 4px;font-size:13px;color:#9ca3af;">${BRAND}</p>
        <h1 style="margin:0 0 20px;font-size:20px;color:#f9fafb;">${title}</h1>
        ${body}
        <p style="margin:28px 0 0;font-size:12px;color:#6b7280;">
          如果不是你本人的操作，忽略这封邮件即可，你的账号不会有任何变化。
        </p>
      </td></tr>
    </table>
  </body>
</html>`;
}

export function verificationCodeEmail(code: string, ttlMinutes: number) {
  return {
    subject: `${code} 是你的 ${BRAND} 验证码`,
    html: layout(
      '邮箱验证码',
      `<p style="margin:0 0 16px;font-size:14px;line-height:1.7;">在应用里输入下面的验证码完成验证：</p>
       <p style="margin:0 0 16px;font-size:32px;font-weight:600;letter-spacing:6px;color:#34d399;">${code}</p>
       <p style="margin:0;font-size:13px;color:#9ca3af;">验证码 ${ttlMinutes} 分钟内有效。</p>`,
    ),
    text: `你的 ${BRAND} 验证码是 ${code}，${ttlMinutes} 分钟内有效。`,
  };
}

export function passwordResetEmail(link: string, ttlMinutes: number) {
  return {
    subject: `重置你的 ${BRAND} 密码`,
    html: layout(
      '重置密码',
      `<p style="margin:0 0 16px;font-size:14px;line-height:1.7;">点击下面的按钮设置新密码：</p>
       <p style="margin:0 0 20px;">
         <a href="${link}" style="display:inline-block;padding:11px 22px;border-radius:8px;background:#34d399;color:#052e21;font-size:14px;font-weight:600;text-decoration:none;">设置新密码</a>
       </p>
       <p style="margin:0;font-size:13px;color:#9ca3af;">链接 ${ttlMinutes} 分钟内有效，且只能使用一次。</p>`,
    ),
    text: `打开链接重置密码：${link}（${ttlMinutes} 分钟内有效，仅可使用一次）`,
  };
}
