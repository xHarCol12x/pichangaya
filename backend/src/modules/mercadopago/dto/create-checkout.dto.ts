import { IsIn, IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class CreateCheckoutDto {
    @IsString()
    @IsNotEmpty()
    planCode: string;

    @IsOptional()
    @IsIn(['mensual', 'anual'])
    interval?: 'mensual' | 'anual';
}
