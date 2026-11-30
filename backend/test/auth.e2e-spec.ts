import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from './../src/app.module.js';
import { configureApp } from './../src/app.setup.js';
import { PrismaService } from './../src/prisma/prisma.service.js';
import {
  E2E_ADMIN_EMAIL,
  E2E_ADMIN_PASSWORD,
  E2E_EMPLOYEE_EMAIL,
  E2E_EMPLOYEE_PASSWORD,
  bearer,
  loginAs,
  seedE2eUsers,
} from './e2e-auth.js';

describe('Auth (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let adminToken: string;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = configureApp(moduleRef.createNestApplication());
    await app.init();
    prisma = app.get(PrismaService);
    await seedE2eUsers(prisma);
    adminToken = await loginAs(app, E2E_ADMIN_EMAIL, E2E_ADMIN_PASSWORD);
  });

  afterAll(async () => {
    await app.close();
  });

  it('rejects unauthenticated product search', () => {
    return request(app.getHttpServer()).get('/api/products/search').query({ q: 'martillo' }).expect(401);
  });

  it('logs in and returns the current user', async () => {
    const loginStatus = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: E2E_ADMIN_EMAIL, password: E2E_ADMIN_PASSWORD });
    expect([200, 201]).toContain(loginStatus.status);
    const { body } = loginStatus;
    expect(body.accessToken).toEqual(expect.any(String));
    expect(body.user).toMatchObject({ email: E2E_ADMIN_EMAIL, role: 'ADMIN' });

    const me = await request(app.getHttpServer()).get('/api/auth/me').set(bearer(body.accessToken)).expect(200);
    expect(me.body).toMatchObject({ email: E2E_ADMIN_EMAIL, role: 'ADMIN' });
  });

  it('forgot-password responds with 204 without revealing whether the email exists', async () => {
    await request(app.getHttpServer())
      .post('/api/auth/forgot-password')
      .send({ email: 'nobody@example.com' })
      .expect(204);
    await request(app.getHttpServer())
      .post('/api/auth/forgot-password')
      .send({ email: E2E_ADMIN_EMAIL })
      .expect(204);
  });

  it('forbids employees from creating products', async () => {
    const employeeToken = await loginAs(app, E2E_EMPLOYEE_EMAIL, E2E_EMPLOYEE_PASSWORD);
    await request(app.getHttpServer())
      .post('/api/products')
      .set(bearer(employeeToken))
      .send({ code: 'E2E-FORBID', description: 'NO PERMITIDO', stock: 1 })
      .expect(403);
    const { body } = await request(app.getHttpServer())
      .post('/api/products')
      .set(bearer(adminToken))
      .send({ code: 'E2E-ALLOW', description: 'PERMITIDO', stock: 1 })
      .expect(201);
    await prisma.stockMovement.deleteMany({ where: { productId: body.id } });
    await prisma.product.deleteMany({ where: { code: 'E2E-ALLOW' } });
  });
});