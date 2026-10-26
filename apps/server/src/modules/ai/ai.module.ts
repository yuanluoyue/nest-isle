import { Module } from '@nestjs/common';
import { ProviderModule } from './provider/provider.module';
import { ModelModule } from './model/model.module';
import { PromptModule } from './prompt/prompt.module';
import { LogModule } from './log/log.module';
import { PlaygroundModule } from './playground/playground.module';
import { AiService } from './ai.service';
import { DatabaseModule } from '../../database/database.module';
import { BillingModule } from '../billing/billing.module';

@Module({
  imports: [
    DatabaseModule,
    ProviderModule,
    ModelModule,
    PromptModule,
    LogModule,
    PlaygroundModule,
    // 调模型要扣额度，所以 AI 依赖计费；反过来计费不依赖 AI，没有循环
    BillingModule,
  ],
  providers: [AiService],
  exports: [AiService],
})
export class AiModule {}
