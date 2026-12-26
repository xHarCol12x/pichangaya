import 'dotenv/config';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { WorkerModule } from './worker.module';

async function bootstrap() {
  const logger = new Logger('WorkerBootstrap');
  const app = await NestFactory.createApplicationContext(WorkerModule);
  app.enableShutdownHooks();
  logger.log('Background worker started and listening to BullMQ queues.');
}

bootstrap().catch((err) => {
  console.error('Fatal error starting background worker:', err);
  process.exit(1);
});
