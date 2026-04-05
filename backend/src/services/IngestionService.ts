/**
 * Ingestion Service - Servicio de Ingesta Automática
 * 
 * Gestiona la detección, validación y procesamiento automático de archivos DOBACK.
 * 
 * @version 1.0
 * @date 2025-01-15
 */

import { Prisma, ProcessingFileType, Vehicle } from '@prisma/client';
import * as crypto from 'crypto';
import * as fs from 'fs';
import * as path from 'path';
import { config } from '../config/env';
import { getIngestionDataFolder } from '../config/paths';
import { prisma } from '../utils/db';
import { logger } from '../utils/logger';
import { isRegenerationInProgress } from '../utils/regenerationLock';
import { emailService } from './EmailService';
import { FileInfo, FileWatcherService } from './FileWatcherService';
import { IngestionHistoryService } from './IngestionHistoryService';
import { parseGPSRobust } from './parsers/RobustGPSParser';
import { redisService } from './redisService';
import { UnifiedFileProcessorV2 } from './upload/UnifiedFileProcessorV2';
import { SessionDetail } from './upload/types/ProcessingResult';

const SCAN_LOCK_KEY = 'ingestion:scan:lock';
const SCAN_LOCK_TTL = 300; // 5 minutos

interface ParsedFileName {
    type: ProcessingFileType;
    vehicleId: string;
    date: string; // YYYYMMDD
}

interface FileValidationResult {
    valid: boolean;
    error?: string;
    size?: number;
}

interface ScanResult {
    filesDetected: number;
    jobsCreated: number;
    errors: string[];
}

interface ProcessResult {
    jobsProcessed: number;
    jobsCompleted: number;
    jobsFailed: number;
    sessionIds: string[];
    errors: string[];
    vehicleSummary?: VehicleProcessingSummary[]; // ✅ NUEVO: Resumen por vehículo
}

interface VehicleProcessingSummary {
    vehicleId: string;
    vehicleName?: string;
    organizationId?: string;  // ✅ Para resumen por organización
    date: string; // YYYYMMDD
    filesProcessed: number;
    sessionsCreated: number;
    sessionsRejected: number;
    sessionsOmitted: number;  // ✅ NUEVO: Sesiones omitidas (duplicados)
    sessionsFailed: number;
    sessionIds: string[];
    errors: string[];
}

/** Problema de procesamiento (puede incluir tipo/descripcion según origen) */
type ProblemDetail = { archivo: string; error: string; tipo?: string; descripcion?: string };

export class IngestionService {
    private readonly dataFolder: string;
    private readonly processor: UnifiedFileProcessorV2;
    private readonly minProcessingDateNumeric = 20251127; // 27/11/2025
    private readonly minProcessingDateLabel = '2025-11-27';
    private fileWatcher: FileWatcherService | null = null;
    private isWatching: boolean = false;
    private autoProcessEnabled: boolean = false;

    constructor() {
        this.dataFolder = getIngestionDataFolder();
        this.processor = new UnifiedFileProcessorV2();

        logger.info('IngestionService inicializado', {
            dataFolder: this.dataFolder
        });
    }

    /**
     * Escanea carpeta y crea jobs PENDING para archivos nuevos
     * @param folderPath - Ruta de la carpeta a escanear (opcional)
     * @param organizationId - ID de la organización (opcional)
     * @param startDate - Fecha de inicio en formato YYYY-MM-DD (opcional, si no se proporciona usa la fecha mínima por defecto)
     */
    async scanAndEnqueue(folderPath?: string, organizationId?: string, startDate?: string): Promise<ScanResult> {
        const targetFolder = folderPath || this.dataFolder;
        const result: ScanResult = {
            filesDetected: 0,
            jobsCreated: 0,
            errors: []
        };

        // ✅ HIGH-03 FIX: Adquirir lock para evitar ejecuciones concurrentes
        const lockAcquired = await redisService.acquireLock(SCAN_LOCK_KEY, SCAN_LOCK_TTL);
        if (!lockAcquired) {
            logger.warn('⚠️ scanAndEnqueue ya está ejecutándose en otra instancia, omitiendo...');
            result.errors.push('Escaneo ya en progreso en otra instancia');
            return result;
        }

        try {
            // ✅ Verificar que Prisma esté disponible y conectado antes de continuar
            if (!prisma) {
                logger.error('❌ Prisma no está disponible. Asegúrate de que Prisma esté inicializado.');
                result.errors.push('Prisma no está disponible');
                return result;
            }

            // Intentar conectar si no está conectado
            try {
                await prisma.$connect();
            } catch (connectError) {
                // Si ya está conectado, ignorar el error
                if (!(connectError instanceof Error && connectError.message?.includes('already connected'))) {
                    logger.warn('⚠️ Prisma no estaba conectado, intentando reconectar...');
                }
            }

            if (!fs.existsSync(targetFolder)) {
                logger.warn(`Carpeta de datos no encontrada: ${targetFolder}`);
                result.errors.push(`Carpeta no encontrada: ${targetFolder}`);
                return result;
            }

            // Obtener todas las organizaciones o la específica
            const organizations = organizationId
                ? [{ id: organizationId }]
                : await prisma.organization.findMany({ select: { id: true } });

            for (const org of organizations) {
                try {
                    // Obtener nombre de la organización
                    const orgData = await prisma.organization.findUnique({
                        where: { id: org.id },
                        select: { name: true }
                    });

                    if (!orgData) {
                        logger.warn(`Organización ${org.id} no encontrada en BD`);
                        continue;
                    }

                    const folderName = this.getFolderNameForOrganization(orgData.name);

                    // Buscar carpeta con el nombre de la carpeta
                    // Estructura: datosDoback/{nombreCarpeta}/vehiculo/archivos
                    const orgFolder = path.join(targetFolder, folderName);

                    if (!fs.existsSync(orgFolder)) {
                        logger.debug(`Carpeta de organización no encontrada: ${orgFolder}`, {
                            organizationName: orgData.name,
                            folderName: folderName
                        });
                        continue;
                    }

                    // ✅ Eliminar log individual - se mostrará resumen al final

                    await this.scanOrganizationFolder(orgFolder, org.id, result, startDate);
                } catch (error) {
                    logger.error(`Error escaneando organización ${org.id}`, error);
                    result.errors.push(`Error en organización ${org.id}: ${error instanceof Error ? error.message : String(error)}`);
                }
            }

            // ✅ Mostrar resumen conciso del escaneo
            if (result.filesDetected > 0 || result.jobsCreated > 0) {
                logger.info(`📊 Escaneo completado: ${result.filesDetected} archivos, ${result.jobsCreated} jobs creados`, {
                    filesDetected: result.filesDetected,
                    jobsCreated: result.jobsCreated,
                    errors: result.errors.length
                });
            }
            return result;
        } catch (error) {
            logger.error('Error en scanAndEnqueue', error);
            result.errors.push(`Error general: ${error instanceof Error ? error.message : String(error)}`);
            return result;
        } finally {
            // ✅ HIGH-03 FIX: Siempre liberar el lock
            await redisService.releaseLock(SCAN_LOCK_KEY);
        }
    }

    /**
     * Fuerza el reprocesamiento eliminando jobs existentes y recreándolos
     * @param folderPath - Ruta de la carpeta a escanear (opcional)
     * @param organizationId - ID de la organización (opcional)
     * @param startDate - Fecha de inicio en formato YYYY-MM-DD (opcional, si no se proporciona usa la fecha mínima por defecto)
     */
    async forceRescan(folderPath?: string, organizationId?: string, startDate?: string): Promise<ScanResult> {
        const targetFolder = folderPath || this.dataFolder;
        const result: ScanResult = {
            filesDetected: 0,
            jobsCreated: 0,
            errors: []
        };

        try {
            // Obtener organizaciones
            const organizations = organizationId
                ? [{ id: organizationId }]
                : await prisma.organization.findMany({ select: { id: true } });

            for (const org of organizations) {
                try {
                    // Eliminar todos los jobs existentes de esta organización
                    const deleted = await prisma.ingestionJob.deleteMany({
                        where: {
                            organizationId: org.id
                        }
                    });

                    logger.info(`Eliminados ${deleted.count} jobs existentes para forzar reprocesamiento`, {
                        organizationId: org.id
                    });

                    // Ahora ejecutar el escaneo normal
                    const orgData = await prisma.organization.findUnique({
                        where: { id: org.id },
                        select: { name: true }
                    });

                    if (!orgData) {
                        logger.warn(`Organización ${org.id} no encontrada en BD`);
                        continue;
                    }

                    const folderName = this.getFolderNameForOrganization(orgData.name);
                    const orgFolder = path.join(targetFolder, folderName);

                    if (!fs.existsSync(orgFolder)) {
                        logger.debug(`Carpeta de organización no encontrada: ${orgFolder}`, {
                            organizationName: orgData.name,
                            folderName: folderName
                        });
                        continue;
                    }

                    logger.info(`Forzando rescan de carpeta: ${orgData.name} -> ${folderName}`, {
                        organizationId: org.id,
                        folderPath: orgFolder,
                        startDate
                    });

                    await this.scanOrganizationFolder(orgFolder, org.id, result, startDate);
                } catch (error) {
                    logger.error(`Error en forceRescan para organización ${org.id}`, error);
                    result.errors.push(`Error en organización ${org.id}: ${error instanceof Error ? error.message : String(error)}`);
                }
            }

            logger.info('Force rescan completado', result);
            return result;
        } catch (error) {
            logger.error('Error en forceRescan', error);
            result.errors.push(`Error general: ${error instanceof Error ? error.message : String(error)}`);
            return result;
        }
    }

    /**
     * Devuelve la primera carpeta existente entre las organizaciones dadas.
     * Usado para ingestIntoAllOrgs cuando se escanea una carpeta para múltiples orgs.
     */
    getSourceFolderForOrgs(organizationIds: string[], basePath?: string): Promise<string | null> {
        const targetFolder = basePath || this.dataFolder;
        return (async () => {
            const orgs = await prisma.organization.findMany({
                where: { id: { in: organizationIds } },
                select: { name: true }
            });
            for (const o of orgs) {
                const folderName = this.getFolderNameForOrganization(o.name);
                const candidate = path.join(targetFolder, folderName);
                if (fs.existsSync(candidate)) return candidate;
            }
            return null;
        })();
    }

    /**
     * Mapeo nombre organización (BD) -> nombre de carpeta bajo datosDoback.
     * Carpetas existentes: CMadrid, demo, "CMadrid 28".
     */
    private getFolderNameForOrganization(orgName: string): string {
        const n = (orgName ?? '').trim();
        if (n.toLowerCase() === 'demo') return 'demo';
        if (n === 'Bomberos Madrid' || n.toLowerCase() === 'cmadrid') return 'CMadrid';
        if (n === 'CMadrid 28') return 'CMadrid 28';
        if (n.toLowerCase().includes('formacion') || n === 'Formación') return 'Formacion';
        return n || 'CMadrid';
    }

    private async isDemoOrganization(organizationId: string): Promise<boolean> {
        const org = await prisma.organization.findUnique({
            where: { id: organizationId },
            select: { name: true }
        });
        return (org?.name ?? '').toLowerCase() === 'demo';
    }

    /**
     * Obtiene o crea un parque por defecto para la organización (para vehículos creados desde ingesta).
     * En org demo se muestra como "Parque 1".
     */
    private async getOrCreateDefaultPark(organizationId: string): Promise<{ id: string } | null> {
        const identifier = `ingestion-default-${organizationId}`;
        let park = await prisma.park.findFirst({
            where: { organizationId, identifier },
            select: { id: true }
        });
        if (park) return park;
        const isDemo = await this.isDemoOrganization(organizationId);
        const parkName = isDemo ? 'Parque 1' : 'Parque por defecto (ingesta)';
        try {
            park = await prisma.park.create({
                data: {
                    name: parkName,
                    identifier,
                    geometry: { type: 'Point', coordinates: [0, 0] },
                    organizationId,
                    updatedAt: new Date()
                },
                select: { id: true }
            });
            logger.info('Parque por defecto creado para ingesta', { organizationId, parkId: park.id, name: parkName });
            return park;
        } catch (e) {
            logger.warn('No se pudo crear parque por defecto', { organizationId, error: e instanceof Error ? e.message : String(e) });
            return null;
        }
    }

    /**
     * Obtiene o crea el vehículo por identifier en la organización (y parque por defecto si hace falta).
     * En org demo: nombre visible "Vehículo 1", "Vehículo 2", etc.; origen interno en brand (p. ej. DOBACK024).
     */
    private async getOrCreateVehicleInternal(organizationId: string, identifier: string): Promise<{ id: string; name: string }> {
        const idUpper = identifier.toUpperCase();
        const orgScopedId = `${organizationId}-${idUpper}`;
        let vehicle = await prisma.vehicle.findFirst({
            where: {
                organizationId,
                OR: [
                    { identifier: idUpper },
                    { identifier: orgScopedId },
                    { brand: idUpper }
                ]
            },
            select: { id: true, name: true }
        });
        if (vehicle) return vehicle;
        const park = await this.getOrCreateDefaultPark(organizationId);
        const isDemo = await this.isDemoOrganization(organizationId);
        const count = await prisma.vehicle.count({ where: { organizationId } });
        const displayName = isDemo ? `Vehículo ${count + 1}` : `Vehículo ${idUpper}`;
        const licensePlate = `INGEST-${idUpper}-${Date.now().toString(36)}`;
        const createData = {
            name: displayName,
            model: 'Ingesta automática',
            licensePlate,
            identifier: idUpper,
            organizationId,
            type: 'TRUCK' as const,
            status: 'ACTIVE' as const,
            active: true,
            parkId: park?.id ?? undefined,
            updatedAt: new Date(),
            ...(isDemo ? { brand: idUpper } : {})
        };
        try {
            vehicle = await prisma.vehicle.create({
                data: createData,
                select: { id: true, name: true }
            });
        } catch (e) {
            if ((e as { code?: string; meta?: { target?: string[] } })?.code === 'P2002' && (e as { meta?: { target?: { includes?: (s: string) => boolean } } })?.meta?.target?.includes?.('identifier')) {
                vehicle = await prisma.vehicle.create({
                    data: {
                        ...createData,
                        identifier: orgScopedId
                    },
                    select: { id: true, name: true }
                });
            } else {
                throw e;
            }
        }
        logger.info('Vehículo creado desde ingesta', { organizationId, identifier: idUpper, name: displayName, vehicleId: vehicle.id });
        return vehicle;
    }

    /**
     * Escanea UNA carpeta y crea jobs para MÚLTIPLES organizaciones.
     * Útil cuando los archivos están en una sola carpeta y se quieren ingestar en varias orgs.
     * @param sourceFolder - Ruta de la carpeta con los archivos
     * @param organizationIds - IDs de organizaciones destino
     * @param startDate - Fecha de inicio opcional
     */
    async scanFolderForMultipleOrgs(
        sourceFolder: string,
        organizationIds: string[],
        startDate?: string
    ): Promise<ScanResult> {
        const result: ScanResult = { filesDetected: 0, jobsCreated: 0, errors: [] };
        if (organizationIds.length === 0) return result;

        const targetFolder = sourceFolder || this.dataFolder;
        if (!fs.existsSync(targetFolder)) {
            result.errors.push(`Carpeta no encontrada: ${targetFolder}`);
            return result;
        }

        const entries = fs.readdirSync(targetFolder, { withFileTypes: true });
        const vehicleDirs = entries.filter(e => e.isDirectory());

        for (const vehicleDir of vehicleDirs) {
            const vehiclePath = path.join(targetFolder, vehicleDir.name);
            const files = this.findFilesRecursive(vehiclePath, ['.txt']);

            for (const filePath of files) {
                try {
                    const fileName = path.basename(filePath);
                    if (fileName.toUpperCase().includes('CAN_')) continue;
                    if (/^(GPS|ESTABILIDAD|ROTATIVO)_(DOBACK\d+)_(\d{8})_\d+\.txt$/i.test(fileName)) continue;
                    if (fileName.toUpperCase().includes('_AUTO.TXT') || fileName.match(/_\d+_AUTO\.txt$/i)) continue;
                    if (fileName.toLowerCase().includes('realtime')) continue;

                    result.filesDetected++;
                    const parsed = this.parseFileName(fileName);
                    if (!parsed) continue;

                    const fileHash = await this.calculateFileHash(filePath);
                    if (!prisma?.ingestionJob) continue;

                    for (const organizationId of organizationIds) {
                        const existing = await prisma.ingestionJob.findUnique({
                            where: { fileHash_organizationId: { fileHash, organizationId } }
                        });
                        if (existing && (existing.status === 'COMPLETED' || existing.status === 'PENDING' || existing.status === 'PROCESSING')) continue;

                        if (startDate) {
                            const minDate = this.parseStartDate(startDate);
                            if (!this.isOnOrAfterMinProcessingDate(parsed.date, minDate)) continue;
                        }

                        let vehicle = await prisma.vehicle.findFirst({
                            where: { identifier: parsed.vehicleId.toUpperCase(), organizationId },
                            select: { id: true }
                        });
                        if (!vehicle) vehicle = await this.getOrCreateVehicleInternal(organizationId, parsed.vehicleId.toUpperCase());

                        await prisma.ingestionJob.create({
                            data: {
                                organizationId,
                                vehicleId: vehicle.id,
                                filePath,
                                fileName,
                                fileType: parsed.type,
                                fileHash,
                                status: 'PENDING',
                                priority: this.calculatePriority(parsed.type),
                                detectedAt: new Date(),
                                updatedAt: new Date()
                            }
                        });
                        result.jobsCreated++;
                    }
                } catch (error) {
                    result.errors.push(`Error en ${path.basename(filePath)}: ${error instanceof Error ? error.message : 'Error desconocido'}`);
                }
            }
        }
        logger.info(`Scan multiorg: ${result.filesDetected} archivos, ${result.jobsCreated} jobs para ${organizationIds.length} orgs`);
        return result;
    }

    /**
     * Escanea carpeta de una organización específica
     * @param orgFolder - Ruta de la carpeta de la organización
     * @param organizationId - ID de la organización
     * @param result - Objeto de resultado para acumular estadísticas
     * @param startDate - Fecha de inicio en formato YYYY-MM-DD (opcional, si no se proporciona usa la fecha mínima por defecto)
     */
    private async scanOrganizationFolder(
        orgFolder: string,
        organizationId: string,
        result: ScanResult,
        startDate?: string
    ): Promise<void> {
        // Escanear vehículos (subcarpetas)
        const entries = fs.readdirSync(orgFolder, { withFileTypes: true });
        const vehicleDirs = entries.filter(e => e.isDirectory());

        for (const vehicleDir of vehicleDirs) {
            const vehiclePath = path.join(orgFolder, vehicleDir.name);

            // Buscar archivos .txt en la carpeta del vehículo
            const files = this.findFilesRecursive(vehiclePath, ['.txt']);

            for (const filePath of files) {
                try {
                    const fileName = path.basename(filePath);

                    // ✅ FILTRAR COMPLETAMENTE ANTES DE CUALQUIER OPERACIÓN (no se procesan):
                    // 1. Archivos CAN
                    if (fileName.toUpperCase().includes('CAN_')) {
                        continue; // Ignorar completamente, sin ningún proceso
                    }

                    // 2. Archivos con secuencia _YYYYMMDD_N.txt
                    const hasSequencePattern = /^(GPS|ESTABILIDAD|ROTATIVO)_(DOBACK\d+)_(\d{8})_\d+\.txt$/i.test(fileName);
                    if (hasSequencePattern) {
                        continue; // Ignorar completamente, sin ningún proceso
                    }

                    // 3. Archivos con formato _AUTO.txt (ej: ESTABILIDAD_DOBACK023_20250722_1_AUTO.txt)
                    if (fileName.toUpperCase().includes('_AUTO.TXT') || fileName.match(/_\d+_AUTO\.txt$/i)) {
                        continue; // Ignorar completamente, sin ningún proceso
                    }

                    // 4. Archivos realTime/REALTIME (ej: ESTABILIDAD_DOBACK022_realTime.txt)
                    if (fileName.toLowerCase().includes('realtime')) {
                        continue; // Ignorar completamente, sin ningún proceso
                    }

                    // Solo después de filtrar todos los tipos no procesables, procesar el archivo
                    result.filesDetected++;

                    // Parsear nombre del archivo
                    const parsed = this.parseFileName(fileName);

                    if (!parsed) {
                        // ✅ Solo mostrar warning si NO es un archivo que ya debería estar filtrado arriba
                        // (CAN, secuencia, AUTO, realTime ya se filtran antes de llegar aquí)
                        logger.warn(`No se pudo parsear nombre de archivo: ${fileName}`);
                        continue;
                    }

                    // Calcular hash del archivo
                    const fileHash = await this.calculateFileHash(filePath);

                    // ✅ Verificar que prisma esté disponible antes de usarlo
                    // Si Prisma no está disponible, saltar el archivo silenciosamente (se procesará en el siguiente ciclo)
                    if (!prisma || !prisma.ingestionJob) {
                        // No loggear error repetitivo - Prisma puede no estar inicializado aún
                        // El archivo se procesará en el siguiente ciclo cuando Prisma esté disponible
                        continue;
                    }

                    // Verificar si ya existe un job para este archivo
                    const existing = await prisma.ingestionJob.findUnique({
                        where: {
                            fileHash_organizationId: {
                                fileHash,
                                organizationId
                            }
                        }
                    });

                    if (existing) {
                        // Si el job está COMPLETED, ignorar completamente
                        if (existing.status === 'COMPLETED') {
                            logger.debug(`Archivo ya procesado exitosamente: ${path.basename(filePath)}`);
                            continue;
                        }
                        // Si está PENDING o PROCESSING, también ignorar (ya está en cola)
                        logger.debug(`Archivo ya en cola: ${path.basename(filePath)} (status: ${existing.status})`);
                        continue;
                    }

                    // ✅ DESACTIVADO: Filtro de fecha mínima eliminado para permitir procesar todas las fechas
                    // Si se proporciona startDate, se respeta, pero si no, se procesan todas las fechas
                    // const minDate = startDate ? this.parseStartDate(startDate) : this.minProcessingDateNumeric;
                    // const minDateLabel = startDate || this.minProcessingDateLabel;
                    //
                    // if (!this.isOnOrAfterMinProcessingDate(parsed.date, minDate)) {
                    //     logger.info('Archivo ignorado por estar antes de la fecha de inicio configurada', {
                    //         fileName,
                    //         parsedDate: this.formatParsedDate(parsed.date),
                    //         minProcessingDate: minDateLabel
                    //     });
                    //     continue;
                    // }

                    // Solo aplicar filtro si se proporciona startDate explícitamente
                    if (startDate) {
                        const minDate = this.parseStartDate(startDate);
                        if (!this.isOnOrAfterMinProcessingDate(parsed.date, minDate)) {
                            logger.info('Archivo ignorado por estar antes de la fecha de inicio especificada', {
                                fileName,
                                parsedDate: this.formatParsedDate(parsed.date),
                                minProcessingDate: startDate
                            });
                            continue;
                        }
                    }

                    // Buscar vehículo por identifier; si no existe, crear vehículo (y parque por defecto si hace falta)
                    let vehicle = await prisma.vehicle.findFirst({
                        where: {
                            identifier: parsed.vehicleId.toUpperCase(),
                            organizationId
                        },
                        select: { id: true }
                    });
                    if (!vehicle) {
                        vehicle = await this.getOrCreateVehicleInternal(organizationId, parsed.vehicleId.toUpperCase());
                    }

                    // Crear job PENDING (siempre con vehicleId)
                    await prisma.ingestionJob.create({
                        data: {
                            organizationId,
                            vehicleId: vehicle.id,
                            filePath,
                            fileName,
                            fileType: parsed.type,
                            fileHash,
                            status: 'PENDING',
                            priority: this.calculatePriority(parsed.type),
                            detectedAt: new Date(),
                            updatedAt: new Date()
                        }
                    });

                    result.jobsCreated++;
                    logger.info(`Job creado: ${fileName}`, {
                        organizationId,
                        vehicleId: vehicle.id,
                        fileType: parsed.type
                    });
                } catch (error) {
                    // ✅ Mejorar el manejo de errores para identificar problemas con prisma
                    const errorMessage = error instanceof Error ? error.message : 'Error desconocido';
                    const errStack = error instanceof Error ? error.stack : undefined;
                    const isPrismaError = errorMessage.includes('findUnique') || errorMessage.includes('prisma') || errorMessage.includes('undefined');

                    if (isPrismaError) {
                        logger.error(`Error de Prisma al procesar archivo ${filePath}`, {
                            error: errorMessage,
                            stack: errStack,
                            prismaAvailable: !!prisma,
                            prismaIngestionJobAvailable: !!(prisma && prisma.ingestionJob)
                        });
                    } else {
                        logger.error(`Error procesando archivo ${filePath}`, error);
                    }
                    result.errors.push(`Error en ${path.basename(filePath)}: ${errorMessage}`);
                }
            }
        }
    }

    /**
     * Procesa jobs PENDING
     * Agrupa archivos por vehículo y fecha para procesarlos juntos.
     * @param limit - Límite de grupos a procesar (opcional). Si no se pasa, procesa todos.
     * @param concurrency - Grupos a procesar en paralelo (1-8). Por defecto 1 (secuencial).
     */
    async processPendingJobs(limit?: number, concurrency: number = 1): Promise<ProcessResult> {
        // ✅ CRÍTICO: Verificación explícita del límite (declarar UNA SOLA VEZ al inicio)
        const hasLimit = limit !== undefined && limit !== null && limit > 0;
        const effectiveConcurrency = Math.min(Math.max(1, Math.floor(concurrency)), 8);

        // ✅ CRÍTICO: Log explícito del límite recibido + stack trace para identificar origen
        const stackTrace = new Error().stack;
        logger.info('🚀 INICIANDO processPendingJobs', {
            limitReceived: limit,
            limitType: typeof limit,
            limitIsUndefined: limit === undefined,
            limitIsNull: limit === null,
            limitValue: limit !== undefined && limit !== null ? limit : 'NO HAY LÍMITE',
            stackTrace: stackTrace?.split('\n').slice(0, 10) // Primeras 10 líneas del stack
        });

        // ✅ NUEVO: Acumulador de logs detallados para el archivo
        const detailedLogs: string[] = [];
        const addLog = (message: string, data?: unknown) => {
            const timestamp = new Date().toISOString();
            if (data) {
                detailedLogs.push(`[${timestamp}] ${message} ${JSON.stringify(data, null, 2)}`);
            } else {
                detailedLogs.push(`[${timestamp}] ${message}`);
            }
        };

        addLog('🚀 INICIANDO processPendingJobs', {
            limitReceived: limit,
            limitType: typeof limit,
            limitIsUndefined: limit === undefined,
            limitIsNull: limit === null,
            limitValue: limit !== undefined && limit !== null ? limit : 'NO HAY LÍMITE'
        });

        const result: ProcessResult = {
            jobsProcessed: 0,
            jobsCompleted: 0,
            jobsFailed: 0,
            sessionIds: [],
            errors: []
        };

        try {
            // ✅ CAMBIO: Obtener TODOS los jobs PENDING (sin límite) para poder agrupar correctamente
            // Esto evita que grupos completos queden separados entre diferentes ejecuciones
            const pendingJobs = await prisma.ingestionJob.findMany({
                where: { status: 'PENDING' },
                orderBy: [
                    { priority: 'desc' },
                    { detectedAt: 'asc' }
                ],
                // ✅ Sin límite: procesar todos los archivos disponibles de una vez
                // Esto permite encontrar todos los grupos completos
                include: {
                    Organization: true,
                    Vehicle: true
                }
            });

            logger.info(`📊 Total de jobs pendientes encontrados: ${pendingJobs.length} (TODOS los disponibles)`);
            addLog(`📊 Total de jobs pendientes encontrados: ${pendingJobs.length} (TODOS los disponibles)`);

            // ✅ hasLimit ya está declarado al inicio del método
            if (hasLimit) {
                logger.warn(`⚠️⚠️⚠️ LÍMITE ACTIVO: Se procesarán máximo ${limit} grupos ⚠️⚠️⚠️`);
                addLog(`⚠️⚠️⚠️ LÍMITE ACTIVO: Se procesarán máximo ${limit} grupos ⚠️⚠️⚠️`);
            } else {
                logger.info(`✅✅✅ SIN LÍMITE: Se procesarán TODOS los grupos encontrados ✅✅✅`);
                addLog(`✅✅✅ SIN LÍMITE: Se procesarán TODOS los grupos encontrados ✅✅✅`);
            }

            // ✅ MEJORA: Parsear nombres una sola vez y guardar resultado
            const jobsWithParsed = (pendingJobs.map(job => {
                const parsed = this.parseFileName(job.fileName);
                return { job, parsed };
            }).filter(item => {
                if (!item.parsed) {
                    // ✅ Solo mostrar warning si NO es un archivo con secuencia (que se descarta silenciosamente)
                    const hasSequencePattern = /^(GPS|ESTABILIDAD|ROTATIVO)_(DOBACK\d+)_(\d{8})_\d+\.txt$/i.test(item.job.fileName);
                    if (!hasSequencePattern) {
                        logger.warn(`No se pudo parsear nombre de archivo: ${item.job.fileName}`);
                    }
                    return false;
                }
                return true;
            }) as Array<{ job: typeof pendingJobs[0]; parsed: NonNullable<ReturnType<typeof this.parseFileName>> }>);

            // Agrupar jobs por vehículo y fecha
            const groupedJobs = new Map<string, Array<{ job: typeof pendingJobs[0]; parsed: NonNullable<ReturnType<typeof this.parseFileName>> }>>();

            for (const { job, parsed } of jobsWithParsed) {
                const groupKey = `${job.organizationId}_${parsed.vehicleId}_${parsed.date}`;
                if (!groupedJobs.has(groupKey)) {
                    groupedJobs.set(groupKey, []);
                }
                groupedJobs.get(groupKey)!.push({ job, parsed });
            }

            logger.info(`📦 Agrupados en ${groupedJobs.size} grupos (vehículo + fecha)`, {
                concurrency: effectiveConcurrency,
                parallel: effectiveConcurrency > 1
            });
            addLog(`📦 Agrupados en ${groupedJobs.size} grupos (vehículo + fecha)`, {
                concurrency: effectiveConcurrency,
                parallel: effectiveConcurrency > 1
            });

            // ✅ CRÍTICO: Si hay un límite, procesar solo los primeros N grupos
            // Si NO hay límite (undefined), procesar TODOS los grupos
            let gruposAProcesar: Array<[string, Array<{ job: typeof pendingJobs[0]; parsed: NonNullable<ReturnType<typeof this.parseFileName>> }>]>;

            // ✅ VERIFICACIÓN EXPLÍCITA DEL LÍMITE (reutilizando hasLimit ya declarado arriba)
            logger.info('🔍 VERIFICANDO LÍMITE', {
                limit,
                limitType: typeof limit,
                isUndefined: limit === undefined,
                isNull: limit === null,
                isGreaterThanZero: limit !== undefined && limit !== null ? limit > 0 : false,
                hasLimit
            });

            let gruposRaw: Array<[string, Array<{ job: (typeof pendingJobs)[0]; parsed: NonNullable<ReturnType<typeof this.parseFileName>> }>]>;
            if (hasLimit) {
                gruposRaw = Array.from(groupedJobs.entries()).slice(0, limit);
                logger.warn(`⚠️⚠️⚠️ LÍMITE APLICADO: ${gruposRaw.length} de ${groupedJobs.size} grupos (límite: ${limit}) ⚠️⚠️⚠️`);
            } else {
                gruposRaw = Array.from(groupedJobs.entries());
                logger.info(`✅✅✅ SIN LÍMITE: ${gruposRaw.length} grupos encontrados ✅✅✅`);
            }

            // Excluir grupos de orgs con regeneración en curso (evita solapamiento en tablas derivadas)
            const gruposExcluidosRegeneracion: string[] = [];
            gruposAProcesar = gruposRaw.filter(([, jobsWithParsed]) => {
                const orgId = jobsWithParsed[0].job.organizationId;
                if (isRegenerationInProgress(orgId)) {
                    gruposExcluidosRegeneracion.push(orgId);
                    return false;
                }
                return true;
            });
            if (gruposExcluidosRegeneracion.length > 0) {
                const orgsUnicas = [...new Set(gruposExcluidosRegeneracion)];
                logger.info(`⏸️ Omitiendo ${gruposExcluidosRegeneracion.length} grupos: regeneración en curso para org(s) ${orgsUnicas.join(', ')}`);
                addLog(`⏸️ Grupos omitidos por regeneración activa`, { count: gruposExcluidosRegeneracion.length, orgIds: orgsUnicas });
            }

            // ✅ MEJORA: Cachear admin users por organización para evitar queries repetidas
            const adminUsersCache = new Map<string, string>();

            // ✅ NUEVO: Resumen detallado por vehículo y fecha
            const vehicleSummaryMap = new Map<string, VehicleProcessingSummary>();

            // Objeto colector para evitar condiciones de carrera en procesamiento paralelo
            type GroupCollector = {
                result: ProcessResult;
                addLog: (msg: string, data?: unknown) => void;
                logs: string[];
                vehicleSummaryMap: Map<string, VehicleProcessingSummary>;
                completed: number;
                failed: number;
            };
            const createCollector = (): GroupCollector => {
                const logs: string[] = [];
                return {
                    result: { jobsProcessed: 0, jobsCompleted: 0, jobsFailed: 0, sessionIds: [], errors: [] },
                    logs,
                    addLog: (msg: string, data?: unknown) => {
                        const timestamp = new Date().toISOString();
                        logs.push(data ? `[${timestamp}] ${msg} ${JSON.stringify(data, null, 2)}` : `[${timestamp}] ${msg}`);
                    },
                    vehicleSummaryMap: new Map(),
                    completed: 0,
                    failed: 0
                };
            };

            const mainCollector = createCollector();
            mainCollector.result = result;
            mainCollector.addLog = addLog;
            mainCollector.logs = detailedLogs;
            mainCollector.vehicleSummaryMap = vehicleSummaryMap;

            const processGroup = async (
                groupKey: string,
                jobsWithParsed: Array<{ job: (typeof pendingJobs)[0]; parsed: NonNullable<ReturnType<typeof this.parseFileName>> }>,
                processorInstance: UnifiedFileProcessorV2,
                collector: GroupCollector
            ) => {
                // ✅ Declarar variables fuera del try para que estén disponibles en el catch
                let jobsToProcess: typeof jobsWithParsed[0]['job'][] = [];
                let jobsWithoutCAN: typeof jobsWithParsed = [];
                let firstJob: typeof jobsWithParsed[0]['job'] | null = null;
                let parsed: ReturnType<typeof this.parseFileName> | null = null;
                let vehicleId = '';
                let dateFormatted = '';
                let fileTypes = new Set<string>();

                try {
                    if (jobsWithParsed.length === 0) return;

                    const jobs = jobsWithParsed.map(item => item.job);
                    firstJob = jobs[0];
                    parsed = jobsWithParsed[0].parsed;

                    if (!parsed) {
                        logger.warn(`No se pudo parsear archivo en grupo ${groupKey}`);
                        return;
                    }

                    // ✅ NUEVO: Extraer información del vehículo y fecha para logs detallados
                    vehicleId = parsed.vehicleId;
                    dateFormatted = this.formatParsedDate(parsed.date); // YYYY-MM-DD

                    // ✅ FILTRAR ARCHIVOS CAN ANTES DE PROCESAR (no se procesan)
                    // Primero identificar y marcar jobs CAN como COMPLETED
                    const canJobs = jobsWithParsed.filter(item => item.parsed.type === 'CAN');
                    if (canJobs.length > 0) {
                        const canJobIds = canJobs.map(item => item.job.id);
                        try {
                            await prisma.ingestionJob.updateMany({
                                where: { id: { in: canJobIds } },
                                data: {
                                    status: 'COMPLETED',
                                    completedAt: new Date(),
                                    errorDetails: { skippedReason: 'CAN_FILE', updatedAt: new Date().toISOString() } as object
                                }
                            });
                            logger.debug(`Marcados ${canJobs.length} jobs CAN como COMPLETED (ignorados)`);
                        } catch (err) {
                            logger.debug(`Error actualizando jobs CAN: ${err instanceof Error ? err.message : 'Error desconocido'}`);
                        }
                    }

                    // Filtrar jobs CAN del array
                    jobsWithoutCAN = jobsWithParsed.filter(item => item.parsed.type !== 'CAN');

                    // Si después de filtrar CAN no quedan archivos, saltar este grupo
                    if (jobsWithoutCAN.length === 0) {
                        logger.debug(`Grupo ${groupKey} ignorado: solo contenía archivos CAN`);
                        return;
                    }

                    // ✅ Definir jobsToProcess después del filtro
                    jobsToProcess = jobsWithoutCAN.map(item => item.job);

                    // ✅ CRÍTICO: Verificar que TODOS los archivos obligatorios estén presentes
                    // Los 3 tipos obligatorios son: ROTATIVO, GPS, ESTABILIDAD (CAN no se utiliza)
                    const activeFileTypes = new Set(jobsWithoutCAN.map(item => item.parsed.type).filter(Boolean));

                    const hasCAN = false; // ✅ CAN siempre filtrado arriba
                    const hasEstabilidad = activeFileTypes.has('ESTABILIDAD');
                    const hasGPS = activeFileTypes.has('GPS');
                    const hasRotativo = activeFileTypes.has('ROTATIVO');

                    // ✅ REQUISITO ESTRICTO: Deben estar presentes TODOS los archivos obligatorios
                    const hasAllRequired = hasRotativo && hasGPS && hasEstabilidad;

                    if (!hasAllRequired) {
                        const missing: string[] = [];
                        if (!hasRotativo) missing.push('ROTATIVO');
                        if (!hasGPS) missing.push('GPS');
                        if (!hasEstabilidad) missing.push('ESTABILIDAD');

                        logger.warn(`❌ [${vehicleId}] [${dateFormatted}] SESIÓN RECHAZADA - Faltan archivos obligatorios: ${missing.join(', ')}. Esperando archivos completos...`, {
                            vehicleId,
                            date: dateFormatted,
                            groupKey,
                            filesInGroup: jobsWithoutCAN.map(item => item.job.fileName),
                            missingTypes: missing,
                            hasRotativo,
                            hasGPS,
                            hasEstabilidad,
                            hasCAN: false // ✅ CAN siempre filtrado
                        });
                        collector.addLog(`❌ [${vehicleId}] [${dateFormatted}] SESIÓN RECHAZADA - Faltan archivos obligatorios: ${missing.join(', ')}`, {
                            filesInGroup: jobsWithoutCAN.map(item => item.job.fileName),
                            missingTypes: missing,
                            reason: 'Archivos obligatorios faltantes'
                        });

                        // ✅ IMPORTANTE: NO procesar, mantener jobs como PENDING para próximos intentos
                        // Los jobs permanecerán en estado PENDING hasta que llegue el grupo completo
                        collector.result.errors.push(`[${vehicleId}] [${dateFormatted}] Sesión rechazada por archivos faltantes: ${missing.join(', ')}`);
                        collector.failed++;

                        // ✅ Observabilidad: registrar motivo de no-procesado en errorDetails
                        const jobIds = jobsWithoutCAN.map((item) => item.job.id);
                        await prisma.ingestionJob.updateMany({
                            where: { id: { in: jobIds } },
                            data: {
                                errorDetails: {
                                    blockedReason: 'INCOMPLETE_GROUP',
                                    missingTypes: missing,
                                    updatedAt: new Date().toISOString()
                                } as object,
                                updatedAt: new Date()
                            }
                        });

                        return; // Saltar al siguiente grupo
                    }

                    // ✅ Solo procesar si tiene todos los archivos obligatorios
                    logger.info(`✅ [${vehicleId}] [${dateFormatted}] Grupo completo y válido. Procesando ${jobsToProcess.length} archivos...`, {
                        vehicleId,
                        date: dateFormatted,
                        files: jobsToProcess.map(j => j.fileName),
                        hasRotativo,
                        hasGPS,
                        hasEstabilidad,
                        hasCAN: false // ✅ CAN siempre filtrado
                    });
                    collector.addLog(`✅ [${vehicleId}] [${dateFormatted}] Grupo completo y válido. Procesando ${jobsToProcess.length} archivos`, {
                        files: jobsToProcess.map(j => j.fileName),
                        fileTypes: Array.from(fileTypes)
                    });

                    // 📝 REGISTRAR EN HISTORIAL: Inicio de procesamiento
                    await IngestionHistoryService.logProcessOperation(
                        firstJob.organizationId,
                        vehicleId,
                        new Date(`${dateFormatted}T00:00:00.000Z`),
                        jobsToProcess.map(job => ({
                            fileName: job.fileName,
                            filePath: job.filePath,
                            type: jobsWithoutCAN.find(item => item.job.id === job.id)?.parsed.type || 'UNKNOWN',
                            size: (job as { fileSize?: number }).fileSize ?? 0
                        })),
                        [], // sessionsCreated se actualizará después
                        [], // errors se actualizarán después
                        0,  // processingTime se actualizará después
                        'PROCESSING'
                    );

                    // Marcar todos los jobs del grupo (sin CAN) como PROCESSING
                    await prisma.ingestionJob.updateMany({
                        where: {
                            id: { in: jobsToProcess.map(j => j.id) }
                        },
                        data: {
                            status: 'PROCESSING',
                            startedAt: new Date(),
                            processedBy: 'IngestionService.processPendingJobs'
                        }
                    });

                    collector.result.jobsProcessed += jobsToProcess.length;

                    // Validar todos los archivos del grupo (sin CAN)
                    for (const job of jobsToProcess) {
                        const validation = await this.validateFile(job.filePath);
                        if (!validation.valid) {
                            throw new Error(`Archivo inválido ${job.fileName}: ${validation.error}`);
                        }
                    }

                    // Obtener o crear vehículo
                    const vehicle = await this.getOrCreateVehicle(
                        parsed.vehicleId,
                        firstJob.organizationId
                    );
                    if (!vehicle) throw new Error(`No se pudo obtener/crear vehículo para ${parsed.vehicleId}`);

                    // ✅ CRÍTICO: Verificar si ya existe una sesión para este vehículo y fecha
                    // Si existe, rechazar el procesamiento para evitar sesiones duplicadas/fragmentadas
                    // Para training: procesar en sesión existente si type=TRAINING y trainingRouteId!=null
                    const existingSessionsAll = await prisma.session.findMany({
                        where: {
                            vehicleId: vehicle.id,
                            createdAt: {
                                gte: new Date(`${dateFormatted}T00:00:00.000Z`),
                                lt: new Date(`${dateFormatted}T23:59:59.999Z`)
                            }
                        },
                        select: {
                            id: true,
                            createdAt: true,
                            type: true,
                            trainingRouteId: true,
                            trainingStatus: true,
                            organizationId: true,
                            startTime: true,
                            endTime: true,
                            vehicleId: true
                        }
                    });

                    const existingTrainingSessions = existingSessionsAll.filter(
                        (s) =>
                            s.type === 'TRAINING' &&
                            s.trainingStatus &&
                            ['RUNNING', 'FINISHED', 'ERROR'].includes(s.trainingStatus) &&
                            s.trainingStatus !== 'INVALIDATED' &&
                            s.trainingStatus !== 'PROCESSED'
                    );

                    let gpsIgnitionStart: Date | null = null;
                    let gpsIgnitionEnd: Date | null = null;
                    const gpsJob = jobsWithoutCAN.find((item) => item.parsed.type === 'GPS');
                    if (gpsJob) {
                        try {
                            const gpsBuffer = fs.readFileSync(gpsJob.job.filePath);
                            const baseDate = new Date(`${dateFormatted}T12:00:00.000Z`);
                            const gpsResult = parseGPSRobust(gpsBuffer, baseDate);
                            const puntos = gpsResult?.puntos ?? [];
                            if (puntos.length > 0) {
                                gpsIgnitionStart = puntos[0].timestamp;
                                gpsIgnitionEnd = puntos[puntos.length - 1].timestamp;
                            }
                        } catch (err: unknown) {
                            logger.warn('Training: no se pudo extraer ignition window del GPS', {
                                err: (err as Error)?.message,
                                filePath: gpsJob.job.filePath
                            });
                        }
                    }

                    const toleranceMs = config.training.timeToleranceMinutes * 60 * 1000;
                    const existingTrainingSession =
                        existingTrainingSessions.find((s) => {
                            if (!s.startTime || !gpsIgnitionStart) return true;
                            return Math.abs(s.startTime.getTime() - gpsIgnitionStart.getTime()) <= toleranceMs;
                        }) ?? existingTrainingSessions[0] ?? null;
                    const existingSessionAny = existingSessionsAll[0] ?? null;
                    const isTrainingSession = existingTrainingSession != null;

                    if (isTrainingSession && existingTrainingSession!.startTime && gpsIgnitionStart) {
                        const matchDeltaSeconds = Math.abs(
                            (existingTrainingSession!.startTime.getTime() - gpsIgnitionStart.getTime()) / 1000
                        );
                        if (matchDeltaSeconds > 60) {
                            logger.warn('Training session match: clock drift detected', {
                                sessionId: existingTrainingSession!.id,
                                vehicleId,
                                date: dateFormatted,
                                matchDeltaSeconds: Math.round(matchDeltaSeconds),
                                sessionStart: existingTrainingSession!.startTime.toISOString(),
                                gpsIgnitionStart: gpsIgnitionStart.toISOString(),
                            });
                        }
                    }

                    if (isTrainingSession) {
                        const jobOrgId = firstJob.organizationId;
                        if (existingTrainingSession!.organizationId !== jobOrgId) {
                            logger.error('Org mismatch on training session', { sessionId: existingTrainingSession!.id });
                            await prisma.ingestionJob.updateMany({
                                where: { id: { in: jobsToProcess.map((j) => j.id) } },
                                data: {
                                    status: 'COMPLETED',
                                    completedAt: new Date(),
                                    sessionIds: [existingTrainingSession!.id],
                                    updatedAt: new Date(),
                                    errorDetails: {
                                        completedReason: 'TRAINING_MERGED',
                                        existingTrainingSessionId: existingTrainingSession!.id,
                                        processingNote: 'Org mismatch; marcado COMPLETED con sessionIds',
                                        updatedAt: new Date().toISOString()
                                    } as object
                                }
                            });
                            await IngestionHistoryService.logError(
                                jobOrgId,
                                vehicleId,
                                new Date(`${dateFormatted}T00:00:00.000Z`),
                                'PROCESS',
                                new Error('Training session org mismatch'),
                                { sessionId: existingTrainingSession!.id }
                            );
                            return;
                        }

                        const { alreadyHasMetrics } = await prisma.$transaction(async (tx) => {
                            const [stabilityCount, speedCount, gpsCount] = await Promise.all([
                                tx.stability_events.count({ where: { session_id: existingTrainingSession!.id } }),
                                tx.speedViolation.count({ where: { sessionId: existingTrainingSession!.id } }),
                                tx.gpsMeasurement.count({ where: { sessionId: existingTrainingSession!.id } })
                            ]);
                            const hasMetrics = stabilityCount > 0 || speedCount > 0 || gpsCount > 0;

                            if (hasMetrics && existingTrainingSession!.trainingStatus === 'FINISHED') {
                                const r = await tx.session.updateMany({
                                    where: {
                                        id: existingTrainingSession!.id,
                                        type: 'TRAINING',
                                        trainingRouteId: { not: null },
                                        trainingStatus: 'FINISHED'
                                    },
                                    data: { trainingStatus: 'PROCESSED' }
                                });
                                if (r.count === 1) {
                                    await tx.trainingAuditLog.create({
                                        data: {
                                            id: crypto.randomUUID(),
                                            action: 'SESSION_PROCESSED',
                                            actorTrainingUserId: null,
                                            sessionId: existingTrainingSession!.id,
                                            metadata: { reason: 'canary_skip' } as object,
                                            organizationId: existingTrainingSession!.organizationId
                                        }
                                    });
                                }
                            }
                            return { alreadyHasMetrics: hasMetrics };
                        });

                        if (alreadyHasMetrics) {
                            logger.warn('Training session already has metrics, skipping UploadPostProcessor', {
                                sessionId: existingTrainingSession!.id
                            });
                            await prisma.ingestionJob.updateMany({
                                where: { id: { in: jobsToProcess.map((j) => j.id) } },
                                data: {
                                    status: 'COMPLETED',
                                    completedAt: new Date(),
                                    sessionIds: [existingTrainingSession!.id],
                                    updatedAt: new Date(),
                                    errorDetails: {
                                        completedReason: 'TRAINING_MERGED',
                                        existingTrainingSessionId: existingTrainingSession!.id,
                                        processingNote: 'Sesión ya tenía métricas; heredó sessionIds',
                                        updatedAt: new Date().toISOString()
                                    } as object
                                }
                            });
                            await IngestionHistoryService.logProcessOperation(
                                jobOrgId,
                                vehicleId,
                                new Date(`${dateFormatted}T00:00:00.000Z`),
                                jobsToProcess.map((j) => ({
                                    fileName: (j as { fileName?: string }).fileName ?? j.filePath?.split(/[/\\]/).pop(),
                                    filePath: (j as { filePath?: string }).filePath,
                                    type: (j as { type?: string }).type ?? 'UNKNOWN',
                                    size: (j as { fileSize?: number }).fileSize ?? 0
                                })),
                                [existingTrainingSession!.id],
                                [],
                                0,
                                'COMPLETED'
                            );
                            return;
                        }

                        // Leer archivos para el processor
                        const archivosSubida = jobsToProcess.map((job) => {
                            const fileBuffer = fs.readFileSync(job.filePath);
                            return {
                                nombre: job.fileName,
                                buffer: fileBuffer
                            };
                        });

                        // Obtener adminUserId para el processor
                        let trainingAdminUserId = adminUsersCache.get(firstJob.organizationId);
                        if (!trainingAdminUserId) {
                            const adminUser = await prisma.user.findFirst({
                                where: { organizationId: firstJob.organizationId, role: 'ADMIN' },
                                select: { id: true }
                            });
                            if (!adminUser) throw new Error('No se encontró usuario ADMIN');
                            trainingAdminUserId = adminUser.id;
                            adminUsersCache.set(firstJob.organizationId, trainingAdminUserId);
                        }

                        try {
                            const processingResult = await processorInstance.procesarArchivos(
                                archivosSubida,
                                firstJob.organizationId,
                                trainingAdminUserId,
                                undefined,
                                existingTrainingSession!.id
                            );
                            const { UploadPostProcessor } = await import('./upload/UploadPostProcessor');
                            const trainingSessionIds = processingResult.sessionIds?.length ? processingResult.sessionIds : [existingTrainingSession!.id];
                            const postProcessResult = await UploadPostProcessor.process(trainingSessionIds);

                            // Violaciones motor avanzado + KPIs (alineado con flujo normal)
                            try {
                                const { processSessionsWithAdvancedViolations } = await import('./SpeedViolationPostProcessor');
                                await processSessionsWithAdvancedViolations(trainingSessionIds);
                            } catch (err) {
                                logger.error('SpeedViolation calculation failed for training sessions — violations will be missing', {
                                    trainingSessionIds,
                                    error: err instanceof Error ? err.message : String(err),
                                });
                            }
                            try {
                                const { AdvancedKPICalculationService } = await import('./AdvancedKPICalculationService');
                                const kpiService = new AdvancedKPICalculationService(prisma);
                                await kpiService.calculateAndStoreDailyKPIs(existingTrainingSession!.vehicleId, new Date(`${dateFormatted}T00:00:00.000Z`), firstJob.organizationId);
                            } catch (err) {
                                logger.error('KPI calculation failed for training session — KPIs will be missing', {
                                    vehicleId: existingTrainingSession!.vehicleId,
                                    date: dateFormatted,
                                    error: err instanceof Error ? err.message : String(err),
                                });
                            }

                            if (existingTrainingSession!.trainingStatus === 'FINISHED') {
                                await prisma.$transaction(async (tx) => {
                                    const r = await tx.session.updateMany({
                                        where: {
                                            id: existingTrainingSession!.id,
                                            type: 'TRAINING',
                                            trainingRouteId: { not: null },
                                            trainingStatus: 'FINISHED'
                                        },
                                        data: { trainingStatus: 'PROCESSED' }
                                    });
                                    if (r.count === 1) {
                                        await tx.trainingAuditLog.create({
                                            data: {
                                                id: crypto.randomUUID(),
                                                action: 'SESSION_PROCESSED',
                                                actorTrainingUserId: null,
                                                sessionId: existingTrainingSession!.id,
                                                metadata: { reason: 'pipeline_ok' } as object,
                                                organizationId: existingTrainingSession!.organizationId
                                            }
                                        });
                                    }
                                });
                            }
                            const sessionIdToUse = existingTrainingSession!.id;
                            const [sessionAfterPost, gpsBounds] = await Promise.all([
                                prisma.session.findUnique({
                                    where: { id: sessionIdToUse },
                                    select: { matcheddistance: true, startTime: true }
                                }),
                                prisma.gpsMeasurement.aggregate({
                                    where: { sessionId: sessionIdToUse },
                                    _min: { timestamp: true },
                                    _max: { timestamp: true }
                                })
                            ]);
                            const ignitionStart = gpsBounds._min.timestamp;
                            const ignitionEnd = gpsBounds._max.timestamp;
                            if (ignitionStart && ignitionEnd && sessionAfterPost?.startTime) {
                                const matchDeltaSeconds = Math.abs(
                                    (ignitionStart.getTime() - sessionAfterPost.startTime.getTime()) / 1000
                                );
                                await prisma.session.update({
                                    where: { id: sessionIdToUse },
                                    data: {
                                        trainingMetadata: {
                                            ignitionStartTimestamp: ignitionStart.toISOString(),
                                            ignitionEndTimestamp: ignitionEnd.toISOString(),
                                            matchDeltaSeconds
                                        }
                                    }
                                });
                            }
                            if (
                                sessionAfterPost?.matcheddistance != null &&
                                sessionAfterPost.matcheddistance < config.training.minDistanceMeters
                            ) {
                                const invR = await prisma.session.updateMany({
                                    where: {
                                        id: sessionIdToUse,
                                        type: 'TRAINING',
                                        trainingRouteId: { not: null },
                                        trainingStatus: { in: ['RUNNING', 'FINISHED', 'PROCESSED'] }
                                    },
                                    data: {
                                        trainingStatus: 'INVALIDATED',
                                        trainingInvalidatedAt: new Date(),
                                        trainingInvalidatedById: null,
                                        trainingInvalidationReason: 'AUTO_SHORT_DISTANCE'
                                    }
                                });
                                if (invR.count === 1) {
                                    await prisma.trainingAuditLog.create({
                                        data: {
                                            id: crypto.randomUUID(),
                                            action: 'SESSION_AUTO_INVALIDATED',
                                            actorTrainingUserId: null,
                                            sessionId: sessionIdToUse,
                                            metadata: { reason: 'AUTO_SHORT_DISTANCE', distanceMeters: sessionAfterPost.matcheddistance } as object,
                                            organizationId: jobOrgId
                                        }
                                    });
                                }
                            }
                            await prisma.ingestionJob.updateMany({
                                where: { id: { in: jobsToProcess.map((j) => j.id) } },
                                data: {
                                    status: 'COMPLETED',
                                    completedAt: new Date(),
                                    sessionIds: [existingTrainingSession!.id],
                                    updatedAt: new Date(),
                                    errorDetails: {
                                        completedReason: 'TRAINING_MERGED',
                                        existingTrainingSessionId: existingTrainingSession!.id,
                                        updatedAt: new Date().toISOString()
                                    } as object
                                }
                            });
                            await IngestionHistoryService.logProcessOperation(
                                jobOrgId,
                                vehicleId,
                                new Date(`${dateFormatted}T00:00:00.000Z`),
                                jobsToProcess.map((j) => ({
                                    fileName: (j as { fileName?: string }).fileName ?? j.filePath?.split(/[/\\]/).pop(),
                                    filePath: (j as { filePath?: string }).filePath,
                                    type: (j as { type?: string }).type ?? 'UNKNOWN',
                                    size: (j as { fileSize?: number }).fileSize ?? 0
                                })),
                                [existingTrainingSession!.id],
                                [],
                                postProcessResult.duration,
                                'COMPLETED'
                            );
                            return;
                        } catch (err) {
                            logger.error('UploadPostProcessor failed on training session', {
                                sessionId: existingTrainingSession!.id,
                                err: err instanceof Error ? err.message : String(err)
                            });
                            const r = await prisma.session.updateMany({
                                where: {
                                    id: existingTrainingSession!.id,
                                    type: 'TRAINING',
                                    trainingRouteId: { not: null },
                                    trainingStatus: { in: ['RUNNING', 'FINISHED', 'ERROR'] }
                                },
                                data: { trainingStatus: 'ERROR' }
                            });
                            if (r.count === 1) {
                                await prisma.trainingAuditLog.create({
                                    data: {
                                        id: crypto.randomUUID(),
                                        action: 'SESSION_ERROR',
                                        actorTrainingUserId: null,
                                        sessionId: existingTrainingSession!.id,
                                        metadata: { reason: err instanceof Error ? err.message : String(err) } as object,
                                        organizationId: existingTrainingSession!.organizationId
                                    }
                                });
                            }
                            await prisma.ingestionJob.updateMany({
                                where: { id: { in: jobsToProcess.map((j) => j.id) } },
                                data: {
                                    status: 'COMPLETED',
                                    completedAt: new Date(),
                                    sessionIds: [existingTrainingSession!.id],
                                    updatedAt: new Date(),
                                    errorDetails: {
                                        completedReason: 'TRAINING_MERGED',
                                        existingTrainingSessionId: existingTrainingSession!.id,
                                        processingNote: 'Error en post-procesamiento; heredó sessionIds',
                                        updatedAt: new Date().toISOString()
                                    } as object
                                }
                            });
                            await IngestionHistoryService.logError(
                                jobOrgId,
                                vehicleId,
                                new Date(`${dateFormatted}T00:00:00.000Z`),
                                'PROCESS',
                                err,
                                { sessionId: existingTrainingSession!.id }
                            );
                            return;
                        }
                    }

                    if (existingSessionAny) {
                        logger.warn(`🚫 [${vehicleId}] [${dateFormatted}] SESIÓN YA EXISTE - Rechazando archivos tardíos`, {
                            vehicleId,
                            date: dateFormatted,
                            existingSessionId: existingSessionAny.id,
                            existingSessionCreated: existingSessionAny.createdAt,
                            filesAttempted: jobsToProcess.map(j => j.fileName)
                        });
                        collector.addLog(`🚫 [${vehicleId}] [${dateFormatted}] SESIÓN YA EXISTE - Rechazando archivos tardíos`, {
                            existingSessionId: existingSessionAny.id,
                            filesAttempted: jobsToProcess.map(j => j.fileName)
                        });

                        // Marcar jobs (sin CAN) como COMPLETED (ya que no se pueden procesar)
                        await prisma.ingestionJob.updateMany({
                            where: {
                                id: { in: jobsToProcess.map(j => j.id) }
                            },
                            data: {
                                status: 'COMPLETED',
                                completedAt: new Date(),
                                sessionIds: [existingSessionAny.id],
                                errorDetails: {
                                    completedReason: 'DUPLICATE_SESSION',
                                    existingSessionId: existingSessionAny.id,
                                    updatedAt: new Date().toISOString()
                                } as object,
                                updatedAt: new Date()
                            }
                        });

                        // 📝 REGISTRAR EN HISTORIAL: Archivos tardíos rechazados
                        await IngestionHistoryService.logError(
                            firstJob.organizationId,
                            vehicleId,
                            new Date(`${dateFormatted}T00:00:00.000Z`),
                            'PROCESS',
                            new Error(`Sesión ya existe: ${existingSessionAny.id}`),
                            {
                                reason: 'existing_session',
                                existingSessionId: existingSessionAny.id,
                                filesRejected: jobsToProcess.map(j => j.fileName)
                            }
                        );

                        collector.result.errors.push(`[${vehicleId}] [${dateFormatted}] Archivos tardíos rechazados - sesión ya existe: ${existingSessionAny.id}`);
                        return; // Saltar al siguiente grupo
                    }

                    const isVehicleInTraining = (await prisma.trainingRoute.count({
                        where: { vehicleId: vehicle.id, organizationId: firstJob.organizationId },
                    })) > 0;
                    if (isVehicleInTraining) {
                        const adminUser = await prisma.user.findFirst({
                            where: { organizationId: firstJob.organizationId, role: 'ADMIN' },
                            select: { id: true }
                        });
                        if (!adminUser) throw new Error('No se encontró usuario ADMIN');
                        const dayStart = new Date(`${dateFormatted}T00:00:00.000Z`);
                        const unassignedSession = await prisma.session.create({
                            data: {
                                vehicleId: vehicle.id,
                                userId: adminUser.id,
                                organizationId: firstJob.organizationId,
                                startTime: gpsIgnitionStart ?? dayStart,
                                endTime: gpsIgnitionEnd ?? null,
                                sessionNumber: 1,
                                sequence: 1,
                                source: 'TRAINING_UNASSIGNED',
                                status: 'ACTIVE',
                                type: 'TRAINING',
                                trainingRouteId: null,
                                trainingStudentId: null,
                                trainingStatus: 'UNASSIGNED',
                                updatedAt: new Date()
                            }
                        });
                        await prisma.trainingAuditLog.create({
                            data: {
                                id: crypto.randomUUID(),
                                action: 'SESSION_UNASSIGNED',
                                actorTrainingUserId: null,
                                sessionId: unassignedSession.id,
                                metadata: { vehicleId: vehicle.id, date: dateFormatted } as object,
                                organizationId: firstJob.organizationId
                            }
                        });
                        try {
                            const archivosSubida = jobsToProcess.map((job) => {
                                const fileBuffer = fs.readFileSync(job.filePath);
                                return { nombre: job.fileName, buffer: fileBuffer };
                            });
                            const processingResult = await processorInstance.procesarArchivos(
                                archivosSubida,
                                firstJob.organizationId,
                                adminUser.id,
                                undefined,
                                unassignedSession.id
                            );
                            const { UploadPostProcessor } = await import('./upload/UploadPostProcessor');
                            await UploadPostProcessor.process([unassignedSession.id]);

                            // Violaciones motor avanzado + KPIs (alineado con flujo normal)
                            try {
                                const { processSessionsWithAdvancedViolations } = await import('./SpeedViolationPostProcessor');
                                await processSessionsWithAdvancedViolations([unassignedSession.id]);
                            } catch (err) {
                                logger.error('SpeedViolation calculation failed for unassigned session — violations will be missing', {
                                    sessionId: unassignedSession.id,
                                    error: err instanceof Error ? err.message : String(err),
                                });
                            }
                            try {
                                const { AdvancedKPICalculationService } = await import('./AdvancedKPICalculationService');
                                const kpiService = new AdvancedKPICalculationService(prisma);
                                await kpiService.calculateAndStoreDailyKPIs(vehicle.id, new Date(`${dateFormatted}T00:00:00.000Z`), firstJob.organizationId);
                            } catch (err) {
                                logger.error('KPI calculation failed for unassigned session — KPIs will be missing', {
                                    vehicleId: vehicle.id,
                                    date: dateFormatted,
                                    error: err instanceof Error ? err.message : String(err),
                                });
                            }

                            await prisma.ingestionJob.updateMany({
                                where: { id: { in: jobsToProcess.map((j) => j.id) } },
                                data: {
                                    status: 'COMPLETED',
                                    completedAt: new Date(),
                                    sessionIds: [unassignedSession.id],
                                    updatedAt: new Date(),
                                    errorDetails: {
                                        completedReason: 'PROCESSED_OK',
                                        processingNote: 'TRAINING unassigned procesado correctamente',
                                        updatedAt: new Date().toISOString()
                                    } as object
                                }
                            });
                            await IngestionHistoryService.logProcessOperation(
                                firstJob.organizationId,
                                vehicleId,
                                new Date(`${dateFormatted}T00:00:00.000Z`),
                                jobsToProcess.map((j) => ({
                                    fileName: (j as { fileName?: string }).fileName ?? j.filePath?.split(/[/\\]/).pop(),
                                    filePath: (j as { filePath?: string }).filePath,
                                    type: (j as { type?: string }).type ?? 'UNKNOWN',
                                    size: (j as { fileSize?: number }).fileSize ?? 0
                                })),
                                [unassignedSession.id],
                                [],
                                0,
                                'COMPLETED'
                            );
                            return;
                        } catch (err) {
                            logger.error('UploadPostProcessor failed on UNASSIGNED training session', {
                                sessionId: unassignedSession.id,
                                err: err instanceof Error ? err.message : String(err)
                            });
                            await prisma.session.updateMany({
                                where: { id: unassignedSession.id },
                                data: { trainingStatus: 'ERROR' }
                            });
                            await IngestionHistoryService.logError(
                                firstJob.organizationId,
                                vehicleId,
                                new Date(`${dateFormatted}T00:00:00.000Z`),
                                'PROCESS',
                                err,
                                { sessionId: unassignedSession.id }
                            );
                            throw err;
                        }
                    }

                    // Actualizar todos los jobs (sin CAN) con vehicleId si no tenían
                    await prisma.ingestionJob.updateMany({
                        where: {
                            id: { in: jobsToProcess.map(j => j.id) },
                            vehicleId: null
                        },
                        data: { vehicleId: vehicle.id }
                    });

                    // Leer todos los archivos del grupo (sin CAN)
                    const archivosSubida = jobsToProcess.map(job => {
                        const fileBuffer = fs.readFileSync(job.filePath);
                        return {
                            nombre: job.fileName,
                            buffer: fileBuffer
                        };
                    });

                    logger.info(`📦 [${vehicleId}] [${dateFormatted}] Procesando ${archivosSubida.length} archivos...`, {
                        vehicleId,
                        date: dateFormatted,
                        files: archivosSubida.map(a => a.nombre)
                    });
                    collector.addLog(`📦 [${vehicleId}] [${dateFormatted}] Procesando ${archivosSubida.length} archivos`, {
                        files: archivosSubida.map(a => a.nombre)
                    });

                    // ✅ MEJORA: Obtener usuario ADMIN desde cache (evitar queries repetidas)
                    let adminUserId = adminUsersCache.get(firstJob.organizationId);
                    if (!adminUserId) {
                        const adminUser = await prisma.user.findFirst({
                            where: {
                                organizationId: firstJob.organizationId,
                                role: 'ADMIN'
                            },
                            select: { id: true }
                        });

                        if (!adminUser) {
                            throw new Error('No se encontró usuario ADMIN para la organización');
                        }
                        adminUserId = adminUser.id;
                        adminUsersCache.set(firstJob.organizationId, adminUserId);
                    }

                    // Procesar todos los archivos del grupo juntos (usa instancia dedicada en paralelo)
                    const processingResult = await processorInstance.procesarArchivos(
                        archivosSubida,
                        firstJob.organizationId,
                        adminUserId
                    );

                    // ✅ NUEVO: Capturar información detallada del procesamiento
                    collector.addLog(`📊 [${vehicleId}] [${dateFormatted}] Estadísticas de procesamiento:`, {
                        archivos_procesados: archivosSubida.length,
                        sesiones_creadas: processingResult.sesionesCreadas,
                        sesiones_rechazadas: processingResult.sesionesRechazadasPorFiltro,
                        estadisticas: processingResult.estadisticas,
                        metricas: processingResult.metrics,
                        problemas: processingResult.problemas?.length || 0,
                        warnings: processingResult.warnings?.length || 0,
                        errores_durante_procesamiento: processingResult.problemas?.filter((p) => (p as ProblemDetail).tipo === 'ERROR')?.length || 0
                    });

                    // ✅ NUEVO: Información detallada de parsing por archivo
                    if (processingResult.sessionDetails && processingResult.sessionDetails.length > 0) {
                        for (const sessionDetail of processingResult.sessionDetails) {
                            collector.addLog(`  📋 Sesión ${sessionDetail.sessionNumber} (${sessionDetail.sessionId?.substring(0, 8)}...):`, {
                                estado: sessionDetail.status,
                                razon: sessionDetail.reason,
                                duracion: sessionDetail.durationFormatted,
                                mediciones_totales: sessionDetail.measurements,
                                gps: sessionDetail.gps ? {
                                    archivo: sessionDetail.gps.fileName,
                                    mediciones: sessionDetail.gps.measurements,
                                    duracion: sessionDetail.gps.durationFormatted,
                                    // ✅ NUEVO: Estadísticas detalladas de GPS parsing (si están disponibles)
                                    estadisticas_parsing: (sessionDetail.gps as { parsingStats?: unknown })?.parsingStats ?? null
                                } : null,
                                estabilidad: sessionDetail.estabilidad ? {
                                    archivo: sessionDetail.estabilidad.fileName,
                                    mediciones: sessionDetail.estabilidad.measurements,
                                    duracion: sessionDetail.estabilidad.durationFormatted
                                } : null,
                                rotativo: sessionDetail.rotativo ? {
                                    archivo: sessionDetail.rotativo.fileName,
                                    mediciones: sessionDetail.rotativo.measurements,
                                    duracion: sessionDetail.rotativo.durationFormatted
                                } : null,
                                gps_inferido: (sessionDetail as { gpsInferred?: boolean }).gpsInferred,
                                notas_inferencia: (sessionDetail as { gpsInferenceNotes?: string[] }).gpsInferenceNotes,
                                continuidad_aplicada: (sessionDetail as { continuityApplied?: boolean }).continuityApplied,
                                segundos_continuidad: (sessionDetail as { continuitySeconds?: number }).continuitySeconds,
                                notas_continuidad: (sessionDetail as { continuityNotes?: string[] }).continuityNotes
                            });
                        }
                    }

                    // ✅ NUEVO: Detalle de sesiones rechazadas con razones específicas
                    if ((processingResult.sesionesRechazadasPorFiltro ?? 0) > 0) {
                        const rejectedDetails = processingResult.problemas?.filter((p) => (p as ProblemDetail).tipo === 'RECHAZADA_FILTRO_AUTOMATICO') || [];

                        // ✅ MEJORA: Si hay sesiones rechazadas pero no están en problemas, buscar en sessionDetails
                        let rejectedSessionsFromDetails: SessionDetail[] = [];
                        if (rejectedDetails.length === 0 && processingResult.sessionDetails) {
                            // Buscar sesiones con estado "OMITIDA" o que no tengan sessionId
                            rejectedSessionsFromDetails = processingResult.sessionDetails.filter((s) =>
                                s.status === 'OMITIDA' || !s.sessionId || s.reason?.includes('Filtro automático')
                            );
                        }

                        const totalRejected = rejectedDetails.length > 0 ? rejectedDetails.length : processingResult.sesionesRechazadasPorFiltro;

                        collector.addLog(`  ⚠️ Sesiones rechazadas por filtro automático (${totalRejected}):`, {
                            total_rechazadas: totalRejected,
                            contador_sistema: processingResult.sesionesRechazadasPorFiltro,
                            detalles_encontrados: rejectedDetails.length,
                            detalles: rejectedDetails.length > 0 ? rejectedDetails.map((s) => {
                                const d = s as ProblemDetail;
                                return { sesion: d.archivo || d.descripcion || 'Sesión desconocida', razon: d.error || d.descripcion || 'Razón no especificada', tipo: d.tipo };
                            }) : rejectedSessionsFromDetails.map((s) => ({
                                sesion: `Sesión ${s.sessionNumber || 'desconocida'}`,
                                razon: s.reason || 'Filtro automático aplicado',
                                tipo: 'RECHAZADA_FILTRO_AUTOMATICO',
                                duracion: s.durationFormatted || 'N/A'
                            })),
                            razones_agrupadas: rejectedDetails.length > 0 ? rejectedDetails.reduce((acc: Record<string, number>, s) => {
                                const d = s as ProblemDetail;
                                const razon = d.error || d.descripcion || 'Desconocido';
                                acc[razon] = (acc[razon] || 0) + 1;
                                return acc;
                            }, {}) : {},
                            // ✅ NUEVO: Resumen de razones más comunes
                            razon_mas_comun: rejectedDetails.length > 0 ? Object.entries(
                                rejectedDetails.reduce((acc: Record<string, number>, s) => {
                                    const d = s as ProblemDetail;
                                    const razon = d.error || d.descripcion || 'Desconocido';
                                    acc[razon] = (acc[razon] || 0) + 1;
                                    return acc;
                                }, {})
                            ).sort((a, b) => b[1] - a[1])[0] || null : null,
                            nota: rejectedDetails.length === 0 ? 'Las sesiones rechazadas fueron contadas pero no se encontraron detalles específicos en el array de problemas. Revisar sessionDetails para más información.' : null
                        });
                    }

                    // ✅ NUEVO: Detalle de sesiones inválidas con razones específicas
                    const invalidDetails = processingResult.problemas?.filter((p) => (p as ProblemDetail).tipo === 'INVALIDA_ESTRUCTURA') || [];

                    // ✅ MEJORA: También buscar sesiones omitidas en sessionDetails
                    let invalidSessionsFromDetails: SessionDetail[] = [];
                    if (processingResult.sessionDetails) {
                        invalidSessionsFromDetails = processingResult.sessionDetails.filter((s) =>
                            s.status === 'OMITIDA' && s.reason && !s.reason.includes('Filtro automático')
                        );
                    }

                    const totalInvalid = invalidDetails.length > 0 ? invalidDetails.length : invalidSessionsFromDetails.length;

                    if (totalInvalid > 0) {
                        collector.addLog(`  ❌ Sesiones inválidas por estructura (${totalInvalid}):`, {
                            total_invalidas: totalInvalid,
                            detalles_encontrados: invalidDetails.length,
                            detalles: invalidDetails.length > 0 ? invalidDetails.map((s) => {
                                const d = s as ProblemDetail;
                                return { sesion: d.archivo || d.descripcion || 'Sesión desconocida', razon: d.error || d.descripcion || 'Razón no especificada', tipo: d.tipo };
                            }) : invalidSessionsFromDetails.map((s) => ({
                                sesion: `Sesión ${s.sessionNumber || 'desconocida'}`,
                                razon: s.reason || 'Sesión inválida',
                                tipo: 'INVALIDA_ESTRUCTURA',
                                duracion: s.durationFormatted || 'N/A',
                                mediciones: s.measurements || 0
                            })),
                            razones_agrupadas: invalidDetails.length > 0 ? invalidDetails.reduce((acc: Record<string, number>, s) => {
                                const d = s as ProblemDetail;
                                const razon = d.error || d.descripcion || 'Desconocido';
                                acc[razon] = (acc[razon] || 0) + 1;
                                return acc;
                            }, {}) : {},
                            // ✅ NUEVO: Resumen de razones más comunes
                            razon_mas_comun: invalidDetails.length > 0 ? Object.entries(
                                invalidDetails.reduce((acc: Record<string, number>, s) => {
                                    const d = s as ProblemDetail;
                                    const razon = d.error || d.descripcion || 'Desconocido';
                                    acc[razon] = (acc[razon] || 0) + 1;
                                    return acc;
                                }, {})
                            ).sort((a, b) => b[1] - a[1])[0] || null : null
                        });
                    }

                    // ✅ NUEVO: Resumen de todos los problemas
                    if (processingResult.problemas && processingResult.problemas.length > 0) {
                        const problemasPorTipo = processingResult.problemas.reduce((acc: Record<string, number>, p) => {
                            const d = p as ProblemDetail;
                            const tipo = d.tipo || 'DESCONOCIDO';
                            acc[tipo] = (acc[tipo] || 0) + 1;
                            return acc;
                        }, {});

                        collector.addLog(`  📋 Resumen de problemas encontrados (${processingResult.problemas.length} total):`, {
                            problemas_por_tipo: problemasPorTipo,
                            total_problemas: processingResult.problemas.length,
                            primeros_10_problemas: processingResult.problemas.slice(0, 10).map(p => {
                                const d = p as ProblemDetail;
                                return { archivo: d.archivo, error: d.error, tipo: d.tipo };
                            })
                        });
                    }

                    // ✅ NUEVO: Warnings del procesamiento
                    if (processingResult.warnings && processingResult.warnings.length > 0) {
                        collector.addLog(`  ⚠️ Advertencias del procesamiento (${processingResult.warnings.length}):`, {
                            warnings: processingResult.warnings
                        });
                    }

                    // ✅ NUEVO: Información detallada de estadísticas de parsing
                    if (processingResult.estadisticas) {
                        const stats = processingResult.estadisticas;
                        const totalGPS = stats.gpsValido + stats.gpsSinSenal;
                        const porcentajeGPSValido = totalGPS > 0 ? ((stats.gpsValido / totalGPS) * 100).toFixed(2) : '0.00';
                        const puntosDescartados = stats.gpsSinSenal || 0;

                        collector.addLog(`  📊 Estadísticas detalladas de parsing:`, {
                            gps: {
                                total_procesado: totalGPS,
                                puntos_validos: stats.gpsValido,
                                puntos_sin_senal: stats.gpsSinSenal,
                                puntos_interpolados: stats.gpsInterpolado || 0,
                                porcentaje_valido: `${porcentajeGPSValido}%`,
                                puntos_descartados: puntosDescartados,
                                razones_descarte: puntosDescartados > 0 ? [
                                    'Coordenadas inválidas (0,0)',
                                    'Fuera de rango geográfico (España: 36-44°N, -10 a 5°E)',
                                    'Saltos GPS > 1km (físicamente imposibles)',
                                    'Satélites < 4 (señal GPS débil)',
                                    'Timestamps corruptos o inválidos',
                                    'Velocidades > 200 km/h (datos de inicialización)'
                                ] : []
                            },
                            estabilidad: {
                                mediciones_validas: stats.estabilidadValida || 0
                            },
                            rotativo: {
                                mediciones_validas: stats.rotativoValido || 0
                            },
                            total_mediciones: stats.totalMediciones || 0
                        });

                        // ✅ NUEVO: Alertar si hay muchos GPS descartados con detalles
                        if (puntosDescartados > 500) {
                            const porcentajeDescartado = totalGPS > 0 ? ((puntosDescartados / totalGPS) * 100).toFixed(2) : '0.00';
                            collector.addLog(`  ⚠️ ALERTA CRÍTICA: Se descartaron ${puntosDescartados} puntos GPS (${porcentajeDescartado}% del total)`, {
                                total_procesado: totalGPS,
                                puntos_descartados: puntosDescartados,
                                puntos_validos: stats.gpsValido,
                                porcentaje_valido: `${porcentajeGPSValido}%`,
                                razones_posibles: [
                                    'Coordenadas inválidas (0,0) - GPS sin señal',
                                    'Fuera de rango geográfico (España: 36-44°N, -10 a 5°E)',
                                    'Saltos GPS > 1km - Posible corrupción de datos',
                                    'Satélites < 4 - Señal GPS débil o bloqueada',
                                    'Timestamps corruptos - Problema de sincronización',
                                    'Velocidades > 200 km/h - Datos de inicialización del sistema'
                                ],
                                recomendacion: 'Revisar calidad de señal GPS del vehículo y estado del hardware',
                                impacto: 'Esto puede afectar la precisión de la geolocalización de eventos de estabilidad'
                            });
                        } else if (puntosDescartados > 100) {
                            const porcentajeDescartado = totalGPS > 0 ? ((puntosDescartados / totalGPS) * 100).toFixed(2) : '0.00';
                            collector.addLog(`  ⚠️ ADVERTENCIA: Se descartaron ${puntosDescartados} puntos GPS (${porcentajeDescartado}% del total)`, {
                                total_procesado: totalGPS,
                                puntos_descartados: puntosDescartados,
                                puntos_validos: stats.gpsValido,
                                porcentaje_valido: `${porcentajeGPSValido}%`
                            });
                        }
                    }

                    // Actualizar todos los jobs del grupo (sin CAN) como COMPLETED
                    await prisma.ingestionJob.updateMany({
                        where: {
                            id: { in: jobsToProcess.map(j => j.id) }
                        },
                        data: {
                            status: 'COMPLETED',
                            completedAt: new Date(),
                            sessionIds: processingResult.sessionIds,
                            errorDetails: Prisma.JsonNull, // Limpiar motivo previo; procesamiento exitoso
                            errorMessage: null
                        }
                    });

                    collector.result.jobsCompleted += jobsToProcess.length;
                    collector.result.sessionIds.push(...processingResult.sessionIds);
                    collector.completed++;

                    // 📝 REGISTRAR EN HISTORIAL: Procesamiento completado exitosamente
                    const processingStartTime = new Date(); // Esto debería ser el tiempo real de inicio
                    await IngestionHistoryService.logProcessOperation(
                        firstJob.organizationId,
                        vehicleId,
                        new Date(`${dateFormatted}T00:00:00.000Z`),
                        jobsToProcess.map(job => ({
                            fileName: job.fileName,
                            filePath: job.filePath,
                            type: jobsWithoutCAN.find(item => item.job.id === job.id)?.parsed.type || 'UNKNOWN',
                            size: (job as { fileSize?: number }).fileSize ?? 0
                        })),
                        processingResult.sessionIds,
                        [], // No hay errores en caso exitoso
                        Date.now() - processingStartTime.getTime(),
                        'COMPLETED'
                    );

                    // ✅ CRÍTICO: Ejecutar post-procesamiento (generar eventos y segmentos)
                    if (processingResult.sessionIds && processingResult.sessionIds.length > 0) {
                        try {
                            logger.info(`🔄 [${vehicleId}] [${dateFormatted}] Iniciando post-procesamiento para ${processingResult.sessionIds.length} sesiones...`, {
                                vehicleId,
                                date: dateFormatted,
                                sessionIds: processingResult.sessionIds
                            });
                            collector.addLog(`🔄 [${vehicleId}] [${dateFormatted}] Iniciando post-procesamiento para ${processingResult.sessionIds.length} sesiones...`);

                            const { UploadPostProcessor } = await import('./upload/UploadPostProcessor');
                            let postProcessResult: Awaited<ReturnType<typeof UploadPostProcessor.process>>;
                            try {
                                postProcessResult = await UploadPostProcessor.process(processingResult.sessionIds);
                            } catch (firstError) {
                                logger.warn(`⚠️ [${vehicleId}] [${dateFormatted}] Post-proceso falló, reintentando una vez...`, { error: firstError?.message });
                                collector.addLog(`⚠️ [${vehicleId}] [${dateFormatted}] Post-proceso falló, reintentando una vez...`);
                                postProcessResult = await UploadPostProcessor.process(processingResult.sessionIds);
                            }

                            // ✅ Violaciones motor avanzado (siempre, nunca básicas)
                            try {
                                const { processSessionsWithAdvancedViolations } = await import('./SpeedViolationPostProcessor');
                                const violResult = await processSessionsWithAdvancedViolations(processingResult.sessionIds);
                                if (violResult.totalViolations > 0) {
                                    logger.info(`✅ [${vehicleId}] [${dateFormatted}] Violaciones motor avanzado: ${violResult.totalViolations} en ${violResult.sessionsWithViolations} sesiones`);
                                    collector.addLog(`✅ [${vehicleId}] [${dateFormatted}] Violaciones motor avanzado: ${violResult.totalViolations}`);
                                }
                                if (violResult.errors.length > 0) {
                                    logger.warn(`⚠️ [${vehicleId}] [${dateFormatted}] Errores en violaciones avanzadas:`, violResult.errors);
                                }
                            } catch (violError) {
                                logger.warn(`⚠️ [${vehicleId}] [${dateFormatted}] Error en violaciones motor avanzado (no bloqueante):`, violError?.message);
                                collector.addLog(`⚠️ [${vehicleId}] [${dateFormatted}] Violaciones avanzadas omitidas: ${violError?.message}`);
                            }

                            // ✅ Recalcular AdvancedVehicleKPI para vehículo+fecha afectados
                            try {
                                const { AdvancedKPICalculationService } = await import('./AdvancedKPICalculationService');
                                const kpiService = new AdvancedKPICalculationService(prisma);
                                const sessionDate = new Date(`${dateFormatted}T00:00:00.000Z`);
                                await kpiService.calculateAndStoreDailyKPIs(vehicle.id, sessionDate, firstJob.organizationId);
                                logger.info(`✅ [${vehicleId}] [${dateFormatted}] KPIs avanzados recalculados`);
                                collector.addLog(`✅ [${vehicleId}] [${dateFormatted}] KPIs avanzados recalculados`);
                            } catch (kpiError) {
                                logger.warn(`⚠️ [${vehicleId}] [${dateFormatted}] Error recalculando KPIs (no bloqueante):`, kpiError?.message);
                                collector.addLog(`⚠️ [${vehicleId}] [${dateFormatted}] KPIs omitidos: ${kpiError?.message}`);
                            }

                            // ✅ NUEVO: Obtener información detallada de eventos por sesión
                            const sessionDetails: Array<{
                                sessionId: string;
                                stabilityEvents: {
                                    total: number;
                                    grave: number;
                                    moderada: number;
                                    leve: number;
                                };
                                speedEvents?: number;
                                segments: number;
                            }> = [];

                            for (const sessionId of processingResult.sessionIds) {
                                try {
                                    // Eventos de estabilidad
                                    const stabilityEvents = await prisma.$queryRaw<Array<{
                                        severity: string;
                                        count: bigint;
                                    }>>`
                                        SELECT severity, COUNT(*)::bigint as count
                                        FROM stability_events
                                        WHERE session_id = ${sessionId}
                                        GROUP BY severity
                                    `;

                                    const eventCounts = {
                                        total: 0,
                                        grave: 0,
                                        moderada: 0,
                                        leve: 0
                                    };

                                    for (const evt of stabilityEvents) {
                                        const count = Number(evt.count);
                                        eventCounts.total += count;
                                        if (evt.severity === 'GRAVE') eventCounts.grave += count;
                                        else if (evt.severity === 'MODERADA') eventCounts.moderada += count;
                                        else if (evt.severity === 'LEVE') eventCounts.leve += count;
                                    }

                                    // Segmentos operacionales
                                    // ✅ CORRECCIÓN: Verificar que el modelo esté disponible antes de usarlo
                                    let segmentsCount = 0;
                                    try {
                                        if (prisma.operationalStateSegment) {
                                            segmentsCount = await prisma.operationalStateSegment.count({
                                                where: { sessionId }
                                            });
                                        } else {
                                            // Fallback a $queryRaw
                                            const result = await prisma.$queryRaw<Array<{ count: bigint }>>`
                                                SELECT COUNT(*)::bigint as count
                                                FROM operational_state_segments
                                                WHERE "sessionId" = ${sessionId}
                                            `;
                                            segmentsCount = Number(result[0]?.count || 0);
                                        }
                                    } catch (segError) {
                                        logger.debug(`Error obteniendo conteo de segmentos para sesión ${sessionId}:`, segError?.message);
                                        segmentsCount = 0;
                                    }

                                    sessionDetails.push({
                                        sessionId,
                                        stabilityEvents: eventCounts,
                                        segments: segmentsCount
                                    });

                                    collector.addLog(`  📊 Sesión ${sessionId}:`, {
                                        eventos_estabilidad: eventCounts,
                                        segmentos_operacionales: segmentsCount
                                    });
                                } catch (detailError) {
                                    logger.warn(`⚠️ Error obteniendo detalles de sesión ${sessionId}:`, detailError);
                                    collector.addLog(`  ⚠️ Error obteniendo detalles de sesión ${sessionId}: ${detailError.message}`);
                                }
                            }

                            logger.info(`✅ [${vehicleId}] [${dateFormatted}] Post-procesamiento completado: ${postProcessResult.eventsGenerated} eventos, ${postProcessResult.segmentsGenerated} segmentos`, {
                                vehicleId,
                                date: dateFormatted,
                                eventsGenerated: postProcessResult.eventsGenerated,
                                segmentsGenerated: postProcessResult.segmentsGenerated,
                                duration: postProcessResult.duration,
                                sessionDetails
                            });
                            collector.addLog(`✅ [${vehicleId}] [${dateFormatted}] Post-procesamiento completado: ${postProcessResult.eventsGenerated} eventos, ${postProcessResult.segmentsGenerated} segmentos`, {
                                eventsGenerated: postProcessResult.eventsGenerated,
                                segmentsGenerated: postProcessResult.segmentsGenerated,
                                duration: postProcessResult.duration,
                                sessionDetails
                            });
                        } catch (postProcessError) {
                            logger.error(`❌ [${vehicleId}] [${dateFormatted}] Error en post-procesamiento:`, {
                                error: postProcessError.message,
                                stack: postProcessError.stack,
                                name: postProcessError.name,
                                sessionIds: processingResult.sessionIds
                            });
                            collector.addLog(`❌ [${vehicleId}] [${dateFormatted}] ERROR EN POST-PROCESAMIENTO:`, {
                                error_message: postProcessError.message,
                                error_name: postProcessError.name,
                                error_stack: postProcessError.stack || 'No stack trace disponible',
                                session_ids_afectadas: processingResult.sessionIds,
                                timestamp: new Date().toISOString(),
                                impacto: 'Los eventos y segmentos operacionales NO se generaron para estas sesiones'
                            });
                            // Continuar aunque falle el post-procesamiento (no bloquear el flujo)
                        }
                    }

                    // ✅ NUEVO: Actualizar resumen por vehículo
                    const sessionsCreated = processingResult.sesionesCreadas || processingResult.sessionIds.length;
                    const sessionsRejected = processingResult.sesionesRechazadasPorFiltro || 0;
                    const sessionsOmitted = processingResult.sesionesOmitidas || 0;  // ✅ NUEVO: Sesiones omitidas (duplicados)

                    // ✅ NUEVO: Capturar razones de descarte de sesiones
                    const rejectedSessionsDetails = processingResult.problemas?.filter(p => (p as ProblemDetail).tipo === 'RECHAZADA_FILTRO_AUTOMATICO') || [];
                    const invalidSessionsDetails = processingResult.problemas?.filter(p => (p as ProblemDetail).tipo === 'INVALIDA_ESTRUCTURA') || [];

                    // ✅ NUEVO: Capturar sesiones omitidas desde sessionDetails
                    const omittedSessionsFromDetails = processingResult.sessionDetails?.filter((s) =>
                        s.status === 'OMITIDA' || (!s.sessionId && s.reason?.includes('ya existe'))
                    ) || [];

                    if (rejectedSessionsDetails.length > 0 || invalidSessionsDetails.length > 0) {
                        collector.addLog(`  ⚠️ Sesiones descartadas:`, {
                            rechazadas_por_filtro: rejectedSessionsDetails.map(s => {
                                const d = s as ProblemDetail;
                                return { sesion: d.archivo, razon: d.error };
                            }),
                            invalidas_estructura: invalidSessionsDetails.map(s => {
                                const d = s as ProblemDetail;
                                return { sesion: d.archivo, razon: d.error };
                            })
                        });
                    }

                    // ✅ NUEVO: Log de sesiones omitidas
                    if (sessionsOmitted > 0 || omittedSessionsFromDetails.length > 0) {
                        const totalOmitted = sessionsOmitted || omittedSessionsFromDetails.length;
                        collector.addLog(`  ⏭️ Sesiones omitidas (duplicados): ${totalOmitted}`, {
                            total_omitidas: totalOmitted,
                            contador_sistema: sessionsOmitted,
                            detalles: omittedSessionsFromDetails.map((s) => ({
                                sesion: `Sesión ${s.sessionNumber || 'desconocida'}`,
                                razon: s.reason || 'Sesión ya existe',
                                sessionId_existente: s.sessionId || 'N/A'
                            }))
                        });
                    }

                    // ✅ Definir summaryKey antes de usarlo (incluye org para resumen por organización)
                    const summaryKey = `${firstJob.organizationId || 'unknown'}_${vehicleId}_${parsed.date}`;

                    if (!collector.vehicleSummaryMap.has(summaryKey)) {
                        collector.vehicleSummaryMap.set(summaryKey, {
                            vehicleId,
                            vehicleName: vehicle?.name,
                            organizationId: firstJob.organizationId,
                            date: parsed.date,
                            filesProcessed: 0,
                            sessionsCreated: 0,
                            sessionsRejected: 0,
                            sessionsOmitted: 0,  // ✅ NUEVO
                            sessionsFailed: 0,
                            sessionIds: [],
                            errors: []
                        });
                    }
                    const summary = collector.vehicleSummaryMap.get(summaryKey)!;
                    summary.filesProcessed += jobsToProcess.length;
                    summary.sessionsCreated += sessionsCreated;
                    summary.sessionsRejected += sessionsRejected;
                    summary.sessionsOmitted += sessionsOmitted;  // ✅ NUEVO
                    summary.sessionIds.push(...processingResult.sessionIds);

                    // ✅ MEJORA: Deshabilitar emails en ingesta automática (solo log)
                    // Los emails se enviarán en un resumen al final si es necesario
                    // await emailService.sendIngestionSuccess({
                    //     fileName: `${jobsToProcess.length} archivos del vehículo ${parsed.vehicleId}`,
                    //     vehicleName: vehicle?.name,
                    //     vehicleId: vehicle?.id,
                    //     sessionCount: processingResult.sesionesCreadas || processingResult.sessionIds.length,
                    //     sessionIds: processingResult.sessionIds,
                    //     processedAt: new Date()
                    // });

                    logger.info(`✅ [${vehicleId}] [${dateFormatted}] Grupo completado: ${sessionsCreated} sesiones creadas, ${sessionsRejected} sesiones rechazadas, ${sessionsOmitted} sesiones omitidas`, {
                        vehicleId,
                        date: dateFormatted,
                        filesProcessed: jobsToProcess.length,
                        sessionsCreated,
                        sessionsRejected,
                        sessionsOmitted,  // ✅ NUEVO
                        sessionIds: processingResult.sessionIds
                    });
                    collector.addLog(`✅ [${vehicleId}] [${dateFormatted}] Grupo completado`, {
                        filesProcessed: jobsToProcess.length,
                        sessionsCreated,
                        sessionsRejected,
                        sessionsOmitted,  // ✅ NUEVO
                        sessionIds: processingResult.sessionIds
                    });
                } catch (error) {
                    const errMsg = error instanceof Error ? error.message : String(error);
                    const errStack = error instanceof Error ? error.stack : undefined;
                    const errName = error instanceof Error ? error.name : 'Error';
                    // ✅ Usar jobsToProcess si está definido, sino usar jobsWithParsed original
                    const jobsForError = jobsToProcess.length > 0 ? jobsToProcess : jobsWithParsed.map(item => item.job);

                    // Marcar todos los jobs del grupo (sin CAN) como FAILED
                    collector.result.jobsFailed += jobsForError.length;
                    collector.failed++;
                    collector.result.errors.push(`Grupo ${groupKey}: ${errMsg}`);

                    // 📝 REGISTRAR EN HISTORIAL: Error en procesamiento
                    if (firstJob && vehicleId && dateFormatted) {
                        await IngestionHistoryService.logError(
                            firstJob.organizationId,
                            vehicleId,
                            new Date(`${dateFormatted}T00:00:00.000Z`),
                            'PROCESS',
                            error,
                            {
                                groupKey,
                                filesInGroup: jobsForError.map(j => j.fileName),
                                fileTypes: jobsToProcess.length > 0 ? Array.from(fileTypes) : []
                            }
                        );
                    }

                    // ✅ NUEVO: Actualizar resumen por vehículo (error)
                    if (parsed && vehicleId && firstJob) {
                        const summaryKey = `${firstJob.organizationId || 'unknown'}_${vehicleId}_${parsed.date}`;

                        if (!collector.vehicleSummaryMap.has(summaryKey)) {
                            collector.vehicleSummaryMap.set(summaryKey, {
                                vehicleId,
                                vehicleName: firstJob?.Vehicle?.name,
                                organizationId: firstJob.organizationId,
                                date: parsed.date,
                                filesProcessed: 0,
                                sessionsCreated: 0,
                                sessionsRejected: 0,
                                sessionsOmitted: 0,
                                sessionsFailed: 0,
                                sessionIds: [],
                                errors: []
                            });
                        }
                        const summary = collector.vehicleSummaryMap.get(summaryKey)!;
                        summary.filesProcessed += jobsForError.length;
                        summary.sessionsFailed += 1;
                        summary.errors.push(errMsg);
                    }

                    // Actualizar jobs como FAILED (solo si hay jobs para actualizar)
                    if (jobsForError.length > 0) {
                        await prisma.ingestionJob.updateMany({
                            where: {
                                id: { in: jobsForError.map(j => j.id) }
                            },
                            data: {
                                status: 'FAILED',
                                errorMessage: errMsg,
                                errorDetails: {
                                    stack: errStack,
                                    name: errName
                                }
                            }
                        });
                    }

                    // ✅ MEJORA: Deshabilitar emails de error en ingesta automática (solo log)
                    // Los errores se reportan en el resumen final
                    // await emailService.sendIngestionError({
                    //     fileName: `${jobsForError.length} archivos del grupo ${groupKey}`,
                    //     vehicleName: firstJob.Vehicle?.name,
                    //     vehicleId: firstJob.vehicleId || undefined,
                    //     errorMessage: error.message,
                    //     errorDetails: error,
                    //     detectedAt: firstJob.detectedAt
                    // });

                    // ✅ Verificar que las variables estén definidas antes de usarlas
                    if (vehicleId && dateFormatted) {
                        logger.error(`❌ [${vehicleId}] [${dateFormatted}] Grupo falló: ${errMsg}`, {
                            vehicleId,
                            date: dateFormatted,
                            error: errMsg,
                            stack: errStack,
                            name: errName,
                            files: jobsForError.map(j => j.fileName)
                        });
                        collector.addLog(`❌ [${vehicleId}] [${dateFormatted}] ERROR CRÍTICO: Grupo falló`, {
                            error_message: errMsg,
                            error_name: errName,
                            error_stack: errStack || 'No stack trace disponible',
                            files: jobsForError.map(j => j.fileName),
                            timestamp: new Date().toISOString()
                        });
                    } else {
                        logger.error(`❌ Grupo ${groupKey} falló: ${errMsg}`, {
                            error: errMsg,
                            stack: errStack,
                            name: errName,
                            files: jobsForError.map(j => j.fileName)
                        });
                    }
                }
            };

            // Invocar processGroup: secuencial (concurrency 1) o en paralelo
            if (effectiveConcurrency <= 1) {
                for (const [groupKey, jobsWithParsed] of gruposAProcesar) {
                    await processGroup(groupKey, jobsWithParsed, this.processor, mainCollector);
                }
            } else {
                for (let i = 0; i < gruposAProcesar.length; i += effectiveConcurrency) {
                    const batch = gruposAProcesar.slice(i, i + effectiveConcurrency);
                    const batchCollectors = batch.map(() => createCollector());
                    await Promise.all(
                        batch.map(([groupKey, jobsWithParsed], idx) =>
                            processGroup(groupKey, jobsWithParsed, new UnifiedFileProcessorV2(), batchCollectors[idx])
                        )
                    );
                    // Merge batch collectors into main
                    for (const c of batchCollectors) {
                        result.jobsProcessed += c.result.jobsProcessed;
                        result.jobsCompleted += c.result.jobsCompleted;
                        result.jobsFailed += c.result.jobsFailed;
                        result.sessionIds.push(...c.result.sessionIds);
                        result.errors.push(...c.result.errors);
                        mainCollector.completed += c.completed;
                        mainCollector.failed += c.failed;
                        detailedLogs.push(...c.logs);
                        for (const [k, v] of c.vehicleSummaryMap) {
                            const existing = vehicleSummaryMap.get(k);
                            if (existing) {
                                existing.filesProcessed += v.filesProcessed;
                                existing.sessionsCreated += v.sessionsCreated;
                                existing.sessionsRejected += v.sessionsRejected;
                                existing.sessionsOmitted += (v.sessionsOmitted || 0);
                                existing.sessionsFailed += v.sessionsFailed;
                                existing.sessionIds.push(...v.sessionIds);
                                existing.errors.push(...v.errors);
                            } else {
                                vehicleSummaryMap.set(k, { ...v });
                            }
                        }
                    }
                }
            }

            // ✅ NUEVO: Generar reporte detallado al final
            const totalSesiones = result.sessionIds.length;
            const gruposProcesados = gruposAProcesar.length;
            const gruposCompletados = mainCollector.completed; // ✅ Contador real (secuencial o merge de paralelo)
            const gruposFallidos = mainCollector.failed;

            // ✅ NUEVO: Convertir resumen por vehículo a array
            const vehicleSummary = Array.from(vehicleSummaryMap.values());
            result.vehicleSummary = vehicleSummary;

            // ✅ NUEVO: Calcular totales de sesiones rechazadas
            const totalSesionesRechazadas = vehicleSummary.reduce((sum, v) => sum + v.sessionsRejected, 0);
            const totalSesionesFallidas = vehicleSummary.reduce((sum, v) => sum + v.sessionsFailed, 0);
            const totalSesionesOmitidas = vehicleSummary.reduce((sum, v) => sum + (v.sessionsOmitted || 0), 0); // ✅ CORRECCIÓN: Calcular total de omitidas

            // ✅ NUEVO: Recoger organizaciones procesadas para el reporte
            const orgIdsProcessed = new Set<string>();
            for (const [, jobsWithParsed] of gruposAProcesar) {
                for (const { job } of jobsWithParsed) {
                    if (job.organizationId) orgIdsProcessed.add(job.organizationId);
                }
            }
            let orgNamesStr = '';
            if (orgIdsProcessed.size > 0) {
                const orgs = await prisma.organization.findMany({
                    where: { id: { in: Array.from(orgIdsProcessed) } },
                    select: { name: true }
                });
                orgNamesStr = orgs.map((o) => o.name).join(', ');
            }

            // ✅ NUEVO: Generar archivo de log detallado
            const logFileName = `ingestion_${new Date().toISOString().replace(/[:.]/g, '-').slice(0, -5)}.log`;
            const logFilePath = path.resolve(path.join(this.dataFolder, 'logs', logFileName));
            const logDir = path.dirname(logFilePath);
            if (!fs.existsSync(logDir)) {
                fs.mkdirSync(logDir, { recursive: true });
            }

            const logLines: string[] = [];
            logLines.push('='.repeat(80));
            logLines.push('📊 REPORTE DETALLADO DE INGESTA AUTOMÁTICA');
            logLines.push('='.repeat(80));
            logLines.push(`Fecha: ${new Date().toISOString()}`);
            if (orgNamesStr) {
                logLines.push(`Organizaciones procesadas: ${orgNamesStr}`);
            }
            logLines.push(`Ubicación del log detallado: ${logFilePath}`);
            logLines.push(`Ubicación del log completo del backend (Windows): ${path.join(this.dataFolder, 'logs')}`);
            logLines.push(`Ubicación del log general del backend (Windows): ${path.join(__dirname, '../../logs')}`);
            logLines.push('');
            logLines.push('ℹ️ NOTA: Este log contiene información detallada del procesamiento.');
            logLines.push('   Para ver los logs generales del backend, revisa la carpeta de logs indicada arriba.');
            logLines.push('');
            logLines.push('='.repeat(80));
            logLines.push('📋 LOGS DETALLADOS DEL PROCESAMIENTO');
            logLines.push('='.repeat(80));
            logLines.push('');
            // ✅ NUEVO: Agregar todos los logs detallados capturados durante el procesamiento
            logLines.push(...detailedLogs);
            logLines.push('');
            logLines.push('='.repeat(80));
            logLines.push('📊 RESUMEN FINAL');
            logLines.push('='.repeat(80));
            logLines.push(`Archivos procesados: ${result.jobsProcessed}`);
            logLines.push(`Archivos completados: ${result.jobsCompleted}`);
            logLines.push(`Archivos fallidos: ${result.jobsFailed}`);
            logLines.push(`Sesiones creadas: ${totalSesiones}`);
            logLines.push(`Sesiones rechazadas: ${totalSesionesRechazadas}`);
            logLines.push(`Sesiones omitidas (duplicados): ${totalSesionesOmitidas}`);  // ✅ NUEVO
            logLines.push(`Sesiones fallidas: ${totalSesionesFallidas}`);
            logLines.push(`Grupos encontrados: ${gruposProcesados}`);
            logLines.push(`Grupos completados: ${gruposCompletados}`);
            logLines.push(`Grupos fallidos: ${gruposFallidos}`);
            logLines.push('');

            // ✅ NUEVO: Resumen por organización
            const byOrg = new Map<string, VehicleProcessingSummary[]>();
            for (const summary of vehicleSummary) {
                const orgId = summary.organizationId || 'unknown';
                if (!byOrg.has(orgId)) byOrg.set(orgId, []);
                byOrg.get(orgId)!.push(summary);
            }
            if (byOrg.size > 0) {
                const orgIdToName = new Map<string, string>();
                for (const org of await prisma.organization.findMany({
                    where: { id: { in: Array.from(byOrg.keys()).filter(id => id !== 'unknown') } },
                    select: { id: true, name: true }
                })) {
                    orgIdToName.set(org.id, org.name);
                }
                logLines.push('='.repeat(80));
                logLines.push('🏢 RESUMEN POR ORGANIZACIÓN');
                logLines.push('='.repeat(80));
                for (const [orgId, summaries] of byOrg.entries()) {
                    const orgName = orgIdToName.get(orgId) || orgId;
                    const sessionsCreated = summaries.reduce((s, v) => s + v.sessionsCreated, 0);
                    const sessionsRejected = summaries.reduce((s, v) => s + v.sessionsRejected, 0);
                    const sessionsOmitted = summaries.reduce((s, v) => s + (v.sessionsOmitted || 0), 0);
                    const sessionsFailed = summaries.reduce((s, v) => s + v.sessionsFailed, 0);
                    const vehiclesCount = new Set(summaries.map(v => v.vehicleId)).size;
                    const filesProcessed = summaries.reduce((s, v) => s + v.filesProcessed, 0);
                    logLines.push('');
                    logLines.push(`🏢 ${orgName}`);
                    logLines.push(`   Vehículos: ${vehiclesCount}`);
                    logLines.push(`   Archivos procesados: ${filesProcessed}`);
                    logLines.push(`   Sesiones creadas: ${sessionsCreated}`);
                    if (sessionsRejected > 0) logLines.push(`   Sesiones rechazadas: ${sessionsRejected}`);
                    if (sessionsOmitted > 0) logLines.push(`   Sesiones omitidas (duplicados): ${sessionsOmitted}`);
                    if (sessionsFailed > 0) logLines.push(`   Sesiones fallidas: ${sessionsFailed}`);
                }
                logLines.push('');
            }

            // ✅ NUEVO: Sección de errores detallados con stack traces
            if (result.errors.length > 0) {
                logLines.push('='.repeat(80));
                logLines.push('❌ ERRORES DETALLADOS');
                logLines.push('='.repeat(80));
                result.errors.forEach((error, idx) => {
                    logLines.push(`  ${idx + 1}. ${error}`);
                });
                logLines.push('');

                // ✅ NUEVO: Buscar stack traces en los logs detallados
                const errorStacks = detailedLogs.filter(log =>
                    log.includes('error_stack') ||
                    log.includes('ERROR CRÍTICO') ||
                    log.includes('ERROR EN POST-PROCESAMIENTO')
                );
                if (errorStacks.length > 0) {
                    logLines.push('='.repeat(80));
                    logLines.push('🔍 STACK TRACES DE ERRORES');
                    logLines.push('='.repeat(80));
                    errorStacks.forEach((stackLog, idx) => {
                        logLines.push(`  Error ${idx + 1}:`);
                        // Extraer el JSON del log si existe
                        try {
                            const jsonMatch = stackLog.match(/\{[\s\S]*\}/);
                            if (jsonMatch) {
                                const errorData = JSON.parse(jsonMatch[0]);
                                logLines.push(`    Mensaje: ${errorData.error_message || errorData.error || 'N/A'}`);
                                logLines.push(`    Tipo: ${errorData.error_name || 'N/A'}`);
                                if (errorData.error_stack && errorData.error_stack !== 'No stack trace disponible') {
                                    logLines.push(`    Stack trace:`);
                                    errorData.error_stack.split('\n').forEach((line: string) => {
                                        logLines.push(`      ${line}`);
                                    });
                                }
                            } else {
                                logLines.push(`    ${stackLog}`);
                            }
                        } catch {
                            logLines.push(`    ${stackLog}`);
                        }
                        logLines.push('');
                    });
                    logLines.push('');
                }
            }
            logLines.push('='.repeat(80));
            logLines.push('📋 RESUMEN POR VEHÍCULO Y FECHA');
            logLines.push('='.repeat(80));

            // Agrupar por vehículo para mejor legibilidad
            const byVehicle = new Map<string, VehicleProcessingSummary[]>();
            for (const summary of vehicleSummary) {
                if (!byVehicle.has(summary.vehicleId)) {
                    byVehicle.set(summary.vehicleId, []);
                }
                byVehicle.get(summary.vehicleId)!.push(summary);
            }

            for (const [vehicleId, summaries] of byVehicle.entries()) {
                const vehicleName = summaries[0].vehicleName || vehicleId;
                logLines.push('');
                logLines.push(`🚚 VEHÍCULO: ${vehicleName} (${vehicleId})`);
                logLines.push('-'.repeat(80));

                let vehicleTotalFiles = 0;
                let vehicleTotalSessions = 0;
                let vehicleTotalRejected = 0;
                let vehicleTotalOmitted = 0;  // ✅ NUEVO
                let vehicleTotalFailed = 0;

                for (const summary of summaries.sort((a, b) => a.date.localeCompare(b.date))) {
                    const dateFormatted = this.formatParsedDate(summary.date);
                    vehicleTotalFiles += summary.filesProcessed;
                    vehicleTotalSessions += summary.sessionsCreated;
                    vehicleTotalRejected += summary.sessionsRejected;
                    vehicleTotalOmitted += summary.sessionsOmitted || 0;  // ✅ NUEVO
                    vehicleTotalFailed += summary.sessionsFailed;

                    logLines.push(`  📅 Fecha: ${dateFormatted}`);
                    logLines.push(`     Archivos: ${summary.filesProcessed}`);
                    logLines.push(`     Sesiones creadas: ${summary.sessionsCreated}`);
                    if (summary.sessionsRejected > 0) {
                        logLines.push(`     Sesiones rechazadas: ${summary.sessionsRejected}`);
                    }
                    if (summary.sessionsOmitted && summary.sessionsOmitted > 0) {  // ✅ NUEVO
                        logLines.push(`     Sesiones omitidas (duplicados): ${summary.sessionsOmitted}`);
                    }
                    if (summary.sessionsFailed > 0) {
                        logLines.push(`     Sesiones fallidas: ${summary.sessionsFailed}`);
                    }
                    if (summary.sessionIds.length > 0) {
                        logLines.push(`     IDs de sesiones: ${summary.sessionIds.join(', ')}`);

                        // ✅ NUEVO: Información detallada de eventos por sesión
                        logLines.push(`     Detalle de eventos por sesión:`);
                        for (const sessionId of summary.sessionIds) {
                            try {
                                // Eventos de estabilidad
                                const stabilityEvents = await prisma.$queryRaw<Array<{
                                    severity: string;
                                    count: bigint;
                                }>>`
                                    SELECT severity, COUNT(*)::bigint as count
                                    FROM stability_events
                                    WHERE session_id = ${sessionId}
                                    GROUP BY severity
                                `;

                                const eventCounts = {
                                    total: 0,
                                    grave: 0,
                                    moderada: 0,
                                    leve: 0
                                };

                                for (const evt of stabilityEvents) {
                                    const count = Number(evt.count);
                                    eventCounts.total += count;
                                    if (evt.severity === 'GRAVE') eventCounts.grave += count;
                                    else if (evt.severity === 'MODERADA') eventCounts.moderada += count;
                                    else if (evt.severity === 'LEVE') eventCounts.leve += count;
                                }

                                // Segmentos operacionales
                                // ✅ CORRECCIÓN: Verificar que el modelo esté disponible antes de usarlo
                                let segmentsCount = 0;
                                try {
                                    if (prisma.operationalStateSegment) {
                                        segmentsCount = await prisma.operationalStateSegment.count({
                                            where: { sessionId }
                                        });
                                    } else {
                                        // Fallback a $queryRaw
                                        const result = await prisma.$queryRaw<Array<{ count: bigint }>>`
                                            SELECT COUNT(*)::bigint as count
                                            FROM operational_state_segments
                                            WHERE "sessionId" = ${sessionId}
                                        `;
                                        segmentsCount = Number(result[0]?.count || 0);
                                    }
                                } catch (segError) {
                                    logger.debug(`Error obteniendo conteo de segmentos para sesión ${sessionId}:`, segError?.message);
                                    segmentsCount = 0;
                                }

                                logLines.push(`       📊 Sesión ${sessionId.substring(0, 8)}...:`);
                                logLines.push(`          - Eventos de estabilidad: ${eventCounts.total} (GRAVE: ${eventCounts.grave}, MODERADA: ${eventCounts.moderada}, LEVE: ${eventCounts.leve})`);
                                logLines.push(`          - Segmentos operacionales: ${segmentsCount}`);
                            } catch (detailError) {
                                logLines.push(`       ⚠️ Error obteniendo detalles de sesión ${sessionId.substring(0, 8)}...: ${detailError.message}`);
                            }
                        }
                    }
                    if (summary.errors.length > 0) {
                        logLines.push(`     Errores:`);
                        summary.errors.forEach(err => logLines.push(`       - ${err}`));
                    }
                    logLines.push('');
                }

                logLines.push(`  📊 TOTALES VEHÍCULO ${vehicleName}:`);
                logLines.push(`     Archivos: ${vehicleTotalFiles}`);
                logLines.push(`     Sesiones creadas: ${vehicleTotalSessions}`);
                if (vehicleTotalRejected > 0) {
                    logLines.push(`     Sesiones rechazadas: ${vehicleTotalRejected}`);
                }
                if (vehicleTotalOmitted > 0) {  // ✅ NUEVO
                    logLines.push(`     Sesiones omitidas (duplicados): ${vehicleTotalOmitted}`);
                }
                if (vehicleTotalFailed > 0) {
                    logLines.push(`     Sesiones fallidas: ${vehicleTotalFailed}`);
                }
            }

            logLines.push('');
            logLines.push('='.repeat(80));
            if (result.errors.length > 0) {
                logLines.push(`❌ ERRORES ENCONTRADOS: ${result.errors.length}`);
                logLines.push('='.repeat(80));
                result.errors.forEach((error, idx) => {
                    logLines.push(`  ${idx + 1}. ${error}`);
                });
                logLines.push('');
            }

            // ✅ NUEVO: Buscar errores detallados en los logs (solo errores reales, no campos de estadísticas)
            const errorLogs = detailedLogs.filter(log =>
                (log.includes('❌') && !log.includes('Estadísticas')) ||
                (log.includes('ERROR CRÍTICO')) ||
                (log.includes('ERROR EN POST-PROCESAMIENTO')) ||
                (log.includes('Error obteniendo') && !log.includes('errores_durante_procesamiento'))
            );
            if (errorLogs.length > 0) {
                logLines.push('='.repeat(80));
                logLines.push(`❌ ERRORES DETECTADOS EN LOGS: ${errorLogs.length}`);
                logLines.push('='.repeat(80));
                errorLogs.forEach((errorLog, idx) => {
                    logLines.push(`  ${idx + 1}. ${errorLog}`);
                });
                logLines.push('');
            }

            // ✅ NUEVO: Resumen de problemas y advertencias
            const warningLogs = detailedLogs.filter(log => log.includes('⚠️') || log.includes('ALERTA'));
            if (warningLogs.length > 0) {
                logLines.push('='.repeat(80));
                logLines.push(`⚠️ ADVERTENCIAS Y ALERTAS: ${warningLogs.length}`);
                logLines.push('='.repeat(80));
                warningLogs.forEach((warningLog, idx) => {
                    logLines.push(`  ${idx + 1}. ${warningLog}`);
                });
                logLines.push('');
            }

            // ✅ NUEVO: Estadísticas agregadas de parsing
            const gpsStatsLogs = detailedLogs.filter(log => log.includes('Estadísticas detalladas de parsing'));
            if (gpsStatsLogs.length > 0) {
                logLines.push('='.repeat(80));
                logLines.push('📊 ESTADÍSTICAS AGREGADAS DE PARSING');
                logLines.push('='.repeat(80));
                gpsStatsLogs.forEach((statLog, idx) => {
                    logLines.push(`  ${statLog}`);
                });
                logLines.push('');
            }

            // ✅ NUEVO: Resumen de sesiones descartadas con razones
            const rejectedLogs = detailedLogs.filter(log => log.includes('Sesiones descartadas') || log.includes('Sesiones rechazadas'));
            if (rejectedLogs.length > 0) {
                logLines.push('='.repeat(80));
                logLines.push('📋 RESUMEN DE SESIONES DESCARTADAS');
                logLines.push('='.repeat(80));
                rejectedLogs.forEach((rejectedLog, idx) => {
                    logLines.push(`  ${rejectedLog}`);
                });
                logLines.push('');
            }

            // ✅ NUEVO: Resumen de alertas GPS
            const gpsAlerts = detailedLogs.filter(log => log.includes('ALERTA') && log.includes('GPS'));
            if (gpsAlerts.length > 0) {
                logLines.push('='.repeat(80));
                logLines.push('⚠️ ALERTAS DE GPS (Puntos descartados)');
                logLines.push('='.repeat(80));
                gpsAlerts.forEach((alert, idx) => {
                    logLines.push(`  ${alert}`);
                });
                logLines.push('');
            }

            // ✅ NUEVO: Resumen de métricas de performance
            const metricsLogs = detailedLogs.filter(log => log.includes('métricas') || log.includes('Estadísticas detalladas'));
            if (metricsLogs.length > 0) {
                logLines.push('='.repeat(80));
                logLines.push('⚡ MÉTRICAS DE PERFORMANCE Y PARSING');
                logLines.push('='.repeat(80));
                metricsLogs.forEach((metricLog, idx) => {
                    logLines.push(`  ${metricLog}`);
                });
                logLines.push('');
            }

            logLines.push('='.repeat(80));
            logLines.push('📁 UBICACIONES DE LOGS');
            logLines.push('='.repeat(80));
            logLines.push(`📄 Log detallado de ingesta: ${logFilePath}`);
            logLines.push(`📁 Carpeta de logs de ingesta (Windows): ${path.join(this.dataFolder, 'logs')}`);
            logLines.push(`📁 Carpeta de logs general del backend (Windows): ${path.join(__dirname, '../../logs')}`);
            logLines.push(`📄 Archivo de log generado: ${logFileName}`);
            logLines.push('');
            logLines.push('ℹ️ NOTA: Los logs generales del backend se guardan en la carpeta de logs del backend.');
            logLines.push('   Este log detallado se guarda en la carpeta de logs de ingesta.');
            logLines.push('='.repeat(80));

            // Escribir archivo de log
            fs.writeFileSync(logFilePath, logLines.join('\n'), 'utf-8');
            logger.info(`📄 Log detallado guardado en: ${logFilePath}`);
            logger.info(`📁 Ubicación del log completo del backend (Windows): ${path.resolve(path.join(this.dataFolder, 'logs'))}`);

            // ✅ MEJORADO: Mostrar resumen detallado en consola con eventos de estabilidad
            logger.info('='.repeat(80));
            logger.info('📊 REPORTE DE INGESTA AUTOMÁTICA');
            logger.info('='.repeat(80));
            if (orgNamesStr) {
                logger.info(`🏢 Organizaciones procesadas: ${orgNamesStr}`);
            }
            logger.info(`Archivos procesados: ${result.jobsProcessed}`);
            logger.info(`Archivos completados: ${result.jobsCompleted}`);
            logger.info(`Archivos fallidos: ${result.jobsFailed}`);
            logger.info(`Sesiones creadas: ${totalSesiones}`);
            logger.info(`Sesiones rechazadas: ${totalSesionesRechazadas}`);
            logger.info(`Sesiones omitidas (duplicados): ${totalSesionesOmitidas}`);  // ✅ NUEVO
            logger.info(`Sesiones fallidas: ${totalSesionesFallidas}`);
            logger.info(`Grupos encontrados: ${gruposProcesados}`);
            logger.info(`Grupos completados: ${gruposCompletados}`);
            logger.info(`Grupos fallidos: ${gruposFallidos}`);
            logger.info('');

            // ✅ NUEVO: Resumen por organización en consola
            const byOrgConsole = new Map<string, VehicleProcessingSummary[]>();
            for (const summary of vehicleSummary) {
                const orgId = summary.organizationId || 'unknown';
                if (!byOrgConsole.has(orgId)) byOrgConsole.set(orgId, []);
                byOrgConsole.get(orgId)!.push(summary);
            }
            if (byOrgConsole.size > 0) {
                const orgIdToNameConsole = new Map<string, string>();
                for (const org of await prisma.organization.findMany({
                    where: { id: { in: Array.from(byOrgConsole.keys()).filter(id => id !== 'unknown') } },
                    select: { id: true, name: true }
                })) {
                    orgIdToNameConsole.set(org.id, org.name);
                }
                logger.info('🏢 RESUMEN POR ORGANIZACIÓN');
                for (const [orgId, summaries] of byOrgConsole.entries()) {
                    const orgName = orgIdToNameConsole.get(orgId) || orgId;
                    const sessionsCreated = summaries.reduce((s, v) => s + v.sessionsCreated, 0);
                    const sessionsRejected = summaries.reduce((s, v) => s + v.sessionsRejected, 0);
                    const sessionsOmitted = summaries.reduce((s, v) => s + (v.sessionsOmitted || 0), 0);
                    const sessionsFailed = summaries.reduce((s, v) => s + v.sessionsFailed, 0);
                    const vehiclesCount = new Set(summaries.map(v => v.vehicleId)).size;
                    const filesProcessed = summaries.reduce((s, v) => s + v.filesProcessed, 0);
                    logger.info(`  🏢 ${orgName}: ${vehiclesCount} vehículos, ${filesProcessed} archivos, ${sessionsCreated} sesiones creadas${sessionsRejected > 0 ? `, ${sessionsRejected} rechazadas` : ''}${sessionsOmitted > 0 ? `, ${sessionsOmitted} omitidas` : ''}${sessionsFailed > 0 ? `, ${sessionsFailed} fallidas` : ''}`);
                }
                logger.info('');
            }

            // ✅ NUEVO: Resumen de eventos de estabilidad
            if (totalSesiones > 0) {
                try {
                    const allSessionIds = Array.from(byVehicle.values())
                        .flat()
                        .flatMap(s => s.sessionIds || []);

                    if (allSessionIds.length > 0) {
                        const totalEvents = await prisma.stability_events.count({
                            where: { session_id: { in: allSessionIds } }
                        });

                        const eventsBySeverity = await prisma.$queryRaw<Array<{
                            severity: string;
                            count: bigint;
                        }>>`
                            SELECT severity, COUNT(*)::bigint as count
                            FROM stability_events
                            WHERE session_id = ANY(${allSessionIds})
                            GROUP BY severity
                        `;

                        const eventsSummary: Record<string, number> = {
                            GRAVE: 0,
                            MODERADA: 0,
                            LEVE: 0,
                            total: totalEvents
                        };

                        for (const evt of eventsBySeverity) {
                            if (evt.severity) {
                                eventsSummary[evt.severity] = Number(evt.count);
                            }
                        }

                        logger.info('📊 EVENTOS DE ESTABILIDAD:');
                        logger.info(`  Total detectados: ${eventsSummary.total}`);
                        logger.info(`  GRAVE: ${eventsSummary.GRAVE}`);
                        logger.info(`  MODERADA: ${eventsSummary.MODERADA}`);
                        logger.info(`  LEVE: ${eventsSummary.LEVE}`);
                        logger.info(`  Promedio por sesión: ${(eventsSummary.total / totalSesiones).toFixed(1)}`);
                        logger.info('');
                    }
                } catch (eventsError) {
                    logger.warn(`⚠️ Error obteniendo resumen de eventos: ${eventsError.message}`);
                }
            }

            logger.info('📋 RESUMEN POR VEHÍCULO:');
            for (const [vehicleId, summaries] of byVehicle.entries()) {
                const vehicleName = summaries[0].vehicleName || vehicleId;
                const vehicleTotalSessions = summaries.reduce((sum, s) => sum + s.sessionsCreated, 0);
                const vehicleTotalRejected = summaries.reduce((sum, s) => sum + s.sessionsRejected, 0);
                const vehicleTotalFailed = summaries.reduce((sum, s) => sum + s.sessionsFailed, 0);

                // ✅ NUEVO: Incluir detalles de sesiones rechazadas
                const rejectedDetails = summaries
                    .filter(s => s.sessionsRejected > 0)
                    .map(s => `    - ${s.date}: ${s.sessionsRejected} rechazada(s)`)
                    .join('\n');

                const vehicleTotalOmitted = summaries.reduce((sum, s) => sum + (s.sessionsOmitted || 0), 0);  // ✅ NUEVO

                logger.info(`  🚚 ${vehicleName} (${vehicleId}):`);
                logger.info(`     ✅ Creadas: ${vehicleTotalSessions}`);
                logger.info(`     ❌ Rechazadas: ${vehicleTotalRejected}`);
                logger.info(`     ⏭️  Omitidas (duplicados): ${vehicleTotalOmitted}`);  // ✅ NUEVO
                if (rejectedDetails) {
                    logger.info(`     📋 Detalles rechazadas:\n${rejectedDetails}`);
                }
                logger.info(`     ⚠️ Fallidas: ${vehicleTotalFailed}`);
            }
            if (result.errors.length > 0) {
                logger.warn(`Errores encontrados: ${result.errors.length}`);
                result.errors.slice(0, 5).forEach((error, idx) => {
                    logger.warn(`  ${idx + 1}. ${error}`);
                });
                if (result.errors.length > 5) {
                    logger.warn(`  ... y ${result.errors.length - 5} errores más`);
                }
            }
            logger.info('='.repeat(80));

            logger.info('Procesamiento completado', result);
            return result;
        } catch (error) {
            logger.error('Error en processPendingJobs', error);
            result.errors.push(`Error general: ${error instanceof Error ? error.message : String(error)}`);
            return result;
        }
    }

    /**
     * Valida un archivo
     */
    async validateFile(filePath: string): Promise<FileValidationResult> {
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
    async calculateFileHash(filePath: string): Promise<string> {
        return new Promise((resolve, reject) => {
            const hash = crypto.createHash('sha256');
            const stream = fs.createReadStream(filePath);

            stream.on('data', (data) => hash.update(data));
            stream.on('end', () => resolve(hash.digest('hex')));
            stream.on('error', reject);
        });
    }

    /**
     * Parsea nombre de archivo para extraer tipo, vehículo y fecha
     * Formatos esperados:
     * - GPS_DOBACK001_20250115.txt
     * - ESTABILIDAD_DOBACK001_20250115.txt
     * - ROTATIVO_DOBACK001_20250115.txt
     * 
     * NOTA: Los siguientes tipos de archivos se ignoran completamente (no se procesan):
     * - Archivos CAN
     * - Archivos con formato _YYYYMMDD_N.txt (secuencia)
     * - Archivos con formato _AUTO.txt
     * - Archivos realTime/REALTIME
     */
    parseFileName(fileName: string): ParsedFileName | null {
        // ✅ FILTRAR COMPLETAMENTE (no se procesan):
        // 1. Archivos CAN
        if (fileName.toUpperCase().includes('CAN_')) {
            return null;
        }

        // 2. Archivos realTime/REALTIME
        if (fileName.toLowerCase().includes('realtime')) {
            return null;
        }

        // 3. Archivos con formato _AUTO.txt
        if (fileName.toUpperCase().includes('_AUTO.TXT') || fileName.match(/_\d+_AUTO\.txt$/i)) {
            return null;
        }

        // 4. Archivos con formato _YYYYMMDD_N.txt (secuencia)
        const sequencePattern = /^(GPS|ESTABILIDAD|ROTATIVO)_(DOBACK\d+)_(\d{8})_\d+\.txt$/i;
        if (sequencePattern.test(fileName)) {
            return null; // Ignorar silenciosamente sin warning
        }

        // Patrón: TIPO_DOBACKXXX_YYYYMMDD.txt (sin secuencia)
        const pattern = /^(GPS|ESTABILIDAD|ROTATIVO)_(DOBACK\d+)_(\d{8})\.txt$/i;
        const match = fileName.match(pattern);

        if (!match) {
            return null;
        }

        const [, typeStr, vehicleId, dateStr] = match;

        // Mapear tipo a enum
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

    /** UUID v4 pattern para detectar si se pasó organizationId por error como primer argumento */
    private static readonly UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    /** Identificador de vehículo tipo DOBACK### (2-3 dígitos) */
    private static readonly DOBACK_ID_REGEX = /^DOBACK\d{2,3}$/i;

    /**
     * Obtiene o crea un vehículo
     */
    async getOrCreateVehicle(identifier: string, organizationId: string): Promise<Vehicle | null> {
        // Corregir si se invocó con argumentos invertidos (organizationId, identifier)
        const a = (identifier ?? '').trim();
        const b = (organizationId ?? '').trim();
        if (IngestionService.UUID_REGEX.test(a) && IngestionService.DOBACK_ID_REGEX.test(b)) {
            identifier = b;
            organizationId = a;
            logger.warn('getOrCreateVehicle: argumentos invertidos corregidos (identifier/organizationId)', {
                identifierNow: identifier,
                organizationIdNow: organizationId
            });
        }
        const idUpper = identifier.toUpperCase();
        const orgScopedId = `${organizationId}-${idUpper}`;

        // Buscar vehículo existente: por identifier, identifier con prefijo de org o por brand (p. ej. demo con identifier "demo27" y brand "DOBACK027")
        let vehicle = await prisma.vehicle.findFirst({
            where: {
                organizationId,
                OR: [
                    { identifier: idUpper },
                    { identifier: orgScopedId },
                    { brand: idUpper }
                ]
            }
        });

        if (vehicle) {
            return vehicle;
        }

        // Crear vehículo automáticamente. identifier es único global: si ya existe en otra org, usamos identifier con prefijo de org.
        // En org demo: nombre visible "Vehículo 1", "Vehículo 2"; origen interno en brand (p. ej. DOBACK024).
        const isDemo = await this.isDemoOrganization(organizationId);
        const count = await prisma.vehicle.count({ where: { organizationId } });
        const displayName = isDemo ? `Vehículo ${count + 1}` : `Vehículo ${idUpper}`;
        // Usar organizationId directo (evita "nested connect" que falla si los argumentos se pasaron invertidos)
        const baseData = {
            name: displayName,
            model: 'Desconocido',
            licensePlate: `INGEST-${idUpper}-${Date.now().toString(36)}`,
            organizationId,
            type: 'FIRE_TRUCK' as const,
            status: 'ACTIVE' as const,
            active: true,
            updatedAt: new Date(),
            ...(isDemo ? { brand: idUpper } : {})
        };
        logger.info(`Creando vehículo automáticamente: ${identifier}`, { organizationId, displayName: isDemo ? displayName : undefined });

        try {
            vehicle = await prisma.vehicle.create({
                data: {
                    ...baseData,
                    identifier: idUpper
                }
            });
        } catch (e) {
            if ((e as { code?: string; meta?: { target?: string[] } })?.code === 'P2002' && (e as { meta?: { target?: string[] } })?.meta?.target?.includes('identifier')) {
                const existing = await prisma.vehicle.findFirst({
                    where: { identifier: idUpper }
                });
                if (existing && existing.organizationId === organizationId) {
                    vehicle = existing;
                    logger.info(`Vehículo ya existente (condición de carrera): ${identifier}`, { organizationId });
                    return vehicle;
                }
                vehicle = await prisma.vehicle.create({
                    data: {
                        ...baseData,
                        identifier: orgScopedId
                    }
                });
                logger.info(`Vehículo creado con identifier con prefijo de org (otra org ya usa ${idUpper}): ${orgScopedId}`, { organizationId });
            } else {
                throw e;
            }
        }

        if (vehicle) {
            await emailService.sendIngestionAlert({
                alertType: 'VEHICLE_CREATED',
                message: `Vehículo ${identifier} creado automáticamente durante el procesamiento de archivos`,
                vehicleName: vehicle.name,
                vehicleId: vehicle.id,
                severity: 'INFO'
            });
        }
        return vehicle;
    }

    /**
     * Calcula prioridad de procesamiento según tipo de archivo
     */
    private calculatePriority(fileType: ProcessingFileType): number {
        // GPS es más importante (ancla para correlación)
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
    private findFilesRecursive(dir: string, extensions: string[]): string[] {
        const files: string[] = [];

        try {
            const entries = fs.readdirSync(dir, { withFileTypes: true });

            for (const entry of entries) {
                const fullPath = path.join(dir, entry.name);

                if (entry.isDirectory()) {
                    // Buscar recursivamente en subcarpetas
                    files.push(...this.findFilesRecursive(fullPath, extensions));
                } else if (entry.isFile()) {
                    // Verificar extensión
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
     * @param dateStr - Fecha del archivo en formato YYYYMMDD
     * @param minDateNumeric - Fecha mínima en formato numérico YYYYMMDD (opcional, usa la fecha mínima por defecto si no se proporciona)
     */
    private isOnOrAfterMinProcessingDate(dateStr: string, minDateNumeric?: number): boolean {
        if (!dateStr) {
            return false;
        }

        const numericDate = parseInt(dateStr, 10);
        if (Number.isNaN(numericDate)) {
            return false;
        }

        const minDate = minDateNumeric ?? this.minProcessingDateNumeric;
        return numericDate >= minDate;
    }

    /**
     * Convierte fecha en formato YYYY-MM-DD a formato numérico YYYYMMDD
     * @param dateStr - Fecha en formato YYYY-MM-DD
     * @returns Fecha en formato numérico YYYYMMDD o null si el formato es inválido
     */
    private parseStartDate(dateStr: string): number {
        if (!dateStr) {
            return this.minProcessingDateNumeric;
        }

        // Formato esperado: YYYY-MM-DD
        const parts = dateStr.split('-');
        if (parts.length !== 3) {
            logger.warn(`Formato de fecha inválido: ${dateStr}, usando fecha mínima por defecto`);
            return this.minProcessingDateNumeric;
        }

        const [year, month, day] = parts;
        const numericDate = parseInt(`${year}${month}${day}`, 10);

        if (Number.isNaN(numericDate)) {
            logger.warn(`No se pudo parsear fecha: ${dateStr}, usando fecha mínima por defecto`);
            return this.minProcessingDateNumeric;
        }

        return numericDate;
    }

    /**
     * Formatea string YYYYMMDD a YYYY-MM-DD para logging
     */
    private formatParsedDate(dateStr: string): string {
        if (!dateStr || dateStr.length !== 8) {
            return dateStr;
        }

        return `${dateStr.substring(0, 4)}-${dateStr.substring(4, 6)}-${dateStr.substring(6, 8)}`;
    }

    /**
     * Corrige archivos PENDING que deberían estar COMPLETED
     * Busca archivos PENDING que pertenecen a grupos ya procesados (mismo vehículo y fecha)
     * y los marca como COMPLETED si el grupo tiene al menos 2 archivos COMPLETED
     */
    async fixPendingFilesInCompletedGroups(): Promise<{
        fixed: number;
        errors: string[];
        details: Array<{
            fileName: string;
            vehicleId: string;
            date: string;
            reason: string;
        }>;
    }> {
        const result = {
            fixed: 0,
            errors: [] as string[],
            details: [] as Array<{
                fileName: string;
                vehicleId: string;
                date: string;
                reason: string;
            }>
        };

        try {
            logger.info('🔧 Iniciando corrección de archivos PENDING en grupos COMPLETED...');

            // Obtener todos los archivos PENDING
            const pendingJobs = await prisma.ingestionJob.findMany({
                where: { status: 'PENDING' },
                include: {
                    Vehicle: true,
                    Organization: true
                }
            });

            logger.info(`📋 Encontrados ${pendingJobs.length} archivos PENDING`);

            // Agrupar por vehículo y fecha
            const pendingByGroup = new Map<string, typeof pendingJobs>();

            for (const job of pendingJobs) {
                const parsed = this.parseFileName(job.fileName);
                if (!parsed) {
                    // ✅ Solo mostrar warning si NO es un archivo con secuencia (que se descarta silenciosamente)
                    const hasSequencePattern = /^(GPS|ESTABILIDAD|ROTATIVO)_(DOBACK\d+)_(\d{8})_\d+\.txt$/i.test(job.fileName);
                    if (!hasSequencePattern) {
                        logger.warn(`No se pudo parsear nombre de archivo: ${job.fileName}`);
                    }
                    continue;
                }

                const groupKey = `${job.organizationId}_${parsed.vehicleId}_${parsed.date}`;
                if (!pendingByGroup.has(groupKey)) {
                    pendingByGroup.set(groupKey, []);
                }
                pendingByGroup.get(groupKey)!.push(job);
            }

            logger.info(`📦 Agrupados en ${pendingByGroup.size} grupos`);

            // Para cada grupo PENDING, verificar si hay archivos COMPLETED del mismo grupo
            for (const [groupKey, pendingJobsInGroup] of pendingByGroup) {
                try {
                    if (pendingJobsInGroup.length === 0) continue;

                    const firstJob = pendingJobsInGroup[0];
                    const parsed = this.parseFileName(firstJob.fileName);
                    if (!parsed) continue;

                    // Obtener o crear vehículo para buscar por vehicleId
                    let vehicle: Awaited<ReturnType<typeof this.getOrCreateVehicle>> = null;
                    if (parsed.vehicleId) {
                        vehicle = await this.getOrCreateVehicle(parsed.vehicleId, firstJob.organizationId);
                    }

                    // Buscar archivos COMPLETED del mismo grupo (mismo vehículo y fecha)
                    const completedJobs = await prisma.ingestionJob.findMany({
                        where: {
                            organizationId: firstJob.organizationId,
                            status: 'COMPLETED',
                            vehicleId: vehicle?.id
                        }
                    });

                    // Filtrar por fecha del nombre de archivo
                    const completedInSameGroup = completedJobs.filter(completedJob => {
                        const completedParsed = this.parseFileName(completedJob.fileName);
                        return completedParsed?.date === parsed.date &&
                            completedParsed?.vehicleId === parsed.vehicleId;
                    });

                    // Si hay al menos 2 archivos COMPLETED del mismo grupo, marcar los PENDING como COMPLETED
                    if (completedInSameGroup.length >= 2) {
                        const completedTypes = new Set(
                            completedInSameGroup.map(j => {
                                const p = this.parseFileName(j.fileName);
                                return p?.type;
                            }).filter(Boolean)
                        );

                        logger.info(`✅ Grupo ${groupKey} tiene ${completedInSameGroup.length} archivos COMPLETED. Corrigiendo ${pendingJobsInGroup.length} archivos PENDING...`, {
                            completedTypes: Array.from(completedTypes),
                            pendingFiles: pendingJobsInGroup.map(j => j.fileName)
                        });

                        // Obtener sessionIds de los archivos COMPLETED (usar los del primer archivo COMPLETED)
                        const firstCompleted = completedInSameGroup[0];
                        const sessionIds = firstCompleted.sessionIds || [];

                        // Marcar todos los PENDING del grupo como COMPLETED con trazabilidad
                        const fixedAt = new Date().toISOString();
                        for (const job of pendingJobsInGroup) {
                            const existingDetails = (job.errorDetails as Record<string, unknown>) ?? {};
                            const mergedDetails = {
                                ...existingDetails,
                                completedReason: 'FIX_PENDING_RECONCILED' as const,
                                fixedBy: 'fix-pending',
                                fixedAt,
                                note: 'Marcado COMPLETED sin procesar; heredó sessionIds del grupo',
                                updatedAt: fixedAt
                            };
                            await prisma.ingestionJob.update({
                                where: { id: job.id },
                                data: {
                                    status: 'COMPLETED',
                                    completedAt: firstCompleted.completedAt || new Date(),
                                    sessionIds: sessionIds,
                                    startedAt: firstCompleted.startedAt || new Date(),
                                    errorDetails: mergedDetails as object
                                }
                            });
                        }

                        result.fixed += pendingJobsInGroup.length;
                        for (const job of pendingJobsInGroup) {
                            result.details.push({
                                fileName: job.fileName,
                                vehicleId: parsed.vehicleId,
                                date: parsed.date,
                                reason: `Grupo ya procesado (${completedInSameGroup.length} archivos COMPLETED)`
                            });
                        }

                        logger.info(`✅ Corregidos ${pendingJobsInGroup.length} archivos del grupo ${groupKey}`);
                    } else {
                        logger.debug(`⏳ Grupo ${groupKey} no tiene suficientes archivos COMPLETED (${completedInSameGroup.length}/2). Manteniendo PENDING.`);
                    }
                } catch (error) {
                    const errorMsg = `Error procesando grupo ${groupKey}: ${error instanceof Error ? error.message : String(error)}`;
                    logger.error(errorMsg, error);
                    result.errors.push(errorMsg);
                }
            }

            logger.info(`✅ Corrección completada: ${result.fixed} archivos corregidos`, {
                fixed: result.fixed,
                errors: result.errors.length
            });

            return result;
        } catch (error) {
            logger.error('Error en fixPendingFilesInCompletedGroups', error);
            result.errors.push(`Error general: ${error instanceof Error ? error.message : String(error)}`);
            return result;
        }
    }

    /**
     * Inicia el monitoreo automático de archivos con FileWatcher
     * @param autoProcess - Si es true, procesa automáticamente los archivos detectados
     */
    public startFileWatcher(autoProcess: boolean = false): void {
        if (this.isWatching) {
            logger.warn('⚠️ FileWatcher ya está activo');
            return;
        }

        try {
            this.fileWatcher = new FileWatcherService();
            this.autoProcessEnabled = autoProcess;

            // Configurar handlers de eventos
            this.fileWatcher.on('fileDetected', async (fileInfo: FileInfo) => {
                // ✅ No loggear cada archivo individual - solo procesar silenciosamente

                // Si autoProcess está habilitado, escanear y procesar automáticamente
                if (this.autoProcessEnabled) {
                    try {
                        // Escanear y crear jobs
                        await this.scanAndEnqueue();

                        // Procesar jobs pendientes (sin límite)
                        await this.processPendingJobs();
                    } catch (error) {
                        logger.error('Error procesando archivo detectado automáticamente', error);
                    }
                }
            });

            this.fileWatcher.on('fileError', (error: unknown) => {
                logger.error('Error en FileWatcher', error);
            });

            // Iniciar monitoreo
            this.fileWatcher.startWatching(this.dataFolder);
            this.isWatching = true;

            // ✅ Reducir log - solo en modo debug
            logger.debug('✅ FileWatcher iniciado', {
                dataFolder: this.dataFolder,
                autoProcess: this.autoProcessEnabled
            });
        } catch (error) {
            logger.error('Error iniciando FileWatcher', error);
            throw error;
        }
    }

    /**
     * Detiene el monitoreo automático de archivos
     */
    public stopFileWatcher(): void {
        if (!this.isWatching || !this.fileWatcher) {
            logger.warn('⚠️ FileWatcher no está activo');
            return;
        }

        try {
            this.fileWatcher.stopWatching();
            this.fileWatcher = null;
            this.isWatching = false;
            this.autoProcessEnabled = false;

            logger.info('✅ FileWatcher detenido');
        } catch (error) {
            logger.error('Error deteniendo FileWatcher', error);
            throw error;
        }
    }

    /**
     * Obtiene el estado del FileWatcher
     */
    public getFileWatcherStatus(): { isWatching: boolean; autoProcess: boolean } {
        return {
            isWatching: this.isWatching,
            autoProcess: this.autoProcessEnabled
        };
    }
}

// Exportar instancia singleton
export const ingestionService = new IngestionService();

