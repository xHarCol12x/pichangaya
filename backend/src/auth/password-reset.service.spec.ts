import { PasswordResetService, hashResetToken } from './password-reset.service';

describe('PasswordResetService', () => {
    const originalUrl = process.env.FRONTEND_URL;
    afterEach(() => {
        if (originalUrl === undefined) delete process.env.FRONTEND_URL;
        else process.env.FRONTEND_URL = originalUrl;
    });

    const build = () => {
        const prisma: any = {
            user: { findUnique: jest.fn().mockResolvedValue({ id: 'user-1', email: 'a@b.pe' }) },
            passwordResetToken: { deleteMany: jest.fn(), create: jest.fn() },
            $transaction: jest.fn(),
        };
        const email = { sendPasswordResetEmail: jest.fn() };
        return { prisma, email, service: new PasswordResetService(prisma, email as any) };
    };

    it('emails the token and stores only its hash', async () => {
        process.env.FRONTEND_URL = 'https://app.test/';
        const { prisma, email, service } = build();
        await service.sendResetEmail('user-1');
        const [to, link] = email.sendPasswordResetEmail.mock.calls[0];
        expect(to).toBe('a@b.pe');
        const token = new URL(link).searchParams.get('token')!;
        expect(link).toBe(`https://app.test/reset-password?token=${token}`);
        const stored = prisma.passwordResetToken.create.mock.calls[0][0].data.token;
        expect(stored).toBe(hashResetToken(token));
        expect(stored).not.toBe(token);
    });

    it('fails, so the job is reported, when FRONTEND_URL is missing', async () => {
        delete process.env.FRONTEND_URL;
        const { email, service } = build();
        await expect(service.sendResetEmail('user-1')).rejects.toThrow('FRONTEND_URL');
        expect(email.sendPasswordResetEmail).not.toHaveBeenCalled();
    });
});
