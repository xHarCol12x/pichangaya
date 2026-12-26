const MIN_PASSWORD_LENGTH = 12;

export interface SeedAccount {
    email: string;
    password: string;
}

export interface SeedConfig {
    superAdmin: SeedAccount | null;
    demoPassword: string | null;
}

function readPassword(env: NodeJS.ProcessEnv, name: string): string {
    const password = env[name] ?? '';
    if (password.length < MIN_PASSWORD_LENGTH) {
        throw new Error(`${name} must have at least ${MIN_PASSWORD_LENGTH} characters`);
    }
    return password;
}

/** Credentials come from the environment only: a password written in the repository is public. */
export function readSeedConfig(env: NodeJS.ProcessEnv = process.env): SeedConfig {
    const email = env.SEED_SUPERADMIN_EMAIL?.trim();
    const wantsDemo = env.SEED_DEMO_DATA === 'true';
    if (wantsDemo && env.NODE_ENV === 'production') {
        throw new Error('SEED_DEMO_DATA is not allowed in production');
    }
    if (!email && !wantsDemo) {
        throw new Error('Set SEED_SUPERADMIN_EMAIL and SEED_SUPERADMIN_PASSWORD, or SEED_DEMO_DATA=true');
    }
    return {
        superAdmin: email ? { email, password: readPassword(env, 'SEED_SUPERADMIN_PASSWORD') } : null,
        demoPassword: wantsDemo ? readPassword(env, 'SEED_DEMO_PASSWORD') : null,
    };
}
