/**
 * Ingestion Service - Servicio de Ingesta Automática
 * 
 * Gestiona la detección, validación y procesamiento automático de archivos DOBACK.
 * 
 * @version 1.0
 * @date 2025-01-15
 */

import { ProcessingFileType } from '@prisma/client';
import * as crypto from 'crypto';
import * as fs from 'fs';
import * as path from 'path';
import { getIngestionDataFolder } from '../config/paths';
import { prisma } from '../lib/prisma';
import { logger } from '../utils/logger';
import { emailService } from './EmailService';
import { UnifiedFileProcessorV2 } from './upload/UnifiedFileProcessorV2';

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
    date: string; // YYYYMMDD
    filesProcessed: number;
    sessionsCreated: number;
    sessionsRejected: number;
    sessionsFailed: number;
    sessionIds: string[];
    errors: string[];
}

export class IngestionService {
    private readonly dataFolder: string;
    private readonly processor: UnifiedFileProcessorV2;
    private readonly minProcessingDateNumeric = 20251127; // 27/11/2025
    private readonly minProcessingDateLabel = '2025-11-27';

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

        try {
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

                    // Mapeo especial: "Bomberos Madrid" -> "CMadrid"
                    // Si el nombre es "Bomberos Madrid", buscar en "CMadrid"
                    let folderName = orgData.name;
                    if (orgData.name === 'Bomberos Madrid') {
                        folderName = 'CMadrid';
                    }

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

                    logger.info(`Escaneando carpeta de organización: ${orgData.name} -> ${folderName}`, {
                        organizationId: org.id,
                        folderPath: orgFolder,
                        startDate
                    });

                    await this.scanOrganizationFolder(orgFolder, org.id, result, startDate);
                } catch (error: any) {
                    logger.error(`Error escaneando organización ${org.id}`, error);
                    result.errors.push(`Error en organización ${org.id}: ${error.message}`);
                }
            }

            logger.info('Escaneo completado', result);
            return result;
        } catch (error: any) {
            logger.error('Error en scanAndEnqueue', error);
            result.errors.push(`Error general: ${error.message}`);
            return result;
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

                    // Mapeo especial: "Bomberos Madrid" -> "CMadrid"
                    let folderName = orgData.name;
                    if (orgData.name === 'Bomberos Madrid') {
                        folderName = 'CMadrid';
                    }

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
                } catch (error: any) {
                    logger.error(`Error en forceRescan para organización ${org.id}`, error);
                    result.errors.push(`Error en organización ${org.id}: ${error.message}`);
                }
            }

            logger.info('Force rescan completado', result);
            return result;
        } catch (error: any) {
            logger.error('Error en forceRescan', error);
            result.errors.push(`Error general: ${error.message}`);
            return result;
        }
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
                    result.filesDetected++;

                    // Calcular hash del archivo
                    const fileHash = await this.calculateFileHash(filePath);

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

                    // Parsear nombre del archivo
                    const fileName = path.basename(filePath);
                    const parsed = this.parseFileName(fileName);

                    if (!parsed) {
                        // Si es un archivo CAN, ignorarlo silenciosamente (ya no se procesan)
                        if (fileName.toUpperCase().includes('CAN_')) {
                            logger.debug(`Archivo CAN ignorado: ${fileName}`);
                            continue;
                        }
                        logger.warn(`No se pudo parsear nombre de archivo: ${fileName}`);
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

                    // Buscar vehículo por identifier
                    const vehicle = await prisma.vehicle.findFirst({
                        where: {
                            identifier: parsed.vehicleId.toUpperCase(),
                            organizationId
                        },
                        select: { id: true }
                    });

                    // Crear job PENDING
                    await prisma.ingestionJob.create({
                        data: {
                            organizationId,
                            vehicleId: vehicle?.id,
                            filePath,
                            fileName,
                            fileType: parsed.type,
                            fileHash,
                            status: 'PENDING',
                            priority: this.calculatePriority(parsed.type),
                            detectedAt: new Date()
                        }
                    });

                    result.jobsCreated++;
                    logger.info(`Job creado: ${fileName}`, {
                        organizationId,
                        vehicleId: vehicle?.id,
                        fileType: parsed.type
                    });
                } catch (error: any) {
                    logger.error(`Error procesando archivo ${filePath}`, error);
                    result.errors.push(`Error en ${path.basename(filePath)}: ${error.message}`);
                }
            }
        }
    }

    /**
     * Procesa jobs PENDING
     * Agrupa archivos por vehículo y fecha para procesarlos juntos
     */
    async processPendingJobs(limit?: number): Promise<ProcessResult> {
        // ✅ CRÍTICO: Verificación explícita del límite (declarar UNA SOLA VEZ al inicio)
        const hasLimit = limit !== undefined && limit !== null && limit > 0;
        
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
        const addLog = (message: string, data?: any) => {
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
            const jobsWithParsed = pendingJobs.map(job => {
                const parsed = this.parseFileName(job.fileName);
                return { job, parsed };
            }).filter(item => {
                if (!item.parsed) {
                    logger.warn(`No se pudo parsear nombre de archivo: ${item.job.fileName}`);
                    return false;
                }
                return true;
            });

            // Agrupar jobs por vehículo y fecha
            const groupedJobs = new Map<string, Array<{ job: typeof pendingJobs[0]; parsed: NonNullable<ReturnType<typeof this.parseFileName>> }>>();

            for (const { job, parsed } of jobsWithParsed) {
                const groupKey = `${job.organizationId}_${parsed.vehicleId}_${parsed.date}`;
                if (!groupedJobs.has(groupKey)) {
                    groupedJobs.set(groupKey, []);
                }
                groupedJobs.get(groupKey)!.push({ job, parsed });
            }

            logger.info(`📦 Agrupados en ${groupedJobs.size} grupos (vehículo + fecha)`);
            addLog(`📦 Agrupados en ${groupedJobs.size} grupos (vehículo + fecha)`);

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
            
            if (hasLimit) {
                // Hay un límite explícito
                gruposAProcesar = Array.from(groupedJobs.entries()).slice(0, limit);
                logger.warn(`⚠️⚠️⚠️ LÍMITE APLICADO: Procesando ${gruposAProcesar.length} de ${groupedJobs.size} grupos (límite: ${limit}) ⚠️⚠️⚠️`);
            } else {
                // NO hay límite - procesar TODOS
                gruposAProcesar = Array.from(groupedJobs.entries());
                logger.info(`✅✅✅ SIN LÍMITE: Procesando TODOS los ${gruposAProcesar.length} grupos encontrados ✅✅✅`);
            }

            // ✅ MEJORA: Cachear admin users por organización para evitar queries repetidas
            const adminUsersCache = new Map<string, string>();

            // ✅ MEJORA: Contador real de grupos completados
            let gruposCompletadosReal = 0;
            let gruposFallidosReal = 0;

            // ✅ NUEVO: Resumen detallado por vehículo y fecha
            const vehicleSummaryMap = new Map<string, VehicleProcessingSummary>();

            // Procesar cada grupo
            for (const [groupKey, jobsWithParsed] of gruposAProcesar) {
                try {
                    if (jobsWithParsed.length === 0) continue;

                    const jobs = jobsWithParsed.map(item => item.job);
                    const firstJob = jobs[0];
                    const parsed = jobsWithParsed[0].parsed;

                    // ✅ NUEVO: Extraer información del vehículo y fecha para logs detallados
                    const vehicleId = parsed.vehicleId;
                    const dateFormatted = this.formatParsedDate(parsed.date); // YYYY-MM-DD
                    const summaryKey = `${vehicleId}_${parsed.date}`;

                    // ✅ DESACTIVADO: Filtro de fecha mínima eliminado para permitir procesar todas las fechas
                    // if (!this.isOnOrAfterMinProcessingDate(parsed.date)) {
                    //     logger.info('Grupo de ingesta eliminado por estar antes del inicio automático configurado', {
                    //         groupKey,
                    //         parsedDate: this.formatParsedDate(parsed.date),
                    //         minProcessingDate: this.minProcessingDateLabel,
                    //         files: jobs.map(j => j.fileName)
                    //     });
                    //
                    //     await prisma.ingestionJob.deleteMany({
                    //         where: {
                    //             id: { in: jobs.map(j => j.id) }
                    //         }
                    //     });
                    //
                    //     result.errors.push(`Jobs eliminados por estar antes del corte ${this.minProcessingDateLabel}: ${groupKey}`);
                    //     continue;
                    // }

                    // ✅ CAMBIO: Procesar grupos aunque estén incompletos (igual que el procesamiento masivo)
                    // El UnifiedFileProcessorV2 puede manejar grupos incompletos
                    // ✅ MEJORA: Usar parsed ya calculado (no volver a parsear)
                    const fileTypes = new Set(jobsWithParsed.map(item => item.parsed.type).filter(Boolean));

                    const hasEstabilidad = fileTypes.has('ESTABILIDAD');
                    const hasGPS = fileTypes.has('GPS');
                    const hasRotativo = fileTypes.has('ROTATIVO');

                    // Advertir si falta algún archivo, pero procesar igual (como hace el procesamiento masivo)
                    if (!hasEstabilidad || !hasGPS || !hasRotativo) {
                        const missing = [];
                        if (!hasEstabilidad) missing.push('ESTABILIDAD');
                        if (!hasGPS) missing.push('GPS');
                        if (!hasRotativo) missing.push('ROTATIVO');

                        logger.warn(`⚠️ [${vehicleId}] [${dateFormatted}] Grupo incompleto. Faltan: ${missing.join(', ')}. Procesando con archivos disponibles...`, {
                            vehicleId,
                            date: dateFormatted,
                            groupKey,
                            filesInGroup: jobs.map(j => j.fileName),
                            missingTypes: missing
                        });
                        addLog(`⚠️ [${vehicleId}] [${dateFormatted}] Grupo incompleto. Faltan: ${missing.join(', ')}`, {
                            filesInGroup: jobs.map(j => j.fileName),
                            missingTypes: missing
                        });
                    } else {
                        logger.info(`✅ [${vehicleId}] [${dateFormatted}] Grupo completo. Procesando ${jobs.length} archivos...`, {
                            vehicleId,
                            date: dateFormatted,
                            files: jobs.map(j => j.fileName)
                        });
                        addLog(`✅ [${vehicleId}] [${dateFormatted}] Grupo completo. Procesando ${jobs.length} archivos`, {
                            files: jobs.map(j => j.fileName)
                        });
                    }

                    // Marcar todos los jobs del grupo como PROCESSING
                    await prisma.ingestionJob.updateMany({
                        where: {
                            id: { in: jobs.map(j => j.id) }
                        },
                        data: {
                            status: 'PROCESSING',
                            startedAt: new Date(),
                            processedBy: 'IngestionService.processPendingJobs'
                        }
                    });

                    result.jobsProcessed += jobs.length;

                    // Validar todos los archivos del grupo
                    for (const job of jobs) {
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

                    // Actualizar todos los jobs con vehicleId si no tenían
                    await prisma.ingestionJob.updateMany({
                        where: {
                            id: { in: jobs.map(j => j.id) },
                            vehicleId: null
                        },
                        data: { vehicleId: vehicle.id }
                    });

                    // Leer todos los archivos del grupo
                    const archivosSubida = jobs.map(job => {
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
                    addLog(`📦 [${vehicleId}] [${dateFormatted}] Procesando ${archivosSubida.length} archivos`, {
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

                    // Procesar todos los archivos del grupo juntos
                    const processingResult = await this.processor.procesarArchivos(
                        archivosSubida,
                        firstJob.organizationId,
                        adminUserId
                    );

                    // Actualizar todos los jobs del grupo como COMPLETED
                    await prisma.ingestionJob.updateMany({
                        where: {
                            id: { in: jobs.map(j => j.id) }
                        },
                        data: {
                            status: 'COMPLETED',
                            completedAt: new Date(),
                            sessionIds: processingResult.sessionIds
                        }
                    });

                    result.jobsCompleted += jobs.length;
                    result.sessionIds.push(...processingResult.sessionIds);
                    gruposCompletadosReal++;

                    // ✅ NUEVO: Actualizar resumen por vehículo
                    const sessionsCreated = processingResult.sesionesCreadas || processingResult.sessionIds.length;
                    const sessionsRejected = processingResult.sesionesRechazadasPorFiltro || 0;
                    
                    if (!vehicleSummaryMap.has(summaryKey)) {
                        vehicleSummaryMap.set(summaryKey, {
                            vehicleId,
                            vehicleName: vehicle?.name,
                            date: parsed.date,
                            filesProcessed: 0,
                            sessionsCreated: 0,
                            sessionsRejected: 0,
                            sessionsFailed: 0,
                            sessionIds: [],
                            errors: []
                        });
                    }
                    const summary = vehicleSummaryMap.get(summaryKey)!;
                    summary.filesProcessed += jobs.length;
                    summary.sessionsCreated += sessionsCreated;
                    summary.sessionsRejected += sessionsRejected;
                    summary.sessionIds.push(...processingResult.sessionIds);

                    // ✅ MEJORA: Deshabilitar emails en ingesta automática (solo log)
                    // Los emails se enviarán en un resumen al final si es necesario
                    // await emailService.sendIngestionSuccess({
                    //     fileName: `${jobs.length} archivos del vehículo ${parsed.vehicleId}`,
                    //     vehicleName: vehicle?.name,
                    //     vehicleId: vehicle?.id,
                    //     sessionCount: processingResult.sesionesCreadas || processingResult.sessionIds.length,
                    //     sessionIds: processingResult.sessionIds,
                    //     processedAt: new Date()
                    // });

                    logger.info(`✅ [${vehicleId}] [${dateFormatted}] Grupo completado: ${sessionsCreated} sesiones creadas, ${sessionsRejected} sesiones rechazadas`, {
                        vehicleId,
                        date: dateFormatted,
                        filesProcessed: jobs.length,
                        sessionsCreated,
                        sessionsRejected,
                        sessionIds: processingResult.sessionIds
                    });
                    addLog(`✅ [${vehicleId}] [${dateFormatted}] Grupo completado`, {
                        filesProcessed: jobs.length,
                        sessionsCreated,
                        sessionsRejected,
                        sessionIds: processingResult.sessionIds
                    });
                } catch (error: any) {
                    // Marcar todos los jobs del grupo como FAILED
                    result.jobsFailed += jobs.length;
                    gruposFallidosReal++;
                    result.errors.push(`Grupo ${groupKey}: ${error.message}`);

                    // ✅ NUEVO: Actualizar resumen por vehículo (error)
                    const vehicleId = parsed.vehicleId;
                    const dateFormatted = this.formatParsedDate(parsed.date);
                    const summaryKey = `${vehicleId}_${parsed.date}`;
                    
                    if (!vehicleSummaryMap.has(summaryKey)) {
                        vehicleSummaryMap.set(summaryKey, {
                            vehicleId,
                            vehicleName: firstJob.Vehicle?.name,
                            date: parsed.date,
                            filesProcessed: 0,
                            sessionsCreated: 0,
                            sessionsRejected: 0,
                            sessionsFailed: 0,
                            sessionIds: [],
                            errors: []
                        });
                    }
                    const summary = vehicleSummaryMap.get(summaryKey)!;
                    summary.filesProcessed += jobs.length;
                    summary.sessionsFailed += 1;
                    summary.errors.push(error.message);

                    await prisma.ingestionJob.updateMany({
                        where: {
                            id: { in: jobs.map(j => j.id) }
                        },
                        data: {
                            status: 'FAILED',
                            errorMessage: error.message,
                            errorDetails: {
                                stack: error.stack,
                                name: error.name
                            }
                        }
                    });

                    // ✅ MEJORA: Deshabilitar emails de error en ingesta automática (solo log)
                    // Los errores se reportan en el resumen final
                    // await emailService.sendIngestionError({
                    //     fileName: `${jobs.length} archivos del grupo ${groupKey}`,
                    //     vehicleName: firstJob.Vehicle?.name,
                    //     vehicleId: firstJob.vehicleId || undefined,
                    //     errorMessage: error.message,
                    //     errorDetails: error,
                    //     detectedAt: firstJob.detectedAt
                    // });

                    logger.error(`❌ [${vehicleId}] [${dateFormatted}] Grupo falló: ${error.message}`, {
                        vehicleId,
                        date: dateFormatted,
                        error: error.message,
                        files: jobs.map(j => j.fileName)
                    });
                    addLog(`❌ [${vehicleId}] [${dateFormatted}] Grupo falló: ${error.message}`, {
                        error: error.message,
                        files: jobs.map(j => j.fileName),
                        stack: error.stack
                    });
                }
            }

            // ✅ NUEVO: Generar reporte detallado al final
            const totalSesiones = result.sessionIds.length;
            const gruposProcesados = gruposAProcesar.length;
            const gruposCompletados = gruposCompletadosReal; // ✅ MEJORA: Contador real, no aproximado
            const gruposFallidos = gruposFallidosReal; // ✅ MEJORA: Contador real

            // ✅ NUEVO: Convertir resumen por vehículo a array
            const vehicleSummary = Array.from(vehicleSummaryMap.values());
            result.vehicleSummary = vehicleSummary;

            // ✅ NUEVO: Calcular totales de sesiones rechazadas
            const totalSesionesRechazadas = vehicleSummary.reduce((sum, v) => sum + v.sessionsRejected, 0);
            const totalSesionesFallidas = vehicleSummary.reduce((sum, v) => sum + v.sessionsFailed, 0);

            // ✅ NUEVO: Generar archivo de log detallado
            const logFileName = `ingestion_${new Date().toISOString().replace(/[:.]/g, '-').slice(0, -5)}.log`;
            const logFilePath = path.join(this.dataFolder, 'logs', logFileName);
            const logDir = path.dirname(logFilePath);
            if (!fs.existsSync(logDir)) {
                fs.mkdirSync(logDir, { recursive: true });
            }

            const logLines: string[] = [];
            logLines.push('='.repeat(80));
            logLines.push('📊 REPORTE DETALLADO DE INGESTA AUTOMÁTICA');
            logLines.push('='.repeat(80));
            logLines.push(`Fecha: ${new Date().toISOString()}`);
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
            logLines.push(`Sesiones fallidas: ${totalSesionesFallidas}`);
            logLines.push(`Grupos encontrados: ${gruposProcesados}`);
            logLines.push(`Grupos completados: ${gruposCompletados}`);
            logLines.push(`Grupos fallidos: ${gruposFallidos}`);
            logLines.push('');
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
                let vehicleTotalFailed = 0;

                for (const summary of summaries.sort((a, b) => a.date.localeCompare(b.date))) {
                    const dateFormatted = this.formatParsedDate(summary.date);
                    vehicleTotalFiles += summary.filesProcessed;
                    vehicleTotalSessions += summary.sessionsCreated;
                    vehicleTotalRejected += summary.sessionsRejected;
                    vehicleTotalFailed += summary.sessionsFailed;

                    logLines.push(`  📅 Fecha: ${dateFormatted}`);
                    logLines.push(`     Archivos: ${summary.filesProcessed}`);
                    logLines.push(`     Sesiones creadas: ${summary.sessionsCreated}`);
                    if (summary.sessionsRejected > 0) {
                        logLines.push(`     Sesiones rechazadas: ${summary.sessionsRejected}`);
                    }
                    if (summary.sessionsFailed > 0) {
                        logLines.push(`     Sesiones fallidas: ${summary.sessionsFailed}`);
                    }
                    if (summary.sessionIds.length > 0) {
                        logLines.push(`     IDs de sesiones: ${summary.sessionIds.join(', ')}`);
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
                if (vehicleTotalFailed > 0) {
                    logLines.push(`     Sesiones fallidas: ${vehicleTotalFailed}`);
                }
            }

            logLines.push('');
            logLines.push('='.repeat(80));
            if (result.errors.length > 0) {
                logLines.push(`⚠️ ERRORES ENCONTRADOS: ${result.errors.length}`);
                logLines.push('='.repeat(80));
                result.errors.forEach((error, idx) => {
                    logLines.push(`  ${idx + 1}. ${error}`);
                });
            }
            logLines.push('='.repeat(80));

            // Escribir archivo de log
            fs.writeFileSync(logFilePath, logLines.join('\n'), 'utf-8');
            logger.info(`📄 Log detallado guardado en: ${logFilePath}`);

            // ✅ NUEVO: Mostrar resumen en consola también
            logger.info('='.repeat(80));
            logger.info('📊 REPORTE DE INGESTA AUTOMÁTICA');
            logger.info('='.repeat(80));
            logger.info(`Archivos procesados: ${result.jobsProcessed}`);
            logger.info(`Archivos completados: ${result.jobsCompleted}`);
            logger.info(`Archivos fallidos: ${result.jobsFailed}`);
            logger.info(`Sesiones creadas: ${totalSesiones}`);
            logger.info(`Sesiones rechazadas: ${totalSesionesRechazadas}`);
            logger.info(`Sesiones fallidas: ${totalSesionesFallidas}`);
            logger.info(`Grupos encontrados: ${gruposProcesados}`);
            logger.info(`Grupos completados: ${gruposCompletados}`);
            logger.info(`Grupos fallidos: ${gruposFallidos}`);
            logger.info('');
            logger.info('📋 RESUMEN POR VEHÍCULO:');
            for (const [vehicleId, summaries] of byVehicle.entries()) {
                const vehicleName = summaries[0].vehicleName || vehicleId;
                const vehicleTotalSessions = summaries.reduce((sum, s) => sum + s.sessionsCreated, 0);
                const vehicleTotalRejected = summaries.reduce((sum, s) => sum + s.sessionsRejected, 0);
                const vehicleTotalFailed = summaries.reduce((sum, s) => sum + s.sessionsFailed, 0);
                logger.info(`  🚚 ${vehicleName} (${vehicleId}): ${vehicleTotalSessions} creadas, ${vehicleTotalRejected} rechazadas, ${vehicleTotalFailed} fallidas`);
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
        } catch (error: any) {
            logger.error('Error en processPendingJobs', error);
            result.errors.push(`Error general: ${error.message}`);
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
        } catch (error: any) {
            return { valid: false, error: error.message };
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
     * NOTA: Los archivos CAN se ignoran en la ingesta automática
     */
    parseFileName(fileName: string): ParsedFileName | null {
        // Ignorar archivos CAN en la ingesta
        if (fileName.toUpperCase().includes('CAN_')) {
            return null;
        }

        // Patrón: TIPO_DOBACKXXX_YYYYMMDD.txt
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

    /**
     * Obtiene o crea un vehículo
     */
    async getOrCreateVehicle(identifier: string, organizationId: string): Promise<any> {
        // Buscar vehículo existente
        let vehicle = await prisma.vehicle.findFirst({
            where: {
                identifier: identifier.toUpperCase(),
                organizationId
            }
        });

        if (vehicle) {
            return vehicle;
        }

        // Crear vehículo automáticamente
        logger.info(`Creando vehículo automáticamente: ${identifier}`, { organizationId });

        vehicle = await prisma.vehicle.create({
            data: {
                name: `Vehículo ${identifier}`,
                model: 'Desconocido',
                licensePlate: identifier,
                identifier: identifier.toUpperCase(),
                organizationId,
                type: 'FIRE_TRUCK',
                status: 'ACTIVE',
                active: true
            }
        });

        // Enviar alerta informativa
        await emailService.sendIngestionAlert({
            alertType: 'VEHICLE_CREATED',
            message: `Vehículo ${identifier} creado automáticamente durante el procesamiento de archivos`,
            vehicleName: vehicle.name,
            vehicleId: vehicle.id,
            severity: 'INFO'
        });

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
        } catch (error: any) {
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
                    logger.warn(`No se pudo parsear nombre de archivo: ${job.fileName}`);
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
                    let vehicle = null;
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

                        // Marcar todos los PENDING del grupo como COMPLETED
                        await prisma.ingestionJob.updateMany({
                            where: {
                                id: { in: pendingJobsInGroup.map(j => j.id) }
                            },
                            data: {
                                status: 'COMPLETED',
                                completedAt: firstCompleted.completedAt || new Date(),
                                sessionIds: sessionIds,
                                startedAt: firstCompleted.startedAt || new Date()
                            }
                        });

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
                } catch (error: any) {
                    const errorMsg = `Error procesando grupo ${groupKey}: ${error.message}`;
                    logger.error(errorMsg, error);
                    result.errors.push(errorMsg);
                }
            }

            logger.info(`✅ Corrección completada: ${result.fixed} archivos corregidos`, {
                fixed: result.fixed,
                errors: result.errors.length
            });

            return result;
        } catch (error: any) {
            logger.error('Error en fixPendingFilesInCompletedGroups', error);
            result.errors.push(`Error general: ${error.message}`);
            return result;
        }
    }
}

// Exportar instancia singleton
export const ingestionService = new IngestionService();

