import { Global, Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { PAYMENT_PROVIDER, type PaymentProvider } from './payment.port';
import { MockPaymentProvider } from './providers/mock-payment.provider';

@Global()
@Module({
  imports: [ConfigModule],
  providers: [
    {
      provide: PAYMENT_PROVIDER,
      inject: [ConfigService],
      useFactory: (configService: ConfigService): PaymentProvider => {
        const name = configService.get<string>('payment.provider', 'mock');

        if (name === 'mock') {
          return new MockPaymentProvider(
            configService.get<string>(
              'payment.mockSecret',
              'mock-pay-secret-change-me',
            ),
          );
        }

        throw new Error(
          `不支持的 PAYMENT_PROVIDER: ${name}（当前仅实现 mock，接 Stripe/微信支付时新增 provider 即可）`,
        );
      },
    },
  ],
  exports: [PAYMENT_PROVIDER],
})
export class PaymentModule {}
