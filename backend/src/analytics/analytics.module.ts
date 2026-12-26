import { Module } from '@nestjs/common';
import { AnalyticsService } from './analytics.service';
import { AnalyticsController } from './analytics.controller';
import { HttpModule } from '@nestjs/axios';
import { PlansModule } from '../plans/plans.module';

@Module({
    imports: [HttpModule, PlansModule],
    controllers: [AnalyticsController],
    providers: [AnalyticsService],
})
export class AnalyticsModule { }
