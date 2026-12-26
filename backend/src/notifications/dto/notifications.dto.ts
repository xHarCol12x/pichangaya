import { Type } from 'class-transformer';
import {
    IsDefined,
    IsNotEmpty,
    IsObject,
    IsOptional,
    IsString,
    IsUrl,
    IsUUID,
    Matches,
    MaxLength,
    ValidateNested,
} from 'class-validator';

export class InjectNotificationDto {
    @IsUUID()
    userId: string;

    @IsString()
    @IsNotEmpty()
    @MaxLength(200)
    title: string;

    @IsString()
    @IsNotEmpty()
    @MaxLength(1000)
    content: string;

    @IsOptional()
    @IsString()
    @Matches(/^(\/(?![/\\])|https:\/\/)[^\s\r\n]*$/, {
        message: 'url must start with "/" or "https://" and contain no whitespace',
    })
    @MaxLength(500)
    url?: string;
}

export class PushSubscriptionKeysDto {
    @IsString()
    @IsNotEmpty()
    p256dh: string;

    @IsString()
    @IsNotEmpty()
    auth: string;
}

export class PushSubscribeDto {
    @IsUrl({ protocols: ['https'], require_protocol: true })
    @IsNotEmpty()
    endpoint: string;

    @IsDefined()
    @IsObject()
    @ValidateNested()
    @Type(() => PushSubscriptionKeysDto)
    keys: PushSubscriptionKeysDto;
}

export class PushUnsubscribeDto {
    @IsString()
    @IsNotEmpty()
    endpoint: string;
}
