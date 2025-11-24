/**
 * Configuración centralizada de rutas de archivos
 * 
 * Usa variables de entorno para adaptarse a diferentes entornos:
 * - Windows (desarrollo): C:\Users\...\backend\data\datosDoback\CMadrid
 * - Ubuntu (producción): /home/doback/datosDoback/CMadrid
 */

import path from 'path';
import { env } from './env';

/**
 * Ruta base de datos
 * Por defecto:
 * - Windows: backend/data/datosDoback/CMadrid (relativo al proyecto)
 * - Ubuntu: /home/doback/datosDoback/CMadrid (desde variable de entorno)
 */
export const getDataDir = (): string => {
    if (env.DATA_DIR) {
        return env.DATA_DIR;
    }
    
    // Por defecto, usar ruta relativa (Windows desarrollo)
    return path.join(__dirname, '../../data/datosDoback/CMadrid');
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
    if (env.DATA_DIR) {
        // Si DATA_DIR es /home/doback/datosDoback/CMadrid, quitar /CMadrid
        return env.DATA_DIR.replace(/\/CMadrid\/?$/, '');
    }
    
    // Por defecto, usar ruta relativa
    return path.join(__dirname, '../../data/datosDoback');
};

/**
 * Ruta de ingesta automática
 */
export const getIngestionDataFolder = (): string => {
    if (env.INGESTION_DATA_FOLDER) {
        return env.INGESTION_DATA_FOLDER;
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

