import 'dotenv/config';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { ValidationPipe } from '@nestjs/common';
import cookieParser from 'cookie-parser';
import { resolveTrustProxyHops } from './common/trust-proxy.util';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  // Enable graceful shutdown hooks so Prisma disconnects cleanly on SIGTERM
  app.enableShutdownHooks();

  // Read the client address past the reverse proxies only, and hide the Express fingerprint
  const httpInstance = app.getHttpAdapter().getInstance();
  httpInstance.set('trust proxy', resolveTrustProxyHops());
  httpInstance.disable('x-powered-by');

  // Lightweight security response headers
  app.use((_req: any, res: any, next: () => void) => {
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

  // Explicitly parse port as integer and use 0.0.0.0 for public access
  const port = parseInt(process.env.PORT || '3001', 10);
  await app.listen(port, '0.0.0.0');

  const url = await app.getUrl();
  // Using console.log to be super clear in Railway logs
  console.log(`[STABILITY-LOG] Server is up on: ${url}`);
  console.log(`[STABILITY-LOG] Binding to host: 0.0.0.0, port: ${port}`);
}
bootstrap();
