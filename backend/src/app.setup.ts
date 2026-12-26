import { ValidationPipe } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import cookieParser from 'cookie-parser';
import type { NextFunction, Request, Response } from 'express';
import { resolveTrustProxyHops } from './common/trust-proxy.util';
import { MetricsService } from './observability/metrics.service';
import { createRequestObserver } from './observability/request-observer.middleware';

/** Everything the HTTP app needs besides its modules, shared with the end-to-end tests. */
export function configureApp(app: NestExpressApplication): void {
  // Enable graceful shutdown hooks so Prisma disconnects cleanly on SIGTERM
  app.enableShutdownHooks();

  // Read the client address past the reverse proxies only, and hide the Express fingerprint
  app.set('trust proxy', resolveTrustProxyHops());
  app.disable('x-powered-by');

  app.use(createRequestObserver(app.get(MetricsService)));

  // Lightweight security response headers
  app.use((_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'no-referrer');
    if (process.env.NODE_ENV === 'production') {
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }
    next();
  });

  // Enable cookie parsing for secure refresh tokens
  app.use(cookieParser());

  // Configure strict global validation
  app.useGlobalPipes(new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
  }));

  // Secure CORS configuration
  const allowedOrigins: string[] = [];
  if (process.env.FRONTEND_URL) {
    allowedOrigins.push(process.env.FRONTEND_URL);
  }
  if (process.env.NODE_ENV !== 'production' && !allowedOrigins.includes('http://localhost:3000')) {
    allowedOrigins.push('http://localhost:3000');
  }
  app.enableCors({
    origin: allowedOrigins.length > 0 ? allowedOrigins : false,
    credentials: true,
  });
}
