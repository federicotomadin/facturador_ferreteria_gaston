import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from './../src/app.module.js';
import { configureApp } from './../src/app.setup.js';
import { PrismaService } from './../src/prisma/prisma.service.js';
import { bearer, loginAs, seedE2eUsers, E2E_ADMIN_EMAIL, E2E_ADMIN_PASSWORD } from './e2e-auth.js';

describe('Cash arqueo (e2e)', () => {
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
    const token = await loginAs(app, E2E_ADMIN_EMAIL, E2E_ADMIN_PASSWORD);
    authHeader = bearer(token);

    const product = await prisma.product.create({
      data: { code: 'E2E-CASH-01', description: 'CASH E2E', salePrice: '100', stock: 50 },
    });
    productId = product.id;
  });

  afterAll(async () => {
    const sales = await prisma.sale.findMany({
      where: { items: { some: { productId } } },
      select: { id: true },
    });
    const saleIds = sales.map((s) => s.id);
    await prisma.stockMovement.deleteMany({
      where: { OR: [{ productId }, { saleId: { in: saleIds } }] },
    });
    await prisma.sale.deleteMany({ where: { id: { in: saleIds } } });
    await prisma.cashWithdrawal.deleteMany({ where: { beneficiaryName: 'E2E Socio' } });
    await prisma.product.delete({ where: { id: productId } });
    await app.close();
  });

  it('lists new sales and withdrawals in the arqueo for today', { timeout: 30_000 }, async () => {
    const cashSale = await request(app.getHttpServer())
      .post('/api/sales')
      .set(authHeader)
      .send({ paymentMethod: 'CASH', items: [{ productId, quantity: 1 }] })
      .expect(201);
    const transferSale = await request(app.getHttpServer())
      .post('/api/sales')
      .set(authHeader)
      .send({ paymentMethod: 'DIGITAL_TRANSFER', items: [{ productId, quantity: 2 }] })
      .expect(201);
    const withdrawal = await request(app.getHttpServer())
      .post('/api/cash/withdrawals')
      .set(authHeader)
      .send({ amount: 50, beneficiaryName: 'E2E Socio', note: 'remesa test' })
      .expect(201);

    const { body } = await request(app.getHttpServer())
      .get('/api/cash/arqueo')
      .set(authHeader)
      .expect(200);

    const cashRow = body.sales.find((s: { id: number }) => s.id === cashSale.body.id);
    const transferRow = body.sales.find((s: { id: number }) => s.id === transferSale.body.id);
    const remesa = body.withdrawals.find((w: { id: number }) => w.id === withdrawal.body.id);

    expect(cashRow).toMatchObject({ paymentMethod: 'CASH', total: '100' });
    expect(transferRow).toMatchObject({ paymentMethod: 'DIGITAL_TRANSFER', total: '200' });
    expect(remesa).toMatchObject({ beneficiaryName: 'E2E Socio', amount: '50' });
  });
});