import { Module } from '@nestjs/common';
import { PlansService } from './plans.service';
import { PlansController } from './plans.controller';
import { PlanAccessService } from './plan-access.service';

@Module({
  providers: [PlansService, PlanAccessService],
  controllers: [PlansController],
  exports: [PlanAccessService],
})
export class PlansModule { }
