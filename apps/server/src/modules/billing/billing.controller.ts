import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { AuthenticatedRequest } from '../../types/auth-request';
import { BillingService } from './billing.service';
import { CreditService } from './credit/credit.service';
import { CreateOrderDto } from './order/dto/create-order.dto';
import { JwtAuthGuard } from '../../core/auth/jwt-auth.guard';
import { CurrentUser } from '../../core/auth/current-user.decorator';
import { Public } from '../../core/auth/public.decorator';

@ApiTags('订阅与额度')
@Controller('billing')
export class BillingController {
  constructor(
    private readonly billingService: BillingService,
    private readonly creditService: CreditService,
  ) {}

  @Get('plans')
  @Public()
  @ApiOperation({ summary: '套餐列表（公开，定价页用它）' })
  listPlans() {
    return this.billingService.listPlans();
  }

  @Post('orders')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOperation({ summary: '创建订单并获取支付地址' })
  createOrder(
    @CurrentUser() user: { id: string },
    @Body() dto: CreateOrderDto,
  ) {
    return this.billingService.createOrder(user.id, dto);
  }

  /**
   * 支付回调。不加登录守卫（通道服务器不会带 JWT），
   * 安全性由 provider 内部的验签保证。
   */
  @Post('webhook/:provider')
  @Public()
  @Throttle({ default: { limit: 300, ttl: 60_000 } })
  @ApiOperation({ summary: '支付通道回调' })
  webhook(
    @Param('provider') provider: string,
    @Req() req: AuthenticatedRequest,
    @Body() body: unknown,
  ) {
    return this.billingService.handleWebhook(provider, req.headers ?? {}, body);
  }

  @Get('subscription')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: '我的订阅与当前额度' })
  mySubscription(@CurrentUser() user: { id: string }) {
    return this.billingService.mySubscription(user.id);
  }

  @Get('orders')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: '我的订单（最近 20 条）' })
  myOrders(@CurrentUser() user: { id: string }) {
    return this.billingService.myOrders(user.id);
  }

  @Get('credits')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: '我的额度余额' })
  async credits(@CurrentUser() user: { id: string }) {
    return { balance: await this.creditService.balance(user.id) };
  }

  @Get('credits/transactions')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: '我的额度流水' })
  transactions(
    @CurrentUser() user: { id: string },
    @Query('page') page = 1,
    @Query('pageSize') pageSize = 20,
  ) {
    return this.creditService.transactions(
      user.id,
      Number(page) || 1,
      Math.min(Number(pageSize) || 20, 100),
    );
  }

  @Get('affiliate')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: '我的推广码与佣金概览' })
  myAffiliate(@CurrentUser() user: { id: string }) {
    return this.billingService.myAffiliate(user.id);
  }

  @Post('dev/pay/:orderNo')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @ApiOperation({
    summary: '模拟支付成功（仅非生产 + mock 通道，生产环境返回 404）',
  })
  mockPay(
    @CurrentUser() user: { id: string },
    @Param('orderNo') orderNo: string,
  ) {
    return this.billingService.mockPay(user.id, orderNo);
  }
}
