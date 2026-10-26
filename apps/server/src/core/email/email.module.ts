import { Global, Logger, Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { EMAIL_PORT, type EmailPort } from './email.port';
import { ConsoleEmailProvider } from './providers/console-email.provider';
import { EmailService } from './email.service';

@Global()
@Module({
  imports: [ConfigModule],
  providers: [
    ConsoleEmailProvider,
    {
      provide: EMAIL_PORT,
      inject: [ConfigService, ConsoleEmailProvider],
      useFactory: (
        configService: ConfigService,
        consoleProvider: ConsoleEmailProvider,
      ): EmailPort => {
        const provider = configService.get<string>('email.provider', 'console');
        const isProduction = configService.get<string>('env') === 'production';

        if (provider === 'console') {
          if (isProduction) {
            // 生产用控制台通道意味着「用户永远收不到验证码」，
            // 但不应阻止启动——否则第一次部署会直接起不来。
            new Logger('Email').warn(
              'EMAIL_PROVIDER=console：邮件只写日志不会真正发出，生产环境请配置真实通道',
            );
          }
          return consoleProvider;
        }

        throw new Error(
          `不支持的 EMAIL_PROVIDER: ${provider}（当前仅实现 console，接入 SMTP/Resend 时新增 provider 即可）`,
        );
      },
    },
    EmailService,
  ],
  exports: [EMAIL_PORT, EmailService],
})
export class EmailModule {}
