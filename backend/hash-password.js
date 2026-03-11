// Script simple para generar hash bcrypt
const { logger } = require('./scripts/utils/logger');
const bcrypt = require('bcryptjs'); // Usar bcryptjs que es más compatible

const password = 'superadmin123';
const saltRounds = 10;

logger.info('Generando hash para contraseña:', password);
logger.info('Salt rounds:', saltRounds);

const hash = bcrypt.hashSync(password, saltRounds);
logger.info('Hash generado:', hash);

// Verificar que el hash es correcto
const isValid = bcrypt.compareSync(password, hash);
logger.info('Verificación del hash:', isValid ? 'CORRECTO' : 'INCORRECTO');

logger.info('\nSQL para insertar:');
logger.info(`INSERT INTO "User" (id, email, name, password, "organizationId", "createdAt", "updatedAt", role, status) VALUES (gen_random_uuid(), 'superadmin@dobacksoft.com', 'Super Administrador', '${hash}', NULL, NOW(), NOW(), 'ADMIN', 'ACTIVE') ON CONFLICT (email) DO UPDATE SET password = EXCLUDED.password, "updatedAt" = NOW();`); 