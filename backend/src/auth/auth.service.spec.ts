import { BadRequestException, UnauthorizedException } from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { AuthService } from './auth.service';

describe('AuthService sessions', () => {
  const user = { id: 'user-1', email: 'a@b.pe', isActive: true };
  const session = { id: 's-1', user, expiresAt: new Date(Date.now() + 60_000) };

  const build = () => {
    const prisma: any = {
      session: {
        findUnique: jest.fn().mockResolvedValue(session),
        deleteMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      user: { findUnique: jest.fn(), update: jest.fn() },
      passwordResetToken: {
        findUnique: jest.fn(),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
    };
    prisma.$transaction = jest.fn((fn: any) => fn(prisma));
    const redis = { invalidateUserAuthCache: jest.fn() };
    const service = new AuthService(
      {} as any, {} as any, prisma, {} as any, {} as any, {} as any, redis as any,
    );
    const login = jest.spyOn(service, 'login').mockResolvedValue({ access_token: 'x' } as any);
    return { service, prisma, redis, login };
  };

  it('rotates a refresh token once', async () => {
    const { service, login } = build();
    await service.refresh('token');
    expect(login).toHaveBeenCalledTimes(1);
  });

  it('answers 401 when another request already consumed the refresh token', async () => {
    const { service, prisma, login } = build();
    prisma.session.deleteMany.mockResolvedValue({ count: 0 });
    await expect(service.refresh('token')).rejects.toThrow(UnauthorizedException);
    expect(login).not.toHaveBeenCalled();
  });

  it('revokes every session when the password is reset', async () => {
    const { service, prisma, redis } = build();
    prisma.passwordResetToken.findUnique.mockResolvedValue({
      userId: 'user-1', used: false, expiresAt: new Date(Date.now() + 60_000),
    });
    await service.resetPassword('reset', 'new-password');
    expect(prisma.session.deleteMany).toHaveBeenCalledWith({ where: { userId: 'user-1' } });
    expect(redis.invalidateUserAuthCache).toHaveBeenCalledWith('user-1');
  });

  it('refuses a reset token consumed by a concurrent request', async () => {
    const { service, prisma } = build();
    prisma.passwordResetToken.findUnique.mockResolvedValue({
      userId: 'user-1', used: false, expiresAt: new Date(Date.now() + 60_000),
    });
    prisma.passwordResetToken.updateMany.mockResolvedValue({ count: 0 });
    await expect(service.resetPassword('reset', 'new-password')).rejects.toThrow(BadRequestException);
    expect(prisma.user.update).not.toHaveBeenCalled();
  });

  it('changes the password and closes the other sessions only', async () => {
    const { service, prisma } = build();
    prisma.user.findUnique.mockResolvedValue({ id: 'user-1', password: await bcrypt.hash('old-pass', 4) });
    await service.changePassword('user-1', 'old-pass', 'new-pass', 'current-refresh');
    expect(prisma.user.update).toHaveBeenCalledTimes(1);
    expect(prisma.session.deleteMany).toHaveBeenCalledWith({
      where: { userId: 'user-1', tokenHash: { not: expect.any(String) } },
    });
  });

  it('rejects a wrong current password without writing', async () => {
    const { service, prisma } = build();
    prisma.user.findUnique.mockResolvedValue({ id: 'user-1', password: await bcrypt.hash('old-pass', 4) });
    await expect(service.changePassword('user-1', 'nope', 'new-pass')).rejects.toThrow(BadRequestException);
    expect(prisma.user.update).not.toHaveBeenCalled();
  });
});
