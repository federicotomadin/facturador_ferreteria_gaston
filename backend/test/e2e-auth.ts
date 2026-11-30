import type { INestApplication } from '@nestjs/common';
import { Role } from '../src/generated/prisma/enums.js';
import type { PrismaService } from '../src/prisma/prisma.service.js';
import { hashPassword } from '../src/auth/password.js';
import request from 'supertest';
import type { App } from 'supertest/types.js';

export const E2E_ADMIN_EMAIL = 'e2e-admin@ferreteria.test';
export const E2E_ADMIN_PASSWORD = 'e2e-admin-pass-12';
export const E2E_EMPLOYEE_EMAIL = 'e2e-employee@ferreteria.test';
export const E2E_EMPLOYEE_PASSWORD = 'e2e-employee-pass';

export async function seedE2eUsers(prisma: PrismaService) {
  const [adminHash, employeeHash] = await Promise.all([
    hashPassword(E2E_ADMIN_PASSWORD),
    hashPassword(E2E_EMPLOYEE_PASSWORD),
  ]);
  await prisma.user.upsert({
    where: { email: E2E_ADMIN_EMAIL },
    update: { name: 'E2E Admin', passwordHash: adminHash, role: Role.ADMIN, active: true },
    create: {
      email: E2E_ADMIN_EMAIL,
      name: 'E2E Admin',
      passwordHash: adminHash,
      role: Role.ADMIN,
    },
  });
  await prisma.user.upsert({
    where: { email: E2E_EMPLOYEE_EMAIL },
    update: { name: 'E2E Employee', passwordHash: employeeHash, role: Role.EMPLOYEE, active: true },
    create: {
      email: E2E_EMPLOYEE_EMAIL,
      name: 'E2E Employee',
      passwordHash: employeeHash,
      role: Role.EMPLOYEE,
    },
  });
}

export async function loginAs(
  app: INestApplication<App>,
  email: string,
  password: string,
): Promise<string> {
  const { body } = await request(app.getHttpServer())
    .post('/api/auth/login')
    .send({ email, password })
    .expect((res) => {
      if (res.status !== 200 && res.status !== 201) throw new Error(`login failed: ${res.status}`)
    });
  return body.accessToken as string;
}

export function bearer(token: string) {
  return { Authorization: `Bearer ${token}` };
}