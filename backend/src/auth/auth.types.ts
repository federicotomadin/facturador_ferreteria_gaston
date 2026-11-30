import type { Role } from '../generated/prisma/enums.js';

export interface AuthUser {
  id: number;
  email: string;
  role: Role;
}

export interface JwtPayload {
  sub: number;
  email: string;
  role: Role;
}

export interface AuthUserResponse {
  id: number;
  email: string;
  name: string;
  role: Role;
}