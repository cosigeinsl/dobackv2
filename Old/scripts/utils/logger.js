/**
 * Logger mínimo para scripts de DobackSoft.
 * Usar en lugar de console.log/error/warn para cumplir reglas del proyecto.
 *
 * Uso: const { logger } = require('./utils/logger');
 *      logger.info('mensaje');
 *      logger.error('error', err);
 */

const PREFIX = {
    info: 'ℹ',
    warn: '⚠',
    error: '❌',
    debug: '🔍',
};

const logger = {
    info(...args) {
        const msg = args.map((a) => (typeof a === 'object' ? JSON.stringify(a, null, 2) : String(a))).join(' ');
        console.log(`${PREFIX.info} ${msg}`);
    },
    warn(...args) {
        const msg = args.map((a) => (typeof a === 'object' ? JSON.stringify(a, null, 2) : String(a))).join(' ');
        console.warn(`${PREFIX.warn} ${msg}`);
    },
    error(...args) {
        const msg = args.map((a) => (a instanceof Error ? a.message : typeof a === 'object' ? JSON.stringify(a, null, 2) : String(a))).join(' ');
        console.error(`${PREFIX.error} ${msg}`);
    },
    debug(...args) {
        if (process.env.DEBUG) {
            const msg = args.map((a) => (typeof a === 'object' ? JSON.stringify(a, null, 2) : String(a))).join(' ');
            console.log(`${PREFIX.debug} ${msg}`);
        }
    },
};

module.exports = { logger };
