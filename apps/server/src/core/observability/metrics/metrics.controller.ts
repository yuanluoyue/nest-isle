import { Controller, Get, Inject, Res } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { METRICS_PORT, type MetricsPort } from '../ports/metrics.port';
import { Public } from '../../auth/public.decorator';

interface FastifyReplyLike {
  code(status: number): FastifyReplyLike;
  header(name: string, value: string): FastifyReplyLike;
  send(body: string): void;
}

@ApiTags('Metrics')
@Controller('metrics')
@Public()
export class MetricsController {
  constructor(@Inject(METRICS_PORT) private readonly metrics: MetricsPort) {}

  @Get()
  @ApiOperation({ summary: '获取 Prometheus 指标' })
  async getMetrics(@Res() res: FastifyReplyLike) {
    if (!this.metrics.enabled) {
      res.code(404).send('Metrics disabled');
      return;
    }
    const body = await this.metrics.render();
    res.header('Content-Type', this.metrics.contentType()).send(body);
  }
}
