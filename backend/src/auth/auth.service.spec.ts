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
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        deleteMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      user: { findUnique: jest.fn(), update: jest.fn().mockResolvedValue({ email: 'a@b.pe' }) },
      passwordResetToken: {
        findUnique: jest.fn(),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
    };
    prisma.$transaction = jest.fn((fn: any) => fn(prisma));
    const redis = { invalidateUserAuthCache: jest.fn() };
    const usersService = {
      findOne: jest.fn(),
      resolvePlanPermissions: jest.fn().mockResolvedValue({}),
      calculateEffectiveStatus: jest.fn().mockReturnValue(true),
    };
    const jwtService = { sign: jest.fn().mockReturnValue('jwt'), verify: jest.fn() };
    const limiter = {
      tryConsume: jest.fn().mockResolvedValue(true),
      consumePasswordAttempt: jest.fn(),
      clearPasswordAttempts: jest.fn(),
    };
    const planAccess = { assertPlanExists: jest.fn() };
    const queue = { add: jest.fn().mockResolvedValue({}) };
    const service = new AuthService(
      usersService as any, jwtService as any, prisma, {} as any, limiter as any, planAccess as any, queue as any, redis as any,
    );
    return { service, prisma, redis, usersService, jwtService, limiter, queue };
  };

  it('rotates the refresh token and keeps the session id', async () => {
    const { service, prisma, jwtService } = build();
    const result = await service.refresh('token');
    expect(prisma.session.updateMany).toHaveBeenCalledTimes(1);
    expect(jwtService.sign).toHaveBeenCalledWith(expect.objectContaining({ sid: 's-1' }));
    expect(result.refresh_token).not.toBe('token');
  });

  it('answers 401 when another request already consumed the refresh token', async () => {
    const { service, prisma, jwtService } = build();
    prisma.session.updateMany.mockResolvedValue({ count: 0 });
    await expect(service.refresh('token')).rejects.toThrow(UnauthorizedException);
    expect(jwtService.sign).not.toHaveBeenCalled();
  });

  it('closes the session on logout and drops the cached account', async () => {
    const { service, prisma, redis } = build();
    prisma.session.findUnique.mockResolvedValue({ id: 's-1', userId: 'user-1' });
    await service.logout('refresh');
    expect(prisma.session.deleteMany).toHaveBeenCalledWith({ where: { id: 's-1', userId: 'user-1' } });
    expect(redis.invalidateUserAuthCache).toHaveBeenCalledWith('user-1');
  });

  it('closes the session named by the access token when the refresh cookie is missing', async () => {
    const { service, prisma, jwtService } = build();
    jwtService.verify.mockReturnValue({ sid: 's-9', sub: 'user-1' });
    await service.logout(undefined, 'jwt');
    expect(prisma.session.deleteMany).toHaveBeenCalledWith({ where: { id: 's-9', userId: 'user-1' } });
  });

  it('rejects an unknown account and a wrong password with the same error', async () => {
    const { service, usersService, limiter } = build();
    usersService.findOne.mockResolvedValueOnce(null);
    const unknown = await service.validateUser('x@b.pe', 'nope').catch((e) => e);
    usersService.findOne.mockResolvedValueOnce({ ...user, password: await bcrypt.hash('right', 4) });
    const wrong = await service.validateUser('a@b.pe', 'nope').catch((e) => e);
    expect(unknown.getResponse()).toEqual(wrong.getResponse());
    expect(limiter.clearPasswordAttempts).not.toHaveBeenCalled();
  });

  it('clears the failed attempts after a correct password', async () => {
    const { service, usersService, limiter } = build();
    usersService.findOne.mockResolvedValue({ ...user, password: await bcrypt.hash('right', 4) });
    await service.validateUser('a@b.pe', 'right');
    expect(limiter.clearPasswordAttempts).toHaveBeenCalledWith('a@b.pe');
  });

  it('queues a password reset without the link or the address', async () => {
    const { service, usersService, queue } = build();
    usersService.findOne.mockResolvedValue(user);
    await service.forgotPassword('a@b.pe');
    expect(queue.add).toHaveBeenCalledWith('send-email', { type: 'password-reset', userId: 'user-1' }, undefined);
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
    await service.changePassword('user-1', 'old-pass', 'new-pass', 's-1');
    expect(prisma.user.update).toHaveBeenCalledTimes(1);
    expect(prisma.session.deleteMany).toHaveBeenCalledWith({
      where: { userId: 'user-1', id: { not: 's-1' } },
    });
  });

  it('rejects a wrong current password without writing', async () => {
    const { service, prisma } = build();
    prisma.user.findUnique.mockResolvedValue({ id: 'user-1', password: await bcrypt.hash('old-pass', 4) });
    await expect(service.changePassword('user-1', 'nope', 'new-pass')).rejects.toThrow(BadRequestException);
    expect(prisma.user.update).not.toHaveBeenCalled();
  });
});
