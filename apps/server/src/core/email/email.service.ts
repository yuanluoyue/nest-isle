import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Inject } from '@nestjs/common';
import { EMAIL_PORT, type EmailPort } from './email.port';
import { verificationCodeEmail, passwordResetEmail } from './email.templates';

/** 业务侧只跟这个服务打交道，不直接接触端口，也不关心用哪家通道 */
@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);

  constructor(
    @Inject(EMAIL_PORT) private readonly port: EmailPort,
    private readonly configService: ConfigService,
  ) {}

  private get from() {
    return this.configService.get<string>('email.from', 'no-reply@localhost');
  }

  private get appUrl() {
    return this.configService
      .get<string>('email.appUrl', 'http://localhost:5174')
      .replace(/\/+$/, '');
  }

  async sendVerificationCode(to: string, code: string, ttlMinutes = 10) {
    const template = verificationCodeEmail(code, ttlMinutes);
    return this.port.send({
      to,
      subject: template.subject,
      html: template.html,
      text: template.text,
    });
  }

  async sendPasswordReset(to: string, token: string, ttlMinutes = 30) {
    const link = `${this.appUrl}/reset-password?token=${encodeURIComponent(token)}`;
    const template = passwordResetEmail(link, ttlMinutes);
    return this.port.send({
      to,
      subject: template.subject,
      html: template.html,
      text: template.text,
    });
  }

  /**
   * 发信失败不应该让主流程崩掉。
   * 注册成功但邮件发失败，用户还能重发；如果因此抛 500，
   * 用户会以为注册失败而反复提交。
   */
  async safeSend(task: () => Promise<unknown>, context: string) {
    try {
      await task();
      return true;
    } catch (error) {
      this.logger.error({
        action: 'EmailSendFailed',
        message: `发送邮件失败: ${context}`,
        data: { error: (error as Error).message },
      });
      return false;
    }
  }

  get sender() {
    return this.from;
  }
}
