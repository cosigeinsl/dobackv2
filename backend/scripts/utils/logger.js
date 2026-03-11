'use strict';
/**
 * Logger bridge for backend scripts (.js and .ts).
 * Re-exports from src/utils/logger - works with ts-node or compiled dist.
 */
const path = require('path');
const fs = require('fs');

let logger;
try {
  const distPath = path.resolve(__dirname, '../../dist/src/utils/logger.js');
  if (fs.existsSync(distPath)) {
    logger = require(distPath).logger;
  } else {
    require('ts-node/register');
    logger = require(path.resolve(__dirname, '../../src/utils/logger')).logger;
  }
} catch (e) {
  logger = {
    info: (...args) => console.log(...args),
    error: (...args) => console.error(...args),
    warn: (...args) => console.warn(...args)
  };
}
module.exports = { logger };
