import { Injectable, NotFoundException } from '@nestjs/common';
import type { ChatCompletionMessageParam } from 'openai/resources/chat/completions';
import { sysAiLog } from '../../../database/schema';
import { DatabaseService } from '../../../database/database.service';
import { ProviderService } from '../provider/provider.service';
import { ModelService } from '../model/model.service';
import { createAiClient } from '../utils/create-ai-client';
import { LoggerService } from '../../../core/observability/logger/logger.service';
import { CreditService } from '../../billing/credit/credit.service';
import { creditsForTokens } from '../../../config/app.constants';

@Injectable()
export class PlaygroundService {
  private readonly logger: LoggerService;

  constructor(
    private databaseService: DatabaseService,
    private providerService: ProviderService,
    private modelService: ModelService,
    private creditService: CreditService,
    loggerService: LoggerService,
  ) {
    this.logger = loggerService.child('AI');
  }

  private get db() {
    return this.databaseService.db;
  }

  async chatStream(
    modelId: string,
    messages: ChatCompletionMessageParam[],
    userId: string,
  ) {
    const model = await this.modelService.findOne(modelId);
    if (!model) {
      throw new NotFoundException('模型不存在');
    }

    const provider = await this.providerService.findOne(model.providerId);
    if (!provider) {
      throw new NotFoundException('Provider 不存在');
    }

    const client = createAiClient(provider);

    const startTime = Date.now();

    this.logger.info({
      action: 'StreamStart',
      message: 'AI stream start',
      data: { model: model.name },
    });

    const stream = await client.chat.completions.create({
      model: model.name,
      messages,
      stream: true,
    });

    let promptTokens = 0;
    let completionTokens = 0;
    let totalTokens = 0;
    let fullContent = '';

    const db = this.db;
    const logger = this.logger;
    const creditService = this.creditService;

    // Wrap the stream to capture tokens and log after completion
    const wrappedStream = async function* () {
      try {
        for await (const chunk of stream) {
          const content = chunk.choices?.[0]?.delta?.content || '';
          if (content) {
            fullContent += content;
          }

          // Capture usage from the final chunk if available
          if (chunk.usage) {
            promptTokens = chunk.usage.prompt_tokens ?? 0;
            completionTokens = chunk.usage.completion_tokens ?? 0;
            totalTokens = chunk.usage.total_tokens ?? 0;
          }

          yield chunk;
        }
      } finally {
        const duration = Date.now() - startTime;

        logger.info({
          action: 'StreamEnd',
          message: 'AI stream end',
          data: { model: model.name, duration, totalTokens },
        });

        // If no usage info from stream, estimate tokens
        if (totalTokens === 0) {
          promptTokens = Math.ceil(
            messages.reduce(
              (acc, m) =>
                acc + (typeof m.content === 'string' ? m.content.length : 0),
              0,
            ) / 4,
          );
          completionTokens = Math.ceil(fullContent.length / 4);
          totalTokens = promptTokens + completionTokens;
        }

        try {
          const [log] = await db
            .insert(sysAiLog)
            .values({
              providerId: provider.id,
              modelId: model.id,
              userId,
              promptTokens,
              completionTokens,
              totalTokens,
              duration,
              status: 0,
            })
            .returning({ id: sysAiLog.id });

          // 按 token 扣额度。余额不足或未开通额度只记警告，不打断已经吐给用户的流，
          // 否则用户会看到「回答到一半突然报错」。
          const cost = creditsForTokens(totalTokens);
          await creditService
            .deduct(userId, cost, {
              type: 'consume',
              refType: 'ai_call',
              refId: log?.id,
              idempotencyKey: log?.id ? `ai:${log.id}` : undefined,
              remark: `${model.name} 消耗 ${totalTokens} tokens`,
            })
            .catch((error: Error) => {
              logger.warn({
                action: 'CreditDeductSkipped',
                message: '额度扣减未成功',
                data: { userId, totalTokens, error: error.message },
              });
            });
        } catch (error) {
          logger.error({
            action: 'LogWriteFailed',
            message: 'Failed to write AI log',
            data: { error: (error as Error).message },
          });
        }
      }
    };

    return wrappedStream();
  }
}
