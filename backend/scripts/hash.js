const bcrypt = require('bcrypt');
const { logger } = require('./utils/logger');

const password = 'admin123';
const saltRounds = 10;

bcrypt.hash(password, saltRounds)
  .then(hash => {
    logger.info('HASH:', hash);
  })
  .catch(err => {
    logger.error('Error al generar hash:', err);
  }); 