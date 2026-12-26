import { Test } from '@nestjs/testing';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { AppModule } from './../src/app.module';
import { configureApp } from './../src/app.setup';

// Needs a migrated Postgres and a Redis: see .github/workflows/ci.yml
describe('API (e2e)', () => {
  let app: NestExpressApplication;
  const server = () => app.getHttpServer();

  beforeAll(async () => {
    process.env.METRICS_TOKEN = 'e2e-metrics-token';
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication<NestExpressApplication>();
    configureApp(app);
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('is ready with its database and Redis', async () => {
    const res = await request(server()).get('/health/ready').expect(200);
    expect(res.body).toEqual({ status: 'ok', database: true, redis: true });
    expect(res.headers['x-request-id']).toBeDefined();
  });

  it('registers, reads the profile and closes the session', async () => {
    const agent = request.agent(server());
    const email = `e2e-${Date.now()}@example.com`;
    await agent.post('/auth/register').send({ email, password: 'secret1' }).expect(201);
    await agent.get('/auth/profile').expect(200);
    await agent.get('/bookings').expect(200);
    await agent.post('/auth/logout').expect((res) => expect(res.status).toBeLessThan(300));
    await agent.get('/auth/profile').expect(401);
  });

  it('rejects private data without a session', () =>
    request(server()).get('/bookings').expect(401));

  it('exposes metrics only with the token', async () => {
    await request(server()).get('/metrics').expect(404);
    const res = await request(server())
      .get('/metrics')
      .set('authorization', 'Bearer e2e-metrics-token')
      .expect(200);
    expect(res.text).toContain('http_request_duration_seconds_count{method="GET",route="/bookings",status="401"}');
    expect(res.text).toContain('queue_backend_up 1');
  });
});
