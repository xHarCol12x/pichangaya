import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { readSeedConfig, SeedAccount } from './seed.config';

const prisma = new PrismaClient();

const DAY_MS = 24 * 60 * 60 * 1000;
const DEMO_TENANTS = [
    { email: 'cliente.activo@fieldiq.com', name: 'Canchas El Golazo', plan: 'PRO', isActive: true, endsInDays: 365 },
    { email: 'cliente.moroso@fieldiq.com', name: 'Club Deportivo Sur', plan: 'BASIC', isActive: false, endsInDays: -30 },
];

async function seedSuperAdmin({ email, password }: SeedAccount) {
    if (await prisma.user.findUnique({ where: { email } })) {
        console.log(`ℹ️ ${email} already exists. Its password was not changed.`);
        return;
    }
    await prisma.user.create({
        data: {
            email,
            name: 'Super Admin',
            password: await bcrypt.hash(password, 10),
            role: 'SUPER_ADMIN',
            plan: 'ENTERPRISE',
        },
    });
    console.log(`✅ Super admin created: ${email}`);
}

async function seedDemoTenants(password: string) {
    const hash = await bcrypt.hash(password, 10);
    for (const { email, name, plan, isActive, endsInDays } of DEMO_TENANTS) {
        if (await prisma.user.findUnique({ where: { email } })) continue;
        const subscriptionEndsAt = new Date(Date.now() + endsInDays * DAY_MS);
        await prisma.user.create({
            data: {
                email,
                name,
                password: hash,
                role: 'ADMIN',
                plan,
                subscriptionEndsAt,
                memberships: {
                    create: {
                        role: 'ADMIN',
                        tenant: { create: { name, plan, isActive, subscriptionEndsAt } },
                    },
                },
            },
        });
        console.log(`✅ Demo tenant created: ${email}`);
    }
}

async function main() {
    const { superAdmin, demoPassword } = readSeedConfig();
    if (superAdmin) await seedSuperAdmin(superAdmin);
    if (demoPassword) await seedDemoTenants(demoPassword);
}

main()
    .catch((err) => {
        console.error(`❌ Seed failed: ${err?.message || err}`);
        process.exitCode = 1;
    })
    .finally(() => prisma.$disconnect());
