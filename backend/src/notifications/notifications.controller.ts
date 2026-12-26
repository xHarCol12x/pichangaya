import {
    Body,
    Controller,
    Delete,
    Headers,
    Post,
    Req,
    UnauthorizedException,
    UseGuards,
    Sse,
    MessageEvent,
} from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import { NotificationsService } from './notifications.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { safeCompareTokens } from '../auth/token-compare.util';
import {
    InjectNotificationDto,
    PushSubscribeDto,
    PushUnsubscribeDto,
} from './dto/notifications.dto';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Observable, fromEvent, interval, map, merge, takeUntil, timer } from 'rxjs';

/** The browser reconnects by itself, and that checks the session again: a closed one stops receiving. */
const MAX_STREAM_MS = 5 * 60 * 1000;

@Controller('notifications')
export class NotificationsController {
    constructor(
        private notificationsService: NotificationsService,
        private eventEmitter: EventEmitter2,
    ) { }

    /** Register a browser push subscription */
    @Post('subscribe')
    @UseGuards(JwtAuthGuard)
    subscribe(
        @Req() req: any,
        @Body() body: PushSubscribeDto,
    ) {
        return this.notificationsService.subscribe(req.user.userId, body);
    }

    /** Remove a push subscription (user opt-out) */
    @Delete('subscribe')
    @UseGuards(JwtAuthGuard)
    unsubscribe(@Req() req: any, @Body() body: PushUnsubscribeDto) {
        return this.notificationsService.unsubscribe(req.user.userId, body.endpoint);
    }

    /** Return the VAPID public key so the browser can subscribe */
    @Post('vapid-public-key')
    @UseGuards(JwtAuthGuard)
    getVapidKey() {
        return { publicKey: process.env.VAPID_PUBLIC_KEY };
    }

    /** Establish an SSE Connection for real-time notifications without polling */
    @Sse('stream')
    @UseGuards(JwtAuthGuard)
    stream(@Req() req: any): Observable<MessageEvent> {
        const notifications$ = fromEvent(
            this.eventEmitter,
            `notification.${req.user.userId}`,
        ).pipe(map((data) => ({ data } as MessageEvent)));

        const heartbeat$ = interval(25000).pipe(
            map(() => ({ type: 'heartbeat', data: { ts: Date.now() } } as MessageEvent)),
        );

        return merge(notifications$, heartbeat$).pipe(takeUntil(timer(MAX_STREAM_MS)));
    }

    /** Webhook for n8n to inject a notification to a specific user */
    @SkipThrottle()
    @Post('inject')
    injectWebhook(
        @Headers('x-internal-token') token: string,
        @Body() body: InjectNotificationDto,
    ) {
        if (!safeCompareTokens(token, process.env.INTERNAL_API_TOKEN)) {
            throw new UnauthorizedException('Invalid internal token');
        }

        return this.notificationsService.injectNotification(body);
    }
}
