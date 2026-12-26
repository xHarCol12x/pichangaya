import { Type } from 'class-transformer';
import { IsDateString, IsIn, IsInt, IsOptional, IsUUID, Max, Min } from 'class-validator';

export class GetBookingsQueryDto {
    @IsOptional()
    @IsUUID('4', { message: 'El ID de la sede debe ser un UUID válido.' })
    venueId?: string;

    @IsOptional()
    @IsUUID('4', { message: 'El ID de la cancha debe ser un UUID válido.' })
    fieldId?: string;

    @IsOptional()
    @IsDateString({}, { message: 'La fecha inicial debe ser una fecha ISO válida.' })
    from?: string;

    @IsOptional()
    @IsDateString({}, { message: 'La fecha final debe ser una fecha ISO válida.' })
    to?: string;

    @IsOptional()
    @IsIn(['PENDING', 'CONFIRMED', 'CANCELLED'], { message: 'Estado de reserva inválido.' })
    status?: string;

    @IsOptional()
    @Type(() => Number)
    @IsInt({ message: 'La página debe ser un número entero.' })
    @Min(1, { message: 'La página mínima es 1.' })
    page?: number;

    @IsOptional()
    @Type(() => Number)
    @IsInt({ message: 'El límite debe ser un número entero.' })
    @Min(1, { message: 'El límite mínimo es 1.' })
    @Max(200, { message: 'El límite máximo es 200.' })
    limit?: number;

    @IsOptional()
    @IsIn(['asc', 'desc'], { message: 'El orden debe ser asc o desc.' })
    sortOrder?: 'asc' | 'desc';
}
