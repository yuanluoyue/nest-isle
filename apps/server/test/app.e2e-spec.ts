import { Test, TestingModule } from '@nestjs/testing';
import {
  Body,
  Controller,
  Get,
  INestApplication,
  NotFoundException,
  Post,
  ValidationPipe,
  VersioningType,
} from '@nestjs/common';
import { IsNotEmpty, IsString } from 'class-validator';
import {
  FastifyAdapter,
  NestFastifyApplication,
} from '@nestjs/platform-fastify';
import request from 'supertest';
import { TransformInterceptor } from '../src/common/interceptor/transform.interceptor';
import { LogExceptionFilter } from '../src/core/observability/logger/logger.filter';

class EchoDto {
  @IsString()
  @IsNotEmpty()
  name!: string;
}

@Controller('smoke')
class SmokeController {
  @Get('ok')
  ok() {
    return { alive: true };
  }

  @Post('echo')
  echo(@Body() dto: EchoDto) {
    return dto;
  }

  @Get('missing')
  missing() {
    throw new NotFoundException('资源不存在');
  }
}

/**
 * 启动链路的冒烟测试：不依赖数据库/Redis，只验证 HTTP 层的关键约定
 * （全局前缀、版本号、校验管道、统一响应包装、异常响应格式）。
 */
describe('HTTP smoke (e2e)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      controllers: [SmokeController],
      providers: [
        {
          provide: 'NOOP',
          useValue: {},
        },
      ],
    }).compile();

    app = moduleFixture.createNestApplication<NestFastifyApplication>(
      new FastifyAdapter(),
    );
    app.setGlobalPrefix('api');
    app.enableVersioning({ type: VersioningType.URI, defaultVersion: '1' });
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    app.useGlobalInterceptors(new TransformInterceptor());
    app.useGlobalFilters(
      new LogExceptionFilter({
        child: () => ({ info: jest.fn(), warn: jest.fn(), error: jest.fn() }),
      } as any),
    );
    await app.init();
    await app.getHttpAdapter().getInstance().ready();
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET /api/v1/smoke/ok 返回统一包装结构', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/smoke/ok')
      .expect(200);

    expect(res.body).toMatchObject({
      code: 200,
      message: 'success',
      data: { alive: true },
    });
    expect(typeof res.body.time).toBe('string');
  });

  it('POST 合法请求体时回显字段', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/smoke/echo')
      .send({ name: 'alice' })
      .expect(201);

    expect(res.body.data).toEqual({ name: 'alice' });
  });

  it('多余字段被白名单校验拒绝（400）', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/smoke/echo')
      .send({ name: 'alice', injected: true })
      .expect(400);

    expect(res.body.code).toBe(400);
    expect(res.body.data).toBeNull();
  });

  it('缺少必填字段时返回 400', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/smoke/echo')
      .send({})
      .expect(400);

    expect(res.body.code).toBe(400);
  });

  it('业务异常被统一包装为错误响应', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/smoke/missing')
      .expect(404);

    expect(res.body).toMatchObject({
      code: 404,
      message: '资源不存在',
      data: null,
    });
  });

  it('未注册路由返回 404', async () => {
    await request(app.getHttpServer()).get('/api/v1/not-exists').expect(404);
  });
});
