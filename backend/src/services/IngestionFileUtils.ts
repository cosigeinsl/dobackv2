import { ProcessingFileType } from '@prisma/client';
import * as crypto from 'crypto';
import * as fs from 'fs';
import * as path from 'path';
import { logger } from '../utils/logger';

export interface ParsedFileName {
    type: ProcessingFileType;
    vehicleId: string;
    date: string; // YYYYMMDD
}

export interface FileValidationResult {
    valid: boolean;
    error?: string;
    size?: number;
}

/**
 * Parsea nombre de archivo para extraer tipo, vehículo y fecha.
 * Formatos esperados:
 * - GPS_DOBACK001_20250115.txt
 * - ESTABILIDAD_DOBACK001_20250115.txt
 * - ROTATIVO_DOBACK001_20250115.txt
 *
 * NOTA: Los siguientes tipos se ignoran completamente:
 * - Archivos CAN
 * - Archivos con formato _YYYYMMDD_N.txt (secuencia)
 * - Archivos con formato _AUTO.txt
 * - Archivos realTime/REALTIME
 */
export function parseFileName(fileName: string): ParsedFileName | null {
    if (fileName.toUpperCase().includes('CAN_')) {
        return null;
    }

    if (fileName.toLowerCase().includes('realtime')) {
        return null;
    }

    if (fileName.toUpperCase().includes('_AUTO.TXT') || fileName.match(/_\d+_AUTO\.txt$/i)) {
        return null;
    }

    const sequencePattern = /^(GPS|ESTABILIDAD|ROTATIVO)_(DOBACK\d+)_(\d{8})_\d+\.txt$/i;
    if (sequencePattern.test(fileName)) {
        return null;
    }

    const pattern = /^(GPS|ESTABILIDAD|ROTATIVO)_(DOBACK\d+)_(\d{8})\.txt$/i;
    const match = fileName.match(pattern);

    if (!match) {
        return null;
    }

    const [, typeStr, vehicleId, dateStr] = match;

    const typeMap: Record<string, ProcessingFileType> = {
        'GPS': 'GPS',
        'ESTABILIDAD': 'ESTABILIDAD',
        'ROTATIVO': 'ROTATIVO'
    };

    const type = typeMap[typeStr.toUpperCase()];
    if (!type) {
        return null;
    }

    return {
        type,
        vehicleId: vehicleId.toUpperCase(),
        date: dateStr
    };
}

/**
 * Valida un archivo
 */
export async function validateFile(filePath: string): Promise<FileValidationResult> {
    try {
        if (!fs.existsSync(filePath)) {
            return { valid: false, error: 'Archivo no existe' };
        }

        const stats = fs.statSync(filePath);
        if (stats.size === 0) {
            return { valid: false, error: 'Archivo vacío' };
        }

        if (stats.size > 100 * 1024 * 1024) { // 100MB
            return { valid: false, error: 'Archivo demasiado grande (>100MB)' };
        }

        return { valid: true, size: stats.size };
    } catch (error) {
        return { valid: false, error: error instanceof Error ? error.message : String(error) };
    }
}

/**
 * Calcula hash SHA256 de un archivo
 */
export function calculateFileHash(filePath: string): Promise<string> {
    return new Promise((resolve, reject) => {
        const hash = crypto.createHash('sha256');
        const stream = fs.createReadStream(filePath);

        stream.on('data', (data) => hash.update(data));
        stream.on('end', () => resolve(hash.digest('hex')));
        stream.on('error', reject);
    });
}

/**
 * Calcula prioridad de procesamiento según tipo de archivo
 */
export function calculatePriority(fileType: ProcessingFileType): number {
    const priorities: Record<ProcessingFileType, number> = {
        'GPS': 10,
        'ESTABILIDAD': 8,
        'ROTATIVO': 6,
        'CAN': 5
    };
    return priorities[fileType] || 0;
}

/**
 * Busca archivos recursivamente en una carpeta
 */
export function findFilesRecursive(dir: string, extensions: string[]): string[] {
    const files: string[] = [];

    try {
        const entries = fs.readdirSync(dir, { withFileTypes: true });

        for (const entry of entries) {
            const fullPath = path.join(dir, entry.name);

            if (entry.isDirectory()) {
                files.push(...findFilesRecursive(fullPath, extensions));
            } else if (entry.isFile()) {
                const ext = path.extname(entry.name).toLowerCase();
                if (extensions.includes(ext)) {
                    files.push(fullPath);
                }
            }
        }
    } catch (error) {
        logger.warn(`Error leyendo directorio ${dir}`, error);
    }

    return files;
}

/**
 * Determina si la fecha del archivo está dentro del rango permitido
 */
export function isOnOrAfterMinProcessingDate(dateStr: string, minDateNumeric: number, defaultMinDate: number): boolean {
    if (!dateStr) {
        return false;
    }

    const numericDate = parseInt(dateStr, 10);
    if (Number.isNaN(numericDate)) {
        return false;
    }

    const minDate = minDateNumeric ?? defaultMinDate;
    return numericDate >= minDate;
}

/**
 * Convierte fecha en formato YYYY-MM-DD a formato numérico YYYYMMDD
 */
export function parseStartDate(dateStr: string, defaultMinDate: number): number {
    if (!dateStr) {
        return defaultMinDate;
    }

    const parts = dateStr.split('-');
    if (parts.length !== 3) {
        logger.warn(`Formato de fecha inválido: ${dateStr}, usando fecha mínima por defecto`);
        return defaultMinDate;
    }

    const [year, month, day] = parts;
    const numericDate = parseInt(`${year}${month}${day}`, 10);

    if (Number.isNaN(numericDate)) {
        logger.warn(`No se pudo parsear fecha: ${dateStr}, usando fecha mínima por defecto`);
        return defaultMinDate;
    }

    return numericDate;
}

/**
 * Formatea string YYYYMMDD a YYYY-MM-DD para logging
 */
export function formatParsedDate(dateStr: string): string {
    if (!dateStr || dateStr.length !== 8) {
        return dateStr;
    }
    return `${dateStr.substring(0, 4)}-${dateStr.substring(4, 6)}-${dateStr.substring(6, 8)}`;
}

/**
 * Mapeo nombre organización (BD) -> nombre de carpeta bajo datosDoback.
 * Carpetas existentes: CMadrid, demo, "CMadrid 28".
 */
export function getFolderNameForOrganization(orgName: string): string {
    const n = (orgName ?? '').trim();
    if (n.toLowerCase() === 'demo') return 'demo';
    if (n === 'Bomberos Madrid' || n.toLowerCase() === 'cmadrid') return 'CMadrid';
    if (n === 'CMadrid 28') return 'CMadrid 28';
    if (n.toLowerCase().includes('formacion') || n === 'Formación') return 'Formacion';
    return n || 'CMadrid';
}
