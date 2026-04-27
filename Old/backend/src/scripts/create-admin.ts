import bcrypt from 'bcrypt';
import { logger } from '../utils/logger';

if (!process.env.SEED_PASSWORD) {
    console.error('ERROR: SEED_PASSWORD env var required');
    process.exit(1);
}

async function createAdminUser() {
    try {
        const hashedPassword = await bcrypt.hash(process.env.SEED_PASSWORD as string, 10);
        const user = await prisma.user.create({
            data: {
                email: 'admin@cosigein.com',
                name: 'Administrador',
                password: hashedPassword,
                role: 'ADMIN',
                status: 'ACTIVE'
            }
        });
        logger.info('Usuario administrador creado:', user);
    } catch (error) {
        logger.error('Error al crear usuario administrador:', error);
    } finally {
        await prisma.$disconnect();
    }
}

createAdminUser();
