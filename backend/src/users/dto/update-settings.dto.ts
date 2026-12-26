import { IsBoolean, IsIn, IsObject, IsOptional, IsString, MaxLength } from 'class-validator';

export class UpdateSettingsDto {
    @IsOptional()
    @IsString()
    @MaxLength(100)
    name?: string;

    @IsOptional()
    @IsIn(['light', 'dark', 'system'])
    themePreference?: string;

    @IsOptional()
    @IsBoolean()
    emailNotifications?: boolean;

    @IsOptional()
    @IsObject()
    dashboardLayouts?: Record<string, any>;

    @IsOptional()
    @IsString()
    @MaxLength(20)
    dashboardVersion?: string;
}
