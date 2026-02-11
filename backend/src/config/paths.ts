/**
 * Configuración centralizada de rutas de archivos
 * 
 * Usa variables de entorno para adaptarse a diferentes entornos:
 * - Windows (desarrollo): C:\Users\...\backend\data\datosDoback\CMadrid
 * - Ubuntu (producción): /home/doback/datosDoback/CMadrid
 */

import path from 'path';

const normalizePathFromEnv = (value: string): string => value.trim().replace(/[\/]+$/, '');
// No importar env aquí para evitar dependencia circular - usar process.env directamente

/**
 * Ruta base de datos
 * Por defecto:
 * - Windows: backend/data/datosDoback/CMadrid (relativo al proyecto)
 * - Ubuntu: /home/doback/datosDoback/CMadrid (desde variable de entorno)
 */
export const getDataDir = (): string => {
    // Acceder directamente a process.env para evitar problemas de importación circular
    const dataDir = process.env.DATA_DIR;
    if (dataDir) {
        return normalizePathFromEnv(dataDir);
    }
    
    // Por defecto, usar cwd del proceso para evitar rutas incorrectas en build (dist/)
    return path.join(process.cwd(), 'data', 'datosDoback', 'CMadrid');
};

/**
 * Ruta de la carpeta CMadrid (donde están los archivos FTP)
 */
export const getCMadridPath = (): string => {
    return getDataDir();
};

/**
 * Ruta base de datosDoback (sin CMadrid)
 */
export const getDatosDobackPath = (): string => {
    // Acceder directamente a process.env para evitar problemas de importación circular
    const dataDir = process.env.DATA_DIR;
    if (dataDir) {
        // Si DATA_DIR es /home/doback/datosDoback/CMadrid, quitar /CMadrid
        return normalizePathFromEnv(dataDir).replace(/\/CMadrid\/?$/, '');
    }
    
    // Por defecto, usar cwd del proceso para evitar rutas incorrectas en build (dist/)
    return path.join(process.cwd(), 'data', 'datosDoback');
};

/**
 * Ruta de ingesta automática
 */
export const getIngestionDataFolder = (): string => {
    // Acceder directamente a process.env para evitar problemas de importación circular
    const ingestionFolder = process.env.INGESTION_DATA_FOLDER;
    if (ingestionFolder) {
        return normalizePathFromEnv(ingestionFolder);
    }
    
    // Por defecto, usar datosDoback (sin CMadrid)
    return getDatosDobackPath();
};

/**
 * Construir ruta completa a un archivo o carpeta dentro de CMadrid
 */
export const getCMadridFilePath = (relativePath: string): string => {
    return path.join(getCMadridPath(), relativePath);
};

/**
 * Construir ruta completa a un archivo o carpeta dentro de datosDoback
 */
export const getDatosDobackFilePath = (relativePath: string): string => {
    return path.join(getDatosDobackPath(), relativePath);
};
