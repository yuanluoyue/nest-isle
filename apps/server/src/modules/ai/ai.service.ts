import { Injectable, NotFoundException } from '@nestjs/common';
import type { ChatCompletionMessageParam } from 'openai/resources/chat/completions';
import { and, eq } from 'drizzle-orm';
import { sysAiModel, sysAiLog } from '../../database/schema';
import { DatabaseService } from '../../database/database.service';
import { ProviderService } from './provider/provider.service';
import { ModelService } from './model/model.service';
import { LogService } from './log/log.service';
import { createAiClient } from './utils/create-ai-client';
import { LoggerService } from '../../core/observability/logger/logger.service';
import { CreditService } from '../billing/credit/credit.service';
import { creditsForTokens } from '../../config/app.constants';

@Injectable()
export class AiService {
  private readonly logger: LoggerService;

  constructor(
    private databaseService: DatabaseService,
    private providerService: ProviderService,
    private modelService: ModelService,
    private logService: LogService,
    private creditService: CreditService,
    loggerService: LoggerService,
  ) {
    this.logger = loggerService.child('AI');
  }

  private get db() {
    return this.databaseService.db;
  }

  /**
   * 解析要用的模型，优先级：显式 modelId > 名字 > 默认模型。
   *
   * 调用方不该硬编码模型名（之前表单生成写死了 `deepseek-chat`，
   * 没配 DeepSeek 的环境直接 404）。找不到任何可用模型时给一条能照做的报错。
   */
  async resolveModel(modelIdOrName?: string) {
    if (modelIdOrName) {
      const byId = await this.db.query.sysAiModel.findFirst({
        where: eq(sysAiModel.id, modelIdOrName),
      });
      if (byId) return byId;

      const byName = await this.db.query.sysAiModel.findFirst({
        where: eq(sysAiModel.name, modelIdOrName),
      });
      if (byName) return byName;

      throw new NotFoundException(`模型 ${modelIdOrName} 不存在`);
    }

    const defaultModel = await this.db.query.sysAiModel.findFirst({
      where: and(eq(sysAiModel.isDefault, 1), eq(sysAiModel.enabled, 0)),
    });
    if (defaultModel) return defaultModel;

    // 没有标记默认时退一步用第一个启用的 chat 模型，比直接报错好用
    const fallback = await this.db.query.sysAiModel.findFirst({
      where: and(eq(sysAiModel.enabled, 0), eq(sysAiModel.modelType, 'chat')),
    });
    if (fallback) return fallback;

    throw new NotFoundException(
      '没有可用的 AI 模型，请先在「AI 能力 - Model 管理」里启用一个模型',
    );
  }

  async chat(
    modelName: string,
    messages: ChatCompletionMessageParam[],
    userId: string,
  ) {
    const model = await this.resolveModel(modelName);

    const provider = await this.providerService.findOne(model.providerId);

    const client = createAiClient(provider);

    const startTime = Date.now();
    let error: string | null = null;
    let promptTokens = 0;
    let completionTokens = 0;
    let totalTokens = 0;

    this.logger.info({
      action: 'CompletionStart',
      message: 'AI completion start',
      data: { model: model.name, provider: provider.name },
    });

    try {
      const completion = await client.chat.completions.create({
        model: model.name,
        messages,
        stream: false,
      });

      const duration = Date.now() - startTime;

      promptTokens = completion.usage?.prompt_tokens ?? 0;
      completionTokens = completion.usage?.completion_tokens ?? 0;
      totalTokens = completion.usage?.total_tokens ?? 0;

      this.logger.info({
        action: 'CompletionEnd',
        message: 'AI completion end',
        data: { model: model.name, duration, totalTokens },
      });

      // Record log
      const [log] = await this.db
        .insert(sysAiLog)
        .values({
          providerId: provider.id,
          modelId: model.id,
          userId: userId || null,
          promptTokens,
          completionTokens,
          totalTokens,
          duration,
          status: 0,
        })
        .returning({ id: sysAiLog.id });

      // 扣额度。这里以前漏了：只有 Playground 扣、表单 AI 生成白嫖。
      // 扣费失败不影响已经拿到的结果，只记告警——钱的事可以事后补，
      // 把用户已经付费买到的回答丢掉才是真事故。
      if (userId) {
        await this.creditService
          .deduct(userId, creditsForTokens(totalTokens), {
            type: 'consume',
            refType: 'ai_call',
            refId: log?.id,
            idempotencyKey: log?.id ? `ai:${log.id}` : undefined,
            remark: `${model.name} 消耗 ${totalTokens} tokens`,
          })
          .catch((err: Error) => {
            this.logger.warn({
              action: 'CreditDeductSkipped',
              message: '额度扣减未成功',
              data: { userId, totalTokens, error: err.message },
            });
          });
      }

      return completion.choices?.[0]?.message?.content || '';
    } catch (err) {
      error = (err as Error).message;
      const duration = Date.now() - startTime;

      this.logger.error({
        action: 'CompletionFailed',
        message: 'AI completion failed',
        data: { model: model.name, error: (err as Error).message },
      });

      // Record error log
      try {
        await this.db.insert(sysAiLog).values({
          providerId: provider.id,
          modelId: model.id,
          userId,
          promptTokens: 0,
          completionTokens: 0,
          totalTokens: 0,
          duration,
          status: 1,
          error,
        });
      } catch (logErr) {
        this.logger.error({
          action: 'LogWriteFailed',
          message: 'Failed to write AI error log',
          data: { error: (logErr as Error).message },
        });
      }

      throw err;
    }
  }
}
