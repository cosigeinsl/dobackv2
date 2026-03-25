// Script para generar hash de contraseña
const { logger } = require('./scripts/utils/logger');
const bcrypt = require('bcrypt');
const password = 'Cosigein25!';
const saltRounds = 10;

bcrypt.hash(password, saltRounds).then(hash => {
    logger.info('Hash generado para la contraseña:', password);
    logger.info(hash);
    
    // Verificar que el hash es correcto
    bcrypt.compare(password, hash).then(result => {
        logger.info('Verificación de hash correcto:', result);
    });
}); 