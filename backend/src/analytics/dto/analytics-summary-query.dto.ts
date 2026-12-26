import { Type } from 'class-transformer';
import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';

export class AnalyticsSummaryQueryDto {
    @IsOptional()
    @Type(() => Number)
    @IsIn([7, 30])
    days: number = 30;

    @IsOptional()
    @IsString()
    @MaxLength(64)
    venueId?: string;
}
