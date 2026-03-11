const { PrismaClient } = require('@prisma/client');
const { logger } = require('./scripts/utils/logger');

const prisma = new PrismaClient();

async function check() {
    try {
        const user = await prisma.user.findUnique({
            where: { email: 'cmadrid@dobacksoft.com' },
            include: { organization: true }
        });
        logger.info(user);
    } catch (error) {
        logger.error('Error fetching user:', error);
    } finally {
        await prisma.$disconnect();
    }
}

check();
