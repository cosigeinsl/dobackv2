/**
 * Logger mínimo para dobacksoft-next.
 * Silencia todo en producción excepto errores.
 */
const isDev = import.meta.env.DEV;

export const logger = {
  error: (message: string, ...args: unknown[]): void => {
    console.error(`[ERROR] ${message}`, ...args);
  },
  warn: (message: string, ...args: unknown[]): void => {
    if (isDev) console.warn(`[WARN] ${message}`, ...args);
  },
  info: (message: string, ...args: unknown[]): void => {
    if (isDev) console.info(`[INFO] ${message}`, ...args);
  },
  debug: (message: string, ...args: unknown[]): void => {
    if (isDev) console.debug(`[DEBUG] ${message}`, ...args);
  },
};
