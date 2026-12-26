import { Transform } from 'class-transformer';
import {
    ArrayMaxSize,
    IsArray,
    IsBoolean,
    IsInt,
    IsNotEmpty,
    IsNumber,
    IsOptional,
    IsString,
    Matches,
    Max,
    MaxLength,
    Min,
    ValidateIf,
} from 'class-validator';
import { IsFlagMap } from '../../common/is-flag-map.decorator';

const MAX_PRICE = 100_000;
const MAX_UNITS = 100_000;
const CODE_PATTERN = /^[A-Za-z0-9_-]{2,40}$/;
const CODE_MESSAGE = 'El código solo admite letras, números, guiones y guiones bajos (2 a 40).';
const COLOR_PATTERN = /^#[0-9a-fA-F]{3,8}$/;

/** `IsOptional` also lets null through, and these columns do not accept it. */
const IfPresent = () => ValidateIf((_dto, value) => value !== undefined);

class PlanDetailsDto {
    @IsOptional()
    @IsString()
    @MaxLength(500)
    description?: string | null;

    @IfPresent()
    @IsBoolean()
    isActive?: boolean;

    @IfPresent()
    @IsBoolean()
    isPopular?: boolean;

    @IfPresent()
    @IsArray()
    @ArrayMaxSize(30)
    @IsString({ each: true })
    @MaxLength(200, { each: true })
    features?: string[];

    @IfPresent()
    @IsString()
    @MaxLength(40)
    icon?: string;

    @IfPresent()
    @Matches(COLOR_PATTERN)
    accent?: string;

    @IfPresent()
    @Matches(COLOR_PATTERN)
    accentLight?: string;

    @IfPresent()
    @IsFlagMap()
    permissions?: Record<string, boolean | number>;
}

export class CreatePlanDto extends PlanDetailsDto {
    @Transform(({ value }) => (typeof value === 'string' ? value.trim().toUpperCase() : value))
    @Matches(CODE_PATTERN, { message: CODE_MESSAGE })
    code: string;

    @IsString()
    @IsNotEmpty()
    @MaxLength(100)
    name: string;

    @IsNumber({ maxDecimalPlaces: 2 })
    @Min(0)
    @Max(MAX_PRICE)
    priceMensual: number;

    @IsNumber({ maxDecimalPlaces: 2 })
    @Min(0)
    @Max(MAX_PRICE)
    priceAnual: number;

    @IsInt()
    @Min(0)
    @Max(MAX_UNITS)
    limitVenues: number;

    @IsInt()
    @Min(0)
    @Max(MAX_UNITS)
    limitFields: number;
}

export class UpdatePlanDto extends PlanDetailsDto {
    @IfPresent()
    @Matches(CODE_PATTERN, { message: CODE_MESSAGE })
    code?: string;

    @IfPresent()
    @IsString()
    @IsNotEmpty()
    @MaxLength(100)
    name?: string;

    @IfPresent()
    @IsNumber({ maxDecimalPlaces: 2 })
    @Min(0)
    @Max(MAX_PRICE)
    priceMensual?: number;

    @IfPresent()
    @IsNumber({ maxDecimalPlaces: 2 })
    @Min(0)
    @Max(MAX_PRICE)
    priceAnual?: number;

    @IfPresent()
    @IsInt()
    @Min(0)
    @Max(MAX_UNITS)
    limitVenues?: number;

    @IfPresent()
    @IsInt()
    @Min(0)
    @Max(MAX_UNITS)
    limitFields?: number;
}
