const { logger } = require('./scripts/utils/logger');

const { PrismaClient } = require('@prisma/client');

async function findUser() {
  const prisma = new PrismaClient();
  try {
    const user = await prisma.user.findUnique({
      where: { email: 'admin@cosigein.com' }
    });
    
    logger.info('User found:', user ? 'Yes' : 'No');
    
    if (user) {
      logger.info('User details:', {
        id: user.id,
        email: user.email,
        name: user.name,
        password: user.password
      });
    }
  } catch (error) {
    logger.error('Error:', error);
  } finally {
    await prisma.$disconnect();
  }
}

findUser(); 