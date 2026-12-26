import {
    IsBoolean,
    IsDateString,
    IsEmail,
    IsInt,
    IsNotEmpty,
    IsOptional,
    IsString,
    Max,
    MaxLength,
    Min,
    MinLength,
    ValidateIf,
} from 'class-validator';
import { IsFlagMap } from '../../common/is-flag-map.decorator';

const IfPresent = () => ValidateIf((_dto, value) => value !== undefined);

export class UpdateTenantSubscriptionDto {
    @IfPresent()
    @IsString()
    @IsNotEmpty()
    @MaxLength(40)
    plan?: string;

    @IfPresent()
    @IsBoolean()
    isActive?: boolean;

    /** Null means the subscription never ends. */
    @IsOptional()
    @IsDateString({}, { message: 'La fecha de vencimiento no es válida.' })
    subscriptionEndsAt?: string | null;

    @IfPresent()
    @IsInt({ message: 'Los días extra deben ser un número entero.' })
    @Min(1)
    @Max(3650, { message: 'No se pueden agregar más de 3650 días.' })
    extendDays?: number;

    @IfPresent()
    @IsFlagMap()
    featureOverrides?: Record<string, boolean | number>;
}

export class CreateTenantDto {
    @IsString()
    @IsNotEmpty({ message: 'El nombre es obligatorio.' })
    @MaxLength(100)
    name: string;

    @IsEmail({}, { message: 'El correo electrónico proporcionado no es válido.' })
    @MaxLength(200)
    email: string;

    @IsString()
    @MinLength(8, { message: 'La contraseña debe tener al menos 8 caracteres.' })
    @MaxLength(72, { message: 'La contraseña no puede tener más de 72 caracteres.' })
    passwordStr: string;

    @IsString()
    @IsNotEmpty()
    @MaxLength(40)
    plan: string;

    @IsOptional()
    @IsDateString({}, { message: 'La fecha de vencimiento no es válida.' })
    subscriptionEndsAt?: string | null;
}
