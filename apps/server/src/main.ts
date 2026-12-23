/** ⚠️ 必须第一行：OTel 要早于任何 http/驱动模块加载，详见 instrumentation.ts */
import './instrumentation';

import { NestFactory, Reflector } from '@nestjs/core';
import { ValidationPipe, VersioningType } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import { WinstonModule } from 'nest-winston';
import {
  FastifyAdapter,
  type NestFastifyApplication,
} from '@nestjs/platform-fastify';
import { IoAdapter } from '@nestjs/platform-socket.io';
import fastifyMultipart from '@fastify/multipart';
import fastifyCompress from '@fastify/compress';
import helmet from '@fastify/helmet';
import { AppModule } from './app.module';
import { TransformInterceptor } from './common/interceptor/transform.interceptor';
import { OperateLogInterceptor } from './common/interceptor/operate-log.interceptor';
import { DatabaseService } from './database/database.service';
import { bootstrapDatabase } from './database/bootstrap';
import { createWinstonConfig } from './core/observability/logger/transport';
import { LoggerService } from './core/observability/logger/logger.service';
import { LogExceptionFilter } from './core/observability/logger/logger.filter';
import { HttpInstrumentationInterceptor } from './core/observability/http-instrumentation.interceptor';
import { APP_TITLE } from './config/app.constants';

async function bootstrap() {
  const startedAt = Date.now();

  // ① 先把库准备好（RUN_MIGRATIONS / RUN_SEED 控制），否则应用会带着空库启动
  try {
    await bootstrapDatabase((message) => console.log(`[bootstrap] ${message}`));
  } catch (error) {
    console.error('[bootstrap] database bootstrap failed:', error);
    process.exit(1);
  }

  // ② 再起应用
  const app = await NestFactory.create<NestFastifyApplication>(
    AppModule,
    new FastifyAdapter({ trustProxy: true }),
    { logger: WinstonModule.createLogger(createWinstonConfig()) },
  );

  const config = app.get(ConfigService);
  const isProduction = config.get<string>('env') === 'production';

  // 安全响应头。CSP 关掉：Swagger UI 与表单设计器都依赖内联脚本
  await app.register(helmet, { contentSecurityPolicy: false });

  await app.register(fastifyMultipart, {
    limits: { fileSize: 10 * 1024 * 1024 },
  });

  // 响应压缩。列表接口的 JSON 动辄几百 KB，gzip 后通常能省 70% 以上。
  // threshold 1KB：小响应压了反而更大；SSE（AI 流式输出）由插件自动跳过，
  // 压缩需要缓冲整个 body，会直接破坏流式语义。
  await app.register(fastifyCompress, {
    global: true,
    threshold: 1024,
  });

  app.enableCors({
    origin: config.get<string[]>('corsOrigins') ?? [],
    credentials: true,
  });
  app.useWebSocketAdapter(new IoAdapter(app));
  app.setGlobalPrefix('api');
  app.enableVersioning({ type: VersioningType.URI, defaultVersion: '1' });
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  const loggerService = app.get(LoggerService);
  const logger = loggerService.child('Lifecycle');
  const instrumentation = app.get(HttpInstrumentationInterceptor);

  // 顺序：仪表（计时起点）→ 响应包装 → 操作日志
  app.useGlobalInterceptors(
    instrumentation,
    new TransformInterceptor(),
    new OperateLogInterceptor(
      app.get(Reflector),
      app.get(DatabaseService),
      loggerService,
    ),
  );
  app.useGlobalFilters(new LogExceptionFilter(loggerService));

  const appTitle = config.get<string>('appTitle') ?? APP_TITLE;
  if (!isProduction || process.env.SWAGGER_ENABLED === 'true') {
    const documentConfig = new DocumentBuilder()
      .setTitle(`${appTitle} API`)
      .setDescription('通用后台 + SaaS 底座 API')
      .setVersion('1.0')
      .addBearerAuth()
      .build();
    SwaggerModule.setup(
      'api-docs',
      app,
      SwaggerModule.createDocument(app, documentConfig),
    );
  }

  app.enableShutdownHooks();

  const port = config.get<number>('port', 3000);
  await app.listen(port, '0.0.0.0');

  logger.info({
    action: 'Started',
    message: `Application started on http://localhost:${port}/api`,
    data: {
      env: config.get<string>('env'),
      observability: config.get<string>('observability.mode'),
      startupMs: Date.now() - startedAt,
    },
  });
}

void bootstrap();
