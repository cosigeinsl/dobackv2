import { prisma } from '../lib/prisma';
import { logger } from '../utils/logger';

// Script de seedDatabase adaptado: solo borra/crea datos en modelos válidos de Prisma
// ⚠️ PELIGROSO: borra User y Organization. Con CASCADE en Session, borrar Organization borra TODO.
// Usar prisma/seed.ts (upsert) en su lugar. Este script está DEPRECADO.

async function main() {
    const orgCount = await prisma.organization.count();
    const sessionCount = await prisma.session.count();
    logger.error('❌ DEPRECADO: seedDatabase.ts borra Organization y User. Use prisma/seed.ts (upsert).');
    logger.error(`   BD actual: ${orgCount} orgs, ${sessionCount} sesiones.`);
    if (orgCount > 0 || sessionCount > 0) {
        logger.error('   ABORTANDO para evitar borrado masivo por cascada.');
        process.exit(1);
    }
    // Solo permitir si BD ya está vacía (evitar wipe accidental)
    await prisma.user.deleteMany();
    await prisma.organization.deleteMany();
}

main()
    .catch((err) => {
        logger.error(err);
        process.exit(1);
    })
    .finally(async () => {
        await prisma.$disconnect();
    });
