import bcrypt from 'bcrypt';
import { logger } from '../utils/logger';



async function createAdminUser() {
    try {
        const hashedPassword = await bcrypt.hash('admin123', 10);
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
