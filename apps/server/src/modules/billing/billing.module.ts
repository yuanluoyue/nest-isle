import { Module } from '@nestjs/common';
import { DatabaseModule } from '../../database/database.module';
import { BillingService } from './billing.service';
import { BillingController } from './billing.controller';
import { CreditService } from './credit/credit.service';
import { AffiliateService } from './affiliate/affiliate.service';
import { PlanService } from './plan/plan.service';
import { PlanController } from './plan/plan.controller';

/**
 * 订阅、额度、分销放同一个模块：它们共享同一笔「钱」的账，
 * 拆开会让支付成功后的权益发放跨模块绕一圈，反而更难追踪。
 */
@Module({
  imports: [DatabaseModule],
  controllers: [BillingController, PlanController],
  providers: [BillingService, CreditService, AffiliateService, PlanService],
  exports: [BillingService, CreditService, AffiliateService, PlanService],
})
export class BillingModule {}
