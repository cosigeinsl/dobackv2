
import { EventEmitter } from 'events';
import fs from 'fs';
import { prisma } from '../lib/prisma'; // ✅ SINGLETON DE PRISMA
import { logger } from '../utils/logger';
import {
    parseCANFile,
    parseGPSFile,
    parseRotativoFile,
    parseStabilityFile,
    synchronizeTimestamps
} from '../utils/sessionParsers';
import { AdvancedKPICalculationService } from './AdvancedKPICalculationService';
import { FileInfo, FileWatcherService } from './FileWatcherService';
import { EventDetectorWithGPS } from './EventDetectorWithGPS';
import { UploadPostProcessor } from './upload/UploadPostProcessor';
import { calculateSIF } from '../utils/sifCalculator';

export interface SessionGroup {
    vehicleId: string;
    date: string;
    files: {
        CAN: FileInfo[];
        GPS: FileInfo[];
        ESTABILIDAD: FileInfo[];
        ROTATIVO: FileInfo[];
    };
    organizationId: string;
}

export interface ProcessingResult {
    success: boolean;
    sessionId?: string;
    error?: string;
    filesProcessed: number;
    dataInserted: {
        gps: number;
        stability: number;
        can: number;
        rotativo: number;
    };
    kpisCalculated: boolean;
}

export class AutoSessionProcessor extends EventEmitter {
    private fileWatcher: FileWatcherService;
    private kpiService: AdvancedKPICalculationService;
    private isProcessing: boolean = false;
    private processingQueue: SessionGroup[] = [];

    constructor() {
        super();
        // ✅ Asignar prisma en el constructor para evitar ReferenceError por orden de carga
        this.fileWatcher = new FileWatcherService();
        this.kpiService = new AdvancedKPICalculationService();
        this.setupEventHandlers();
    }

    private setupEventHandlers() {
        this.fileWatcher.on('fileDetected', this.handleFileDetected.bind(this));
        this.on('sessionProcessed', this.handleSessionProcessed.bind(this));
        this.on('sessionError', this.handleSessionError.bind(this));
    }

    /**
     * Inicia el procesamiento automático
     */
    public async startProcessing(basePath: string): Promise<void> {
        logger.info('🚀 Iniciando procesamiento automático de sesiones...');

        // Iniciar monitoreo de archivos
        this.fileWatcher.startWatching(basePath);

        // ❌ DESACTIVADO: No procesar archivos históricos al inicio
        // Solo monitorear nuevos archivos que lleguen
        // await this.processPendingFiles();

        logger.info('✅ Procesamiento automático iniciado (solo archivos nuevos)');
    }

    /**
     * Detiene el procesamiento automático
     */
    public async stopProcessing(): Promise<void> {
        logger.info('🛑 Deteniendo procesamiento automático...');

        this.fileWatcher.stopWatching();
        this.isProcessing = false;

        await prisma.$disconnect();
        logger.info('✅ Procesamiento automático detenido');
    }

    /**
     * Maneja archivos detectados
     */
    private async handleFileDetected(fileInfo: FileInfo): Promise<void> {
        // No loggear cada archivo - solo al procesar sesión completa

        // Agrupar archivos por vehículo y fecha
        await this.groupFiles(fileInfo);

        // Procesar si hay grupos completos
        await this.processCompleteGroups();
    }

    /**
     * Agrupa archivos por vehículo y fecha
     */
    private async groupFiles(fileInfo: FileInfo): Promise<void> {
        // ✅ IGNORAR ARCHIVOS CAN COMPLETAMENTE (no se procesan)
        if (fileInfo.fileType === 'CAN') {
            return;
        }

        const groupKey = `${fileInfo.vehicleId}_${fileInfo.date}`;

        // Buscar grupo existente
        let group = this.processingQueue.find(g =>
            g.vehicleId === fileInfo.vehicleId && g.date === fileInfo.date
        );

        if (!group) {
            // Resolve organizationId from the vehicle record (multi-tenant safe)
            const vehicle = await prisma.vehicle.findFirst({
                where: { id: fileInfo.vehicleId },
                select: { organizationId: true }
            });

            if (!vehicle) {
                logger.warn(`⚠️ Vehículo '${fileInfo.vehicleId}' no encontrado en BD, saltando archivo ${fileInfo.fileName}`);
                return;
            }

            // Crear nuevo grupo
            group = {
                vehicleId: fileInfo.vehicleId,
                date: fileInfo.date,
                files: {
                    CAN: [],
                    GPS: [],
                    ESTABILIDAD: [],
                    ROTATIVO: []
                },
                organizationId: vehicle.organizationId
            };
            this.processingQueue.push(group);
        }

        // Agregar archivo al grupo
        group.files[fileInfo.fileType].push(fileInfo);

        // No loggear cada archivo agregado - solo al procesar sesión completa
    }

    /**
     * Procesa grupos completos de archivos
     */
    private async processCompleteGroups(): Promise<void> {
        if (this.isProcessing) {
            return;
        }

        const completeGroups = this.processingQueue.filter(group =>
            this.isGroupComplete(group)
        );

        if (completeGroups.length === 0) {
            return;
        }

        this.isProcessing = true;

        try {
            for (const group of completeGroups) {
                try {
                    await this.processSessionGroup(group);
                } catch (error) {
                    logger.error(`❌ Error procesando grupo ${group.vehicleId}_${group.date}:`, error);
                    this.emit('sessionError', group, error);
                }
            }
        } finally {
            this.isProcessing = false;
        }
    }

    /**
     * Verifica si un grupo está completo para procesamiento
     * ✅ REQUISITO ESTRICTO: Deben estar TODOS los archivos obligatorios
     */
    private isGroupComplete(group: SessionGroup): boolean {
        // Los 3 tipos obligatorios son: ROTATIVO, GPS, ESTABILIDAD (CAN no se utiliza)
        const hasRotativo = group.files.ROTATIVO.length > 0;
        const hasGPS = group.files.GPS.length > 0;
        const hasEstabilidad = group.files.ESTABILIDAD.length > 0;

        // ✅ Todos los obligatorios deben estar presentes
        return hasRotativo && hasGPS && hasEstabilidad;
    }

    /**
     * Procesa un grupo de archivos como sesión
     */
    private async processSessionGroup(group: SessionGroup): Promise<ProcessingResult> {
        try {
            // Obtener o crear vehículo
            const vehicle = await this.getVehicle(group.vehicleId, group.organizationId);
            if (!vehicle) {
                throw new Error(`Vehículo ${group.vehicleId} no encontrado`);
            }

            logger.info(`🔄 Procesando sesión: ${group.vehicleId} - ${group.date}`);

            // Procesar archivos
            // Verificar si ya existe una sesión para este vehículo y fecha
            // Convertir fecha YYYYMMDD a Date
            const sessionDate = new Date(
                parseInt(group.date.substring(0, 4)), // year
                parseInt(group.date.substring(4, 6)) - 1, // month (0-indexed)
                parseInt(group.date.substring(6, 8)) // day
            );

            const existingSession = await prisma.session.findFirst({
                where: {
                    vehicleId: vehicle.id,
                    startTime: {
                        gte: sessionDate,
                        lt: new Date(sessionDate.getTime() + 24 * 60 * 60 * 1000) // Mismo día
                    }
                }
            });

            if (existingSession) {
                logger.debug(`⏭️ Sesión ya existe para ${group.vehicleId} - ${group.date}, saltando...`);
                // Remover grupo de la cola sin procesar
                const index = this.processingQueue.findIndex(g =>
                    g.vehicleId === group.vehicleId && g.date === group.date
                );
                if (index !== -1) {
                    this.processingQueue.splice(index, 1);
                }
                return {
                    success: true,
                    sessionId: existingSession.id,
                    filesProcessed: 0,
                    dataInserted: { gps: 0, stability: 0, can: 0, rotativo: 0 },
                    kpisCalculated: false
                };
            }

            const processedData = await this.processFiles(group);

            // Minimum data validation — don't create sessions without GPS
            const MIN_GPS_POINTS = 10;
            if (processedData.gpsData.length < MIN_GPS_POINTS) {
                logger.warn(`⚠️ Skipping session for ${group.vehicleId}_${group.date}: only ${processedData.gpsData.length} GPS points (minimum: ${MIN_GPS_POINTS})`);
                this.emit('sessionSkipped', group, `Insufficient GPS data: ${processedData.gpsData.length} points`);
                return {
                    success: false,
                    error: `Insufficient GPS data: ${processedData.gpsData.length} points (minimum: ${MIN_GPS_POINTS})`,
                    filesProcessed: 0,
                    dataInserted: { gps: 0, stability: 0, can: 0, rotativo: 0 },
                    kpisCalculated: false
                };
            }

            // Crear sesión
            const session = await this.createSession(vehicle.id, group.organizationId, processedData);

            // Insertar datos en la base de datos
            await this.insertSessionData(session.id, processedData);

            // ✅ POST-PROCESAMIENTO: Generar eventos de estabilidad y segmentos operacionales
            let segmentsGenerated = 0;
            let eventsGenerated = 0;
            try {
                const postProcessResult = await UploadPostProcessor.process([session.id]);
                segmentsGenerated = postProcessResult.segmentsGenerated;
                eventsGenerated = postProcessResult.eventsGenerated;
                try {
                    const { processSessionsWithAdvancedViolations } = await import('./SpeedViolationPostProcessor');
                    await processSessionsWithAdvancedViolations([session.id]);
                } catch (violationError: unknown) {
                    logger.error(`Speed violation post-processing failed for session ${session.id}`, {
                        sessionId: session.id,
                        error: violationError instanceof Error ? violationError.message : String(violationError)
                    });
                }
            } catch (postProcessError: unknown) {
                logger.error(`⚠️ Error en post-procesamiento para sesión ${session.id}:`, postProcessError);
                // Continuar aunque falle el post-procesamiento (compatibilidad hacia atrás)
            }

            // ✅ ACTUALIZADO: Usar detector canónico EventDetectorWithGPS (fallback si UploadPostProcessor no generó eventos)
            if (processedData.stabilityData.length > 0 && eventsGenerated === 0) {
                try {
                    const eventDetector = new EventDetectorWithGPS();
                    const resultado = await eventDetector.detectarYGuardarEventos(session.id);
                    logger.info(`Eventos generados (fallback): ${resultado.guardados} de ${resultado.total} detectados`);
                } catch (eventError) {
                    logger.warn(`⚠️ Error generando eventos de estabilidad (fallback):`, eventError);
                }
            }

            // Calcular KPIs avanzados (después de generar segmentos operacionales)
            let kpisCalculated = false;
            try {
                const year = parseInt(group.date.substring(0, 4));
                const month = parseInt(group.date.substring(4, 6)) - 1;
                const day = parseInt(group.date.substring(6, 8));
                const sessionDate = new Date(year, month, day);
                await this.kpiService.calculateAndStoreDailyKPIs(vehicle.id, sessionDate, group.organizationId);
                kpisCalculated = true;
            } catch (kpiError) {
                logger.error(`⚠️ Error calculando KPIs para ${group.vehicleId}:`, kpiError);
            }

            // Marcar archivos como procesados
            this.markFilesAsProcessed(group, session.id);

            const result: ProcessingResult = {
                success: true,
                sessionId: session.id,
                filesProcessed: this.countFilesInGroup(group),
                dataInserted: {
                    gps: processedData.gpsData.length,
                    stability: processedData.stabilityData.length,
                    can: processedData.canData.length,
                    rotativo: processedData.rotativoData.length
                },
                kpisCalculated
            };

            this.emit('sessionProcessed', group, result);
            logger.info(`✅ Sesión procesada: ${group.vehicleId} - ${group.date} | GPS: ${processedData.gpsData.length}, EST: ${processedData.stabilityData.length}, ROT: ${processedData.rotativoData.length} | Segmentos: ${segmentsGenerated}, Eventos: ${eventsGenerated}, KPIs: ${kpisCalculated ? 'OK' : 'NO'}`);

            return result;

        } catch (error) {
            logger.error(`❌ Error procesando grupo ${group.vehicleId}_${group.date}:`, error);

            const result: ProcessingResult = {
                success: false,
                error: error instanceof Error ? error.message : 'Error desconocido',
                filesProcessed: 0,
                dataInserted: { gps: 0, stability: 0, can: 0, rotativo: 0 },
                kpisCalculated: false
            };

            this.emit('sessionError', group, result);
            return result;
        }
    }

    /**
     * Obtiene un vehículo por ID y organización
     * Si no existe, lo crea automáticamente
     */
    private async getVehicle(vehicleId: string, organizationId: string) {
        // Buscar vehículo existente
        let vehicle = await prisma.vehicle.findFirst({
            where: {
                name: vehicleId,
                organizationId: organizationId
            }
        });

        // Si no existe, crear automáticamente
        if (!vehicle) {
            logger.info(`🚗 Vehículo ${vehicleId} no encontrado, creando automáticamente...`);
            
            vehicle = await prisma.vehicle.create({
                data: {
                    name: vehicleId,
                    Organization: { connect: { id: organizationId } },
                    type: 'FIRE_TRUCK',
                    status: 'ACTIVE',
                    licensePlate: vehicleId,
                    identifier: vehicleId,
                    brand: 'Desconocida',
                    model: 'Desconocido',
                    updatedAt: new Date()
                }
            });

            logger.info(`✅ Vehículo ${vehicleId} creado automáticamente`);
        }

        return vehicle;
    }

    /**
     * Procesa archivos de un grupo
     */
    private async processFiles(group: SessionGroup): Promise<{
        gpsData: Record<string, unknown>[];
        stabilityData: Record<string, unknown>[];
        canData: Record<string, unknown>[];
        rotativoData: Record<string, unknown>[];
    }> {
        const descartes: Record<string, Record<string, unknown>[]> = {
            CAN: [],
            GPS: [],
            ESTABILIDAD: [],
            ROTATIVO: []
        };

        // Procesar archivos GPS
        const gpsData: Record<string, unknown>[] = [];
        for (const fileInfo of group.files.GPS) {
            try {
                const buffer = fs.readFileSync(fileInfo.filePath);
                const result = parseGPSFile(buffer, descartes);
                const data = result.sessions.flatMap(s => s.data);
                gpsData.push(...(data as unknown as Record<string, unknown>[]));
                logger.debug(`📍 Procesados ${data.length} puntos GPS de ${fileInfo.fileName}`);
            } catch (error) {
                logger.error(`❌ Error procesando GPS ${fileInfo.fileName}:`, error);
            }
        }

        // Procesar archivos de estabilidad
        const stabilityData: Record<string, unknown>[] = [];
        for (const fileInfo of group.files.ESTABILIDAD) {
            try {
                const buffer = fs.readFileSync(fileInfo.filePath);
                const result = parseStabilityFile(buffer, descartes);
                const data = result.sessions.flatMap(s => s.data);
                stabilityData.push(...(data as unknown as Record<string, unknown>[]));
                logger.debug(`⚖️ Procesados ${data.length} puntos de estabilidad de ${fileInfo.fileName}`);
            } catch (error) {
                logger.error(`❌ Error procesando estabilidad ${fileInfo.fileName}:`, error);
            }
        }

        // Procesar archivos CAN
        const canData: Record<string, unknown>[] = [];
        for (const fileInfo of group.files.CAN) {
            try {
                const buffer = fs.readFileSync(fileInfo.filePath);
                const result = parseCANFile(buffer, descartes);
                const data = result.sessions.flatMap(s => s.data);
                canData.push(...(data as unknown as Record<string, unknown>[]));
                logger.debug(`🚗 Procesados ${data.length} frames CAN de ${fileInfo.fileName}`);
            } catch (error) {
                logger.error(`❌ Error procesando CAN ${fileInfo.fileName}:`, error);
            }
        }

        // Procesar archivos rotativo
        const rotativoData: Record<string, unknown>[] = [];
        for (const fileInfo of group.files.ROTATIVO) {
            try {
                const buffer = fs.readFileSync(fileInfo.filePath);
                const result = parseRotativoFile(buffer, descartes);
                const data = result.sessions.flatMap(s => s.data);
                rotativoData.push(...(data as unknown as Record<string, unknown>[]));
                logger.debug(`🔄 Procesados ${data.length} puntos rotativo de ${fileInfo.fileName}`);
            } catch (error) {
                logger.error(`❌ Error procesando rotativo ${fileInfo.fileName}:`, error);
            }
        }

        // Sincronizar timestamps entre GPS y estabilidad
        const { gpsData: syncedGpsData, stabilityData: syncedStabilityData } =
            synchronizeTimestamps(
                gpsData as unknown as Parameters<typeof synchronizeTimestamps>[0],
                stabilityData as unknown as Parameters<typeof synchronizeTimestamps>[1]
            );

        return {
            gpsData: syncedGpsData as unknown as Record<string, unknown>[],
            stabilityData: syncedStabilityData as unknown as Record<string, unknown>[],
            canData,
            rotativoData
        };
    }

    /**
     * Crea una sesión en la base de datos
     */
    private async createSession(vehicleId: string, organizationId: string, data: { gpsData: Array<{ timestamp?: unknown }>; stabilityData: Array<{ timestamp?: unknown }>; canData: Array<{ timestamp?: unknown }>; rotativoData: Array<{ timestamp?: unknown }> }) {
        // Obtener timestamps globales
        let minTimestamp: number | null = null;
        let maxTimestamp: number | null = null;

        const allData = [data.gpsData, data.stabilityData, data.canData, data.rotativoData];
        for (const arr of allData) {
            for (const d of arr) {
                const ts = this.getTimestamp(d.timestamp as string | Date);
                if (!isNaN(ts)) {
                    if (minTimestamp === null || ts < minTimestamp) minTimestamp = ts;
                    if (maxTimestamp === null || ts > maxTimestamp) maxTimestamp = ts;
                }
            }
        }

        if (minTimestamp === null || maxTimestamp === null) {
            throw new Error('No se encontraron timestamps válidos en los datos');
        }

        const startTime = new Date(minTimestamp);
        const endTime = new Date(maxTimestamp);

        // Obtener el último número de sesión con retry para race conditions (P2002)
        const MAX_RETRIES = 3;
        for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
            try {
                const lastSession = await prisma.session.findFirst({
                    where: { vehicleId },
                    orderBy: { sessionNumber: 'desc' }
                });

                const sessionNumber = lastSession ? lastSession.sessionNumber + 1 : 1;

                // Crear sesión
                const session = await prisma.session.create({
                    data: {
                        vehicleId,
                        userId: 'system', // Usuario del sistema
                        organizationId,
                        startTime,
                        endTime,
                        sessionNumber,
                        sequence: 1,
                        updatedAt: new Date(),
                        source: 'automatic'
                    }
                });

                logger.debug(`✅ Sesión creada: ${session.id} (número: ${sessionNumber})`);
                return session;
            } catch (error: unknown) {
                if (error instanceof Error && 'code' in error && (error as { code: string }).code === 'P2002' && attempt < MAX_RETRIES - 1) {
                    logger.warn(`Session number conflict for vehicle ${vehicleId}, retrying (attempt ${attempt + 1})`);
                    continue;
                }
                throw error;
            }
        }
        // TypeScript requiere un return explícito aunque el loop siempre retorna o lanza
        throw new Error(`No se pudo crear la sesión para vehículo ${vehicleId} después de ${MAX_RETRIES} intentos`);
    }

    /**
     * Inserta datos de la sesión en la base de datos
     */
    private async insertSessionData(sessionId: string, data: { gpsData: Record<string, unknown>[]; stabilityData: Record<string, unknown>[]; canData: Record<string, unknown>[]; rotativoData: Record<string, unknown>[] }): Promise<void> {
        // Insertar datos GPS
        if (data.gpsData.length > 0) {
            logger.debug(`📍 Insertando ${data.gpsData.length} puntos GPS`);

            for (let i = 0; i < data.gpsData.length; i += 1000) {
                const batch = data.gpsData.slice(i, i + 1000).map((point) => ({
                    sessionId,
                    timestamp: point.timestamp as string | Date,
                    latitude: point.latitude,
                    longitude: point.longitude,
                    altitude: point.altitude,
                    speed: point.speed,
                    satellites: point.satellites || 0,
                    hdop: point.hdop || null,
                    fix: point.fix?.toString() || null,
                    heading: point.heading || null,
                    accuracy: point.accuracy || null,
                    createdAt: new Date(),
                    updatedAt: new Date()
                }));

                await prisma.gpsMeasurement.createMany({
                    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- Prisma Without<> discriminated union, batch built from parsed Record<string,unknown>
                    data: batch as any,
                    skipDuplicates: true
                });
            }
        }

        // Insertar datos de estabilidad
        if (data.stabilityData.length > 0) {
            logger.debug(`⚖️ Insertando ${data.stabilityData.length} puntos de estabilidad`);

            for (let i = 0; i < data.stabilityData.length; i += 1000) {
                const batch = data.stabilityData
                    .slice(i, i + 1000)
                    .filter((point) => {
                        const requiredFields = ['ax', 'ay', 'az', 'gx', 'gy', 'gz'];
                        return requiredFields.every(field =>
                            point[field] !== undefined && point[field] !== null
                        );
                    })
                    .map((point) => {
                        // ✅ NUEVO: Calcular SIF si no está presente
                        let sif = point.sif ?? null;
                        if (sif === null && point.ay !== undefined && point.az !== undefined) {
                            const sifResult = calculateSIF({
                                ay: Number(point.ay),
                                az: Number(point.az),
                                k1: 1.15,
                                k4: 1.1,
                                h: 1.3
                            });
                            sif = sifResult?.sif ?? null;
                        }

                        return {
                            sessionId,
                            timestamp: new Date(point.timestamp as string | number | Date),
                            ax: Number(point.ax),
                            ay: Number(point.ay),
                            az: Number(point.az),
                            gx: Number(point.gx),
                            gy: Number(point.gy),
                            gz: Number(point.gz),
                            si: point.si ? Number(point.si) : 0,
                            sif,  // ✅ NUEVO: SIF calculado o del punto
                            accmag: point.accmag ? Number(point.accmag) : 0,
                            createdAt: new Date(),
                            updatedAt: new Date()
                        };
                    });

                if (batch.length > 0) {
                    await prisma.stabilityMeasurement.createMany({
                        // eslint-disable-next-line @typescript-eslint/no-explicit-any -- Prisma Without<> discriminated union, batch built from parsed Record<string,unknown>
                    data: batch as any,
                        skipDuplicates: true
                    });
                }
            }
        }

        // Insertar datos CAN
        if (data.canData.length > 0) {
            logger.debug(`🚗 Insertando ${data.canData.length} frames CAN`);

            for (let i = 0; i < data.canData.length; i += 1000) {
                const batch = data.canData.slice(i, i + 1000).map((point) => ({
                    sessionId,
                    timestamp: typeof point.timestamp === 'string'
                        ? this.parseTimestamp(point.timestamp)
                        : new Date(point.timestamp as string | number | Date),
                    engineRpm: point.engineRpm,
                    vehicleSpeed: point.vehicleSpeed,
                    fuelSystemStatus: point.fuelSystemStatus,
                    createdAt: new Date(),
                    updatedAt: new Date()
                })).filter((p) => p.timestamp !== null);

                await prisma.canMeasurement.createMany({
                    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- Prisma Without<> discriminated union, batch built from parsed Record<string,unknown>
                    data: batch as any,
                    skipDuplicates: true
                });
            }
        }

        // Insertar datos rotativo
        if (data.rotativoData.length > 0) {
            logger.debug(`🔄 Insertando ${data.rotativoData.length} puntos rotativo`);

            for (let i = 0; i < data.rotativoData.length; i += 1000) {
                const batch = data.rotativoData.slice(i, i + 1000).map((point) => ({
                    sessionId,
                    timestamp: typeof point.timestamp === 'string'
                        ? this.parseTimestamp(point.timestamp)
                        : point.timestamp as string | Date,
                    state: (point.state as { toString(): string }).toString(),
                    createdAt: new Date(),
                    updatedAt: new Date()
                })).filter((p) => p.timestamp !== null);

                await prisma.rotativoMeasurement.createMany({
                    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- Prisma Without<> discriminated union, batch built from parsed Record<string,unknown>
                    data: batch as any,
                    skipDuplicates: true
                });
            }
        }
    }

    /**
     * Marca archivos como procesados
     */
    private markFilesAsProcessed(group: SessionGroup, sessionId: string): void {
        for (const fileType of ['CAN', 'GPS', 'ESTABILIDAD', 'ROTATIVO'] as const) {
            for (const fileInfo of group.files[fileType]) {
                this.fileWatcher.emit('fileProcessed', fileInfo, sessionId);
            }
        }
    }

    /**
     * Cuenta archivos en un grupo
     */
    private countFilesInGroup(group: SessionGroup): number {
        return group.files.CAN.length +
            group.files.GPS.length +
            group.files.ESTABILIDAD.length +
            group.files.ROTATIVO.length;
    }

    /**
     * Procesa archivos pendientes
     */
    private async processPendingFiles(): Promise<void> {
        const pendingFiles = this.fileWatcher.getPendingFiles();

        if (pendingFiles.length > 0) {
            logger.info(`📋 Procesando ${pendingFiles.length} archivos pendientes...`);

            for (const fileInfo of pendingFiles) {
                await this.groupFiles(fileInfo);
            }

            await this.processCompleteGroups();
        }
    }

    /**
     * Maneja sesiones procesadas exitosamente
     */
    private handleSessionProcessed(group: SessionGroup, result: ProcessingResult): void {
        logger.info(`✅ Sesión procesada: ${group.vehicleId}_${group.date} (${result.sessionId})`);

        // Remover grupo de la cola
        const index = this.processingQueue.findIndex(g =>
            g.vehicleId === group.vehicleId && g.date === group.date
        );
        if (index !== -1) {
            this.processingQueue.splice(index, 1);
        }
    }

    /**
     * Maneja errores de procesamiento
     */
    private handleSessionError(group: SessionGroup, error: unknown): void {
        logger.error(`❌ Error en sesión: ${group.vehicleId}_${group.date}`, error);
    }

    /**
     * Obtiene timestamp como número
     */
    private getTimestamp(timestamp: string | Date): number {
        if (timestamp instanceof Date) {
            return timestamp.getTime();
        }
        const parsed = this.parseTimestamp(timestamp);
        return parsed ? parsed.getTime() : 0;
    }

    /**
     * Parsea timestamps en múltiples formatos
     */
    private parseTimestamp(timestampStr: string): Date | null {
        try {
            const date = new Date(timestampStr);
            if (!isNaN(date.getTime())) {
                return date;
            }

            // dd/mm/yyyy hh:mm:ss
            const match1 = timestampStr.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4}) (\d{1,2}):(\d{2}):(\d{2})$/);
            if (match1) {
                const [, day, month, year, hour, minute, second] = match1;
                return new Date(parseInt(year), parseInt(month) - 1, parseInt(day), parseInt(hour), parseInt(minute), parseInt(second));
            }

            // dd/mm/yyyy hh:mm:ssAM/PM
            const match2 = timestampStr.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4}) (\d{1,2}):(\d{2}):(\d{2})(AM|PM)$/);
            if (match2) {
                const [, day, month, year, hour, minute, second, ampm] = match2;
                let hour24 = parseInt(hour);
                if (ampm === 'PM' && hour24 !== 12) hour24 += 12;
                if (ampm === 'AM' && hour24 === 12) hour24 = 0;
                return new Date(parseInt(year), parseInt(month) - 1, parseInt(day), hour24, parseInt(minute), parseInt(second));
            }

            logger.warn(`⚠️ Timestamp no reconocido, descartando measurement: "${timestampStr}"`);
            return null;
        } catch (error) {
            logger.warn(`⚠️ Error parseando timestamp, descartando measurement: "${timestampStr}"`);
            return null;
        }
    }

    /**
     * Obtiene estadísticas del procesamiento
     */
    public getStats(): {
        isProcessing: boolean;
        queueLength: number;
        fileWatcherStats: unknown;
    } {
        return {
            isProcessing: this.isProcessing,
            queueLength: this.processingQueue.length,
            fileWatcherStats: this.fileWatcher.getStats()
        };
    }
}