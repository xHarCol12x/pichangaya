import { IsDateString, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';

export class CreateAiBookingDto {
    /** Optional: the field already belongs to one venue. */
    @IsOptional()
    @IsString()
    venueId?: string;

    @IsString()
    @IsNotEmpty()
    fieldId: string;

    @IsString()
    @IsNotEmpty()
    @MaxLength(100)
    clientName: string;

    @IsString()
    @IsNotEmpty()
    @MaxLength(30)
    clientPhone: string;

    @IsDateString()
    @IsNotEmpty()
    startTime: string;

    @IsDateString()
    @IsNotEmpty()
    endTime: string;
}
