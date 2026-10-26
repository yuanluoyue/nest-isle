import { Injectable, Logger } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { EmailMessage, EmailPort, EmailSendResult } from '../email.port';

/**
 * 开发态邮件通道：不真的发信，把内容打到日志。
 *
 * 这样做的价值不是「省事」，而是让「注册 → 收验证码 → 验证」这条链路
 * 在没有邮件服务商时也能完整跑通、写进集成测试。
 * 生产环境如果误配成 console，启动时会打警告（见 email.module.ts）。
 */
@Injectable()
export class ConsoleEmailProvider implements EmailPort {
  private readonly logger = new Logger('Email');

  async send(message: EmailMessage): Promise<EmailSendResult> {
    const id = randomUUID();

    this.logger.log(
      [
        '',
        '┌──────────────── EMAIL (console provider) ────────────────',
        `│ id      : ${id}`,
        `│ to      : ${message.to}`,
        `│ subject : ${message.subject}`,
        '├──────────────────────────────────────────────────────────',
        message.text ?? message.html.replace(/<[^>]+>/g, ' ').trim(),
        '└──────────────────────────────────────────────────────────',
      ].join('\n'),
    );

    return { id, provider: 'console' };
  }
}
