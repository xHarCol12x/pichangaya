import { readSeedConfig } from './seed.config';

describe('readSeedConfig', () => {
    const admin = { SEED_SUPERADMIN_EMAIL: 'root@app.test', SEED_SUPERADMIN_PASSWORD: 'a-long-password' };

    it('reads the super admin and creates no demo accounts by default', () => {
        expect(readSeedConfig(admin)).toEqual({
            superAdmin: { email: 'root@app.test', password: 'a-long-password' },
            demoPassword: null,
        });
    });

    it.each([
        ['nothing is configured', {}],
        ['the password is missing', { SEED_SUPERADMIN_EMAIL: 'root@app.test' }],
        ['the password is short', { ...admin, SEED_SUPERADMIN_PASSWORD: 'short' }],
        ['demo data has no password', { SEED_DEMO_DATA: 'true' }],
        ['demo data is asked for in production', {
            ...admin, NODE_ENV: 'production', SEED_DEMO_DATA: 'true', SEED_DEMO_PASSWORD: 'a-long-password',
        }],
    ])('refuses to run when %s', (_case, env) => {
        expect(() => readSeedConfig(env as NodeJS.ProcessEnv)).toThrow();
    });
});
