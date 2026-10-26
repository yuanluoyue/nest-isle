/** 邮件端口。换 SMTP / Resend / 阿里云邮件推送只需新增一个实现，业务代码不动。 */
export interface EmailMessage {
  to: string;
  subject: string;
  html: string;
  /** 纯文本兜底，部分邮件客户端不渲染 HTML */
  text?: string;
}

export interface EmailSendResult {
  id: string;
  provider: string;
}

export interface EmailPort {
  send(message: EmailMessage): Promise<EmailSendResult>;
}

export const EMAIL_PORT = Symbol('EMAIL_PORT');
