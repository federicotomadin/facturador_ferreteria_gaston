import { BadRequestException, Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../prisma/prisma.service.js';
import { MailService } from '../mail/mail.service.js';
import type { AuthUserResponse, JwtPayload } from './auth.types.js';
import { hashPassword, hashToken, newResetToken, verifyPassword } from './password.js';
import type { ChangePasswordDto } from './dto/change-password.dto.js';
import type { LoginDto } from './dto/login.dto.js';
import type { ResetPasswordDto } from './dto/reset-password.dto.js';

const RESET_TTL_MS = 60 * 60 * 1000;

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
    private readonly mail: MailService,
  ) {}

  async login(dto: LoginDto): Promise<{ accessToken: string; user: AuthUserResponse }> {
    const user = await this.prisma.user.findUnique({ where: { email: dto.email } });
    if (!user?.active || !(await verifyPassword(dto.password, user.passwordHash))) {
      throw new UnauthorizedException('Invalid email or password');
    }
    return { accessToken: this.sign(user.id, user.email, user.role), user: this.toResponse(user) };
  }

  async me(userId: number): Promise<AuthUserResponse> {
    const user = await this.prisma.user.findFirst({ where: { id: userId, active: true } });
    if (!user) throw new UnauthorizedException();
    return this.toResponse(user);
  }

  async changePassword(userId: number, dto: ChangePasswordDto): Promise<void> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user?.active || !(await verifyPassword(dto.currentPassword, user.passwordHash))) {
      throw new UnauthorizedException('Current password is incorrect');
    }
    await this.prisma.user.update({
      where: { id: userId },
      data: { passwordHash: await hashPassword(dto.newPassword) },
    });
  }

  /** Always finishes without leaking whether the email exists */
  async forgotPassword(email: string): Promise<void> {
    const user = await this.prisma.user.findFirst({ where: { email, active: true } });
    if (!user) return;

    const token = newResetToken();
    const tokenHash = hashToken(token);
    const expiresAt = new Date(Date.now() + RESET_TTL_MS);

    await this.prisma.$transaction([
      this.prisma.passwordResetToken.updateMany({
        where: { userId: user.id, usedAt: null },
        data: { usedAt: new Date() },
      }),
      this.prisma.passwordResetToken.create({ data: { userId: user.id, tokenHash, expiresAt } }),
    ]);

    const base = this.frontendBaseUrl();
    const resetUrl = `${base}/#/reset-password?token=${encodeURIComponent(token)}`;
    const sent = await this.mail.sendPasswordReset(user.email, resetUrl);
    if (!sent) {
      this.logger.warn(`Password reset token created for ${user.email} but email was not sent`);
    }
  }

  async resetPassword(dto: ResetPasswordDto): Promise<void> {
    const tokenHash = hashToken(dto.token);
    const row = await this.prisma.passwordResetToken.findUnique({
      where: { tokenHash },
      include: { user: true },
    });
    if (!row || row.usedAt || row.expiresAt < new Date() || !row.user.active) {
      throw new BadRequestException('Invalid or expired reset link');
    }
    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: row.userId },
        data: { passwordHash: await hashPassword(dto.password) },
      }),
      this.prisma.passwordResetToken.update({ where: { id: row.id }, data: { usedAt: new Date() } }),
    ]);
  }

  private sign(id: number, email: string, role: JwtPayload['role']) {
    const payload: JwtPayload = { sub: id, email, role };
    return this.jwt.sign(payload);
  }

  private toResponse(user: {
    id: number;
    email: string;
    name: string;
    role: AuthUserResponse['role'];
  }): AuthUserResponse {
    return { id: user.id, email: user.email, name: user.name, role: user.role };
  }

  private frontendBaseUrl(): string {
    const raw = this.config.get<string>('FRONTEND_URL') ?? 'http://localhost:5173';
    return raw.split(',')[0].trim().replace(/\/$/, '');
  }
}