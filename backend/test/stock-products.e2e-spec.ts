import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from './../src/app.module.js';
import { configureApp } from './../src/app.setup.js';
import { PrismaService } from './../src/prisma/prisma.service.js';
import { bearer, loginAs, seedE2eUsers, E2E_ADMIN_EMAIL, E2E_ADMIN_PASSWORD } from './e2e-auth.js';

const CODE = 'E2E-STK-001';

describe('Products catalog and stock (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let authHeader: { Authorization: string };
  let productId: number;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = configureApp(moduleRef.createNestApplication());
    await app.init();
    prisma = app.get(PrismaService);
    await seedE2eUsers(prisma);
    authHeader = bearer(await loginAs(app, E2E_ADMIN_EMAIL, E2E_ADMIN_PASSWORD));
    await prisma.stockMovement.deleteMany({ where: { product: { code: CODE } } });
    await prisma.product.deleteMany({ where: { code: CODE } });
    const product = await prisma.product.create({
      data: { code: CODE, description: 'STOCK E2E', salePrice: '10', stock: 5, minStock: 5 },
    });
    productId = product.id;
  });

  afterAll(async () => {
    await prisma.stockMovement.deleteMany({ where: { productId } });
    await prisma.product.deleteMany({ where: { id: productId } });
    await app.close();
  });

  it('lists and updates a product', async () => {
    const list = await request(app.getHttpServer()).get('/api/products').set(authHeader).query({ q: CODE }).expect(200);
    expect(list.body.items[0]).toMatchObject({ code: CODE, minStock: 5 });

    await request(app.getHttpServer())
      .patch(`/api/products/${productId}`)
      .set(authHeader)
      .send({ minStock: 8, salePrice: 12.5 })
      .expect(200)
      .expect((res) => expect(res.body).toMatchObject({ minStock: 8, salePrice: '12.5' }));
  });

  it('records stock entry and appears in history', async () => {
    await request(app.getHttpServer())
      .post('/api/stock/movements')
      .set(authHeader)
      .send({
        productId,
        type: 'ENTRY',
        quantity: 3,
        note: 'e2e restock',
        remitoNumber: 'REM-001',
      })
      .expect(201)
      .expect((res) => {
        expect(res.body.product.stock).toBe(8);
        expect(res.body.movement.remitoNumber).toBe('REM-001');
      });

    const { body } = await request(app.getHttpServer())
      .get('/api/stock/movements')
      .set(authHeader)
      .query({ productId })
      .expect(200);
    expect(body.items[0]).toMatchObject({
      type: 'ENTRY',
      quantity: 3,
      note: 'e2e restock',
      remitoNumber: 'REM-001',
    });
  });
});