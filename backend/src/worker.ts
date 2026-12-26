import 'dotenv/config';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppLogger } from './observability/app-logger';
import { HealthService } from './observability/health.service';
import { MetricsService } from './observability/metrics.service';
import { createWorkerProbeServer } from './observability/worker-probe.server';
import { WorkerModule } from './worker.module';

async function bootstrap() {
  const app = await NestFactory.createApplicationContext(WorkerModule, {
    logger: new AppLogger(),
  });
  app.enableShutdownHooks();
  const logger = new Logger('WorkerBootstrap');

  const probePort = parseInt(process.env.WORKER_HEALTH_PORT || '', 10);
  if (probePort) {
    createWorkerProbeServer(app.get(HealthService), app.get(MetricsService)).listen(probePort, '0.0.0.0');
    logger.log(`Health and metrics on port ${probePort}`);
  }
  logger.log('Background worker started and listening to BullMQ queues.');
}

bootstrap().catch((err) => {
  console.error('Fatal error starting background worker:', err);
  process.exit(1);
});
