import { Module } from '@nestjs/common';
import { UsersService } from './users.service';
import { UsersController } from './users.controller';
import { TenantsAdminService } from './tenants-admin.service';
import { PlansModule } from '../plans/plans.module';

@Module({
    imports: [PlansModule],
    controllers: [UsersController],
    providers: [UsersService, TenantsAdminService],
    exports: [UsersService],
})
export class UsersModule { }
