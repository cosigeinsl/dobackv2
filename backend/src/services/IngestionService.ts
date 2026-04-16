import { ProcessingFileType, Vehicle } from '@prisma/client';
import * as fs from 'fs';
import * as path from 'path';
import { getIngestionDataFolder } from '../config/paths';
import { prisma } from '../utils/db';
import { logger } from '../utils/logger';
import { emailService } from './EmailService';
import { FileInfo, FileWatcherService } from './FileWatcherService';
import {
    calculateFileHash,
    calculatePriority,
    findFilesRecursive,
    formatParsedDate,
    getFolderNameForOrganization,
    isOnOrAfterMinProcessingDate,
    parseFileName,
    parseStartDate,
    validateFile
} from './IngestionFileUtils';
import {
    fixPendingFilesInCompletedGroups as fixPendingFilesInCompletedGroupsFn,
    processPendingJobs as processPendingJobsFn
} from './IngestionProcessor';
import { redisService } from './redisService';
import { UnifiedFileProcessorV2 } from './upload/UnifiedFileProcessorV2';

const SCAN_LOCK_KEY = 'ingestion:scan:lock';
const SCAN_LOCK_TTL = 300; // 5 minutos
const MIN_PROCESSING_DATE_NUMERIC = 20251127;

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
    vehicleSummary?: VehicleProcessingSummary[];
}

interface VehicleProcessingSummary {
    vehicleId: string;
    vehicleName?: string;
    organizationId?: string;
    date: string; // YYYYMMDD
    filesProcessed: number;
    sessionsCreated: number;
    sessionsRejected: number;
    sessionsOmitted: number;
    sessionsFailed: number;
    sessionIds: string[];
    errors: string[];
}

export class IngestionService {
    private readonly dataFolder: string;
    private readonly processor: UnifiedFileProcessorV2;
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

                    const folderName = getFolderNameForOrganization(orgData.name);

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

        // T4-02 FIX: Adquirir lock Redis antes de deleteMany para evitar race con scanAndEnqueue
        const lockAcquired = await redisService.acquireLock(SCAN_LOCK_KEY, SCAN_LOCK_TTL);
        if (!lockAcquired) {
            logger.warn('⚠️ forceRescan: otro escaneo ya está en progreso, abortando');
            result.errors.push('Escaneo ya en progreso en otra instancia');
            return result;
        }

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

                    const folderName = getFolderNameForOrganization(orgData.name);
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
        } finally {
            // T4-02 FIX: Siempre liberar el lock
            await redisService.releaseLock(SCAN_LOCK_KEY);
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
                const folderName = getFolderNameForOrganization(o.name);
                const candidate = path.join(targetFolder, folderName);
                if (fs.existsSync(candidate)) return candidate;
            }
            return null;
        })();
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
            const files = findFilesRecursive(vehiclePath, ['.txt']);

            for (const filePath of files) {
                try {
                    const fileName = path.basename(filePath);
                    if (fileName.toUpperCase().includes('CAN_')) continue;
                    if (/^(GPS|ESTABILIDAD|ROTATIVO)_(DOBACK\d+)_(\d{8})_\d+\.txt$/i.test(fileName)) continue;
                    if (fileName.toUpperCase().includes('_AUTO.TXT') || fileName.match(/_\d+_AUTO\.txt$/i)) continue;
                    if (fileName.toLowerCase().includes('realtime')) continue;

                    result.filesDetected++;
                    const parsed = parseFileName(fileName);
                    if (!parsed) continue;

                    const fileHash = await calculateFileHash(filePath);
                    if (!prisma?.ingestionJob) continue;

                    for (const organizationId of organizationIds) {
                        const existing = await prisma.ingestionJob.findUnique({
                            where: { fileHash_organizationId: { fileHash, organizationId } }
                        });
                        if (existing && (existing.status === 'COMPLETED' || existing.status === 'PENDING' || existing.status === 'PROCESSING')) continue;

                        if (startDate) {
                            const minDate = parseStartDate(startDate, MIN_PROCESSING_DATE_NUMERIC);
                            if (!isOnOrAfterMinProcessingDate(parsed.date, minDate, MIN_PROCESSING_DATE_NUMERIC)) continue;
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
                                priority: calculatePriority(parsed.type),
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
            const files = findFilesRecursive(vehiclePath, ['.txt']);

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
                    const parsed = parseFileName(fileName);

                    if (!parsed) {
                        // ✅ Solo mostrar warning si NO es un archivo que ya debería estar filtrado arriba
                        // (CAN, secuencia, AUTO, realTime ya se filtran antes de llegar aquí)
                        logger.warn(`No se pudo parsear nombre de archivo: ${fileName}`);
                        continue;
                    }

                    // Calcular hash del archivo
                    const fileHash = await calculateFileHash(filePath);

                    // ✅ Verificar que prisma esté disponible antes de usarlo
                    if (!prisma || !prisma.ingestionJob) {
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

                    // Solo aplicar filtro si se proporciona startDate explícitamente
                    if (startDate) {
                        const minDate = parseStartDate(startDate, MIN_PROCESSING_DATE_NUMERIC);
                        if (!isOnOrAfterMinProcessingDate(parsed.date, minDate, MIN_PROCESSING_DATE_NUMERIC)) {
                            logger.info('Archivo ignorado por estar antes de la fecha de inicio especificada', {
                                fileName,
                                parsedDate: formatParsedDate(parsed.date),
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
                            priority: calculatePriority(parsed.type),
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
     * Procesa jobs PENDING.
     * Agrupa archivos por vehículo y fecha para procesarlos juntos.
     * @param limit - Límite de grupos a procesar (opcional). Si no se pasa, procesa todos.
     * @param concurrency - Grupos a procesar en paralelo (1-8). Por defecto 1 (secuencial).
     * @param organizationId - T4-01: procesar solo jobs de una org específica (opcional).
     *                         Si no se pasa, procesa todas (comportamiento legacy).
     */
    async processPendingJobs(limit?: number, concurrency: number = 1, organizationId?: string): Promise<ProcessResult> {
        return processPendingJobsFn(
            this.processor,
            this.getOrCreateVehicle.bind(this),
            this.dataFolder,
            limit,
            concurrency,
            organizationId
        );
    }

    /**
     * T4-01: procesa jobs PENDING org por org para limitar memoria y aislar fallos.
     * Itera sobre todas las organizaciones con jobs pendientes y procesa cada una por separado.
     */
    async processPendingJobsPerOrg(limit?: number, concurrency: number = 1): Promise<ProcessResult> {
        const orgsWithPending = await prisma.ingestionJob.groupBy({
            by: ['organizationId'],
            where: { status: 'PENDING' }
        });

        const aggregated: ProcessResult = {
            jobsProcessed: 0,
            jobsCompleted: 0,
            jobsFailed: 0,
            sessionIds: [],
            errors: []
        };

        for (const { organizationId } of orgsWithPending) {
            try {
                const partial = await this.processPendingJobs(limit, concurrency, organizationId);
                aggregated.jobsProcessed += partial.jobsProcessed;
                aggregated.jobsCompleted += partial.jobsCompleted;
                aggregated.jobsFailed += partial.jobsFailed;
                aggregated.sessionIds.push(...partial.sessionIds);
                aggregated.errors.push(...partial.errors);
            } catch (error) {
                const msg = error instanceof Error ? error.message : String(error);
                logger.error(`processPendingJobsPerOrg: error en org ${organizationId}`, { error: msg });
                aggregated.errors.push(`Org ${organizationId}: ${msg}`);
            }
        }

        return aggregated;
    }

    /**
     * Valida un archivo
     */
    async validateFile(filePath: string): Promise<{ valid: boolean; error?: string; size?: number }> {
        return validateFile(filePath);
    }

    /**
     * Calcula hash SHA256 de un archivo
     */
    async calculateFileHash(filePath: string): Promise<string> {
        return calculateFileHash(filePath);
    }

    /**
     * Parsea nombre de archivo para extraer tipo, vehículo y fecha
     */
    parseFileName(fileName: string): { type: ProcessingFileType; vehicleId: string; date: string } | null {
        return parseFileName(fileName);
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
        return fixPendingFilesInCompletedGroupsFn(this.getOrCreateVehicle.bind(this));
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

    // ─── Controller query helpers ────────────────────────────────────────────

    async getActiveVehiclesForOrg(where: Record<string, unknown>) {
        return prisma.vehicle.findMany({
            where: { ...where, active: true },
            select: { id: true, name: true }
        });
    }

    async getSessionsCreatedInPeriod(params: {
        organizationId: string;
        vehicleIds?: string[];
        from: Date;
        to: Date;
    }) {
        return prisma.session.findMany({
            where: {
                organizationId: params.organizationId,
                ...(params.vehicleIds ? { vehicleId: { in: params.vehicleIds } } : {}),
                createdAt: { gte: params.from, lte: params.to }
            },
            select: { id: true, vehicleId: true, createdAt: true }
        });
    }

    async getUploadedFilesInPeriod(params: { vehicleIds?: string[]; from: Date; to: Date }) {
        return prisma.archivoSubido.findMany({
            where: {
                ...(params.vehicleIds ? { vehiculoId: { in: params.vehicleIds } } : {}),
                fechaSubida: { gte: params.from, lte: params.to }
            },
            select: { vehiculoId: true, tipo: true, fechaSubida: true }
        });
    }

    async getPendingJobCount(params: { organizationId: string; vehicleIds?: string[] }) {
        return prisma.ingestionJob.findMany({
            where: {
                organizationId: params.organizationId,
                status: 'PENDING',
                ...(params.vehicleIds ? { vehicleId: { in: params.vehicleIds } } : {})
            },
            select: { id: true }
        });
    }

    async getBatchStatusData(params: {
        vehicleIds: string[];
        organizationId: string;
        from: Date;
        to: Date;
    }) {
        return Promise.all([
            prisma.archivoSubido.findMany({
                where: {
                    vehiculoId: { in: params.vehicleIds },
                    tipo: { in: ['ROTATIVO', 'GPS', 'ESTABILIDAD'] }
                },
                select: { vehiculoId: true, tipo: true, nombre: true, fechaSubida: true }
            }),
            prisma.ingestionJob.findMany({
                where: {
                    organizationId: params.organizationId,
                    vehicleId: { in: params.vehicleIds },
                    fileType: { in: ['ROTATIVO', 'GPS', 'ESTABILIDAD'] },
                    status: { in: ['PENDING', 'PROCESSING', 'COMPLETED'] }
                },
                select: { vehicleId: true, fileType: true, fileName: true, detectedAt: true, status: true }
            }),
            prisma.session.findMany({
                where: {
                    vehicleId: { in: params.vehicleIds },
                    createdAt: { gte: params.from, lte: params.to }
                },
                select: { id: true, vehicleId: true, createdAt: true }
            }),
            prisma.missingFileAlert.findMany({
                where: {
                    vehicleId: { in: params.vehicleIds },
                    date: { gte: params.from, lte: params.to },
                    status: 'PENDING'
                },
                select: { id: true, vehicleId: true, date: true, severity: true, missingFiles: true }
            })
        ]);
    }
}

// Exportar instancia singleton
export const ingestionService = new IngestionService();
