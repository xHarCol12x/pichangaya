import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, IsUUID, Max, MaxLength, Min } from 'class-validator';

export class GetClientsQueryDto {
    @IsOptional()
    @IsUUID('4', { message: 'El ID de la sede debe ser un UUID válido.' })
    venueId?: string;

    @IsOptional()
    @IsString({ message: 'El término de búsqueda debe ser una cadena de texto.' })
    @MaxLength(100, { message: 'El término de búsqueda no puede exceder 100 caracteres.' })
    search?: string;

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
}
