import { EventEmitter } from 'events';
import fs from 'fs';
import path from 'path';
import { logger } from '../utils/logger';

export interface FileInfo {
    filePath: string;
    fileName: string;
    vehicleId: string;
    fileType: 'CAN' | 'GPS' | 'ESTABILIDAD' | 'ROTATIVO';
    date: string;
    sequence: number;
    size: number;
    lastModified: Date;
}

export interface ProcessedFile {
    fileInfo: FileInfo;
    processed: boolean;
    processedAt?: Date;
    error?: string;
    sessionId?: string;
}

export class FileWatcherService extends EventEmitter {
    private watchPaths: string[] = [];
    private processedFiles: Map<string, ProcessedFile> = new Map();
    private isWatching: boolean = false;
    private watchers: Map<string, fs.FSWatcher> = new Map();

    constructor() {
        super();
        this.setupEventHandlers();
    }

    private setupEventHandlers() {
        // Los eventos son manejados por AutoSessionProcessor
        // No es necesario handlers internos adicionales
        this.on('fileProcessed', this.handleFileProcessed.bind(this));
        this.on('fileError', this.handleFileError.bind(this));
    }

    /**
     * Inicia el monitoreo de directorios
     */
    public startWatching(basePath: string): void {
        if (this.isWatching) {
            logger.warn('FileWatcherService ya está monitoreando archivos');
            return;
        }

        // ✅ Reducir log de inicio
        logger.debug(`🔍 Iniciando monitoreo de archivos en: ${basePath}`);

        // Buscar todas las organizaciones
        const organizations = this.findOrganizations(basePath);

        // ✅ Acumular estadísticas totales para resumen
        let totalFilesScanned = 0;
        const totalFilesByType: Record<string, number> = {};

        for (const orgPath of organizations) {
            const orgStats = this.watchPath(orgPath);
            if (orgStats) {
                totalFilesScanned += orgStats.total;
                Object.keys(orgStats.byType).forEach(type => {
                    totalFilesByType[type] = (totalFilesByType[type] || 0) + orgStats.byType[type];
                });
            }
        }

        this.isWatching = true;
        
        // ✅ Mostrar resumen conciso al final
        if (totalFilesScanned > 0) {
            logger.info(`📊 Ingesta iniciada: ${totalFilesScanned} archivos detectados en ${organizations.length} organizaciones`, {
                porTipo: totalFilesByType,
                organizaciones: organizations.length
            });
        } else {
            logger.debug(`✅ Monitoreo iniciado en ${organizations.length} organizaciones`);
        }
    }

    /**
     * Detiene el monitoreo de archivos
     */
    public stopWatching(): void {
        if (!this.isWatching) {
            logger.warn('FileWatcherService no está monitoreando archivos');
            return;
        }

        logger.info('🛑 Deteniendo monitoreo de archivos...');

        for (const [path, watcher] of this.watchers) {
            watcher.close();
            logger.info(`📁 Detenido monitoreo en: ${path}`);
        }

        this.watchers.clear();
        this.isWatching = false;
        logger.info('✅ Monitoreo detenido');
    }

    /**
     * Busca organizaciones en el directorio base
     */
    private findOrganizations(basePath: string): string[] {
        const organizations: string[] = [];

        try {
            const items = fs.readdirSync(basePath, { withFileTypes: true });

            for (const item of items) {
                if (item.isDirectory()) {
                    const orgPath = path.join(basePath, item.name);
                    organizations.push(orgPath);
                    // ✅ Reducir log - solo en modo debug
                    logger.debug(`📁 Organización encontrada: ${item.name}`);
                }
            }
        } catch (error) {
            logger.error(`❌ Error buscando organizaciones en ${basePath}:`, error);
        }

        return organizations;
    }

    /**
     * Configura el monitoreo de un directorio específico
     * @returns Estadísticas de archivos procesados o null
     */
    private watchPath(orgPath: string): { total: number; byType: Record<string, number> } | null {
        try {
            const watcher = fs.watch(orgPath, { recursive: true }, (eventType, filename) => {
                if (filename && eventType === 'rename') {
                    const fullPath = path.join(orgPath, filename);
                    this.processFile(fullPath);
                }
            });

            this.watchers.set(orgPath, watcher);

            // Procesar archivos existentes y obtener estadísticas
            return this.processExistingFiles(orgPath);

        } catch (error) {
            logger.error(`❌ Error configurando monitoreo en ${orgPath}:`, error);
            return null;
        }
    }

    /**
     * Procesa archivos existentes en el directorio
     * @returns Estadísticas de archivos procesados
     */
    private processExistingFiles(orgPath: string): { total: number; byType: Record<string, number> } {
        try {
            const vehicles = this.findVehicles(orgPath);
            // ✅ Acumular estadísticas para mostrar resumen
            let totalFiles = 0;
            const filesByType: Record<string, number> = {};

            for (const vehiclePath of vehicles) {
                const fileTypes = ['CAN', 'GPS', 'estabilidad', 'ROTATIVO'];

                for (const fileType of fileTypes) {
                    const typePath = path.join(vehiclePath, fileType);

                    if (fs.existsSync(typePath)) {
                        const files = fs.readdirSync(typePath);

                        for (const file of files) {
                            const filePath = path.join(typePath, file);
                            const fileInfo = this.analyzeFile(filePath);
                            
                            if (fileInfo) {
                                totalFiles++;
                                filesByType[fileInfo.fileType] = (filesByType[fileInfo.fileType] || 0) + 1;
                                // Emitir evento sin loggear individualmente
                                this.emit('fileDetected', fileInfo);
                            }
                        }
                    }
                }
            }

            // ✅ Retornar estadísticas (el resumen se mostrará en startWatching)
            return { total: totalFiles, byType: filesByType };
        } catch (error) {
            logger.error(`❌ Error procesando archivos existentes en ${orgPath}:`, error);
            return { total: 0, byType: {} };
        }
    }

    /**
     * Busca vehículos en una organización
     */
    private findVehicles(orgPath: string): string[] {
        const vehicles: string[] = [];

        try {
            const items = fs.readdirSync(orgPath, { withFileTypes: true });

            for (const item of items) {
                if (item.isDirectory() && item.name.startsWith('doback')) {
                    const vehiclePath = path.join(orgPath, item.name);
                    vehicles.push(vehiclePath);
                }
            }
        } catch (error) {
            logger.error(`❌ Error buscando vehículos en ${orgPath}:`, error);
        }

        return vehicles;
    }

    /**
     * Procesa un archivo detectado
     */
    private processFile(filePath: string): void {
        try {
            // Verificar que el archivo existe y no es un directorio
            const stats = fs.statSync(filePath);
            if (!stats.isFile()) {
                return;
            }

            // Verificar que no esté ya procesado
            const fileKey = this.getFileKey(filePath);
            if (this.processedFiles.has(fileKey)) {
                return;
            }

            // Analizar el archivo
            const fileInfo = this.analyzeFile(filePath);
            if (!fileInfo) {
                // No loggear - ya se maneja en analyzeFile si es necesario
                return;
            }

            // ✅ No loggear archivos individuales - solo emitir evento silenciosamente
            // El resumen se mostrará en processExistingFiles o en IngestionService
            this.emit('fileDetected', fileInfo);

        } catch (error) {
            logger.error(`❌ Error procesando archivo ${filePath}:`, error);
        }
    }

    /**
     * Analiza un archivo y extrae información
     * Formato esperado: TIPO_DOBACK###_YYYYMMDD.txt (SIN número de secuencia)
     */
    private analyzeFile(filePath: string): FileInfo | null {
        try {
            const fileName = path.basename(filePath);
            const stats = fs.statSync(filePath);

            // ✅ FILTRAR COMPLETAMENTE ANTES DE CUALQUIER OPERACIÓN (no se procesan):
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

            // Formato: TIPO_DOBACK###_YYYYMMDD.txt (sin secuencia)
            // También acepta formato con secuencia _YYYYMMDD_N.txt pero lo ignora silenciosamente
            const match = fileName.match(/^([A-Z_]+)_DOBACK(\d+)_(\d{8})(?:_(\d+))?\.txt$/);

            if (!match) {
                // Ignorar archivos temporales y ocultos
                if (fileName.endsWith('.tmp') || fileName.startsWith('.')) {
                    return null;
                }
                // ✅ SUPRIMIR WARNING: Archivos con formato _YYYYMMDD_N.txt se descartan silenciosamente
                // Solo loggear si realmente no coincide con ningún patrón conocido
                const hasSequencePattern = fileName.match(/^([A-Z_]+)_DOBACK(\d+)_(\d{8})_\d+\.txt$/);
                if (!hasSequencePattern) {
                    // Solo loggear si no es un archivo con secuencia (que se descarta)
                    logger.warn(`⚠️ Formato de archivo no reconocido: ${fileName}`);
                }
                return null;
            }

            const [, fileTypeStr, vehicleId, dateStr, sequenceStr] = match;

            // ✅ Si tiene secuencia (_N.txt), ignorarlo silenciosamente (se descartan)
            if (sequenceStr !== undefined) {
                return null;
            }

            // Mapear tipo de archivo
            let fileType: FileInfo['fileType'];
            switch (fileTypeStr) {
                case 'CAN':
                    // ✅ CAN ya se ignora arriba, pero por seguridad retornar null
                    return null;
                case 'GPS':
                    fileType = 'GPS';
                    break;
                case 'ESTABILIDAD':
                    fileType = 'ESTABILIDAD';
                    break;
                case 'ROTATIVO':
                    fileType = 'ROTATIVO';
                    break;
                default:
                    logger.warn(`⚠️ Tipo de archivo no reconocido: ${fileTypeStr}`);
                    return null;
            }

            return {
                filePath,
                fileName,
                vehicleId: `DOBACK${vehicleId}`,
                fileType,
                date: dateStr,
                sequence: 0, // Siempre 0 porque no hay secuencia
                size: stats.size,
                lastModified: stats.mtime
            };

        } catch (error) {
            logger.error(`❌ Error analizando archivo ${filePath}:`, error);
            return null;
        }
    }

    /**
     * Genera una clave única para el archivo
     */
    private getFileKey(filePath: string): string {
        return path.basename(filePath);
    }

    /**
     * Maneja archivos detectados
     */
    private handleFileDetected(fileInfo: FileInfo): void {
        // No loggear aquí - el AutoSessionProcessor ya loggea
        
        // Marcar como pendiente de procesamiento
        this.processedFiles.set(this.getFileKey(fileInfo.filePath), {
            fileInfo,
            processed: false
        });
    }

    /**
     * Maneja archivos procesados exitosamente
     */
    private handleFileProcessed(fileInfo: FileInfo, sessionId?: string): void {
        logger.info(`✅ Archivo procesado: ${fileInfo.fileName}`);

        this.processedFiles.set(this.getFileKey(fileInfo.filePath), {
            fileInfo,
            processed: true,
            processedAt: new Date(),
            sessionId
        });
    }

    /**
     * Maneja errores de procesamiento
     */
    private handleFileError(fileInfo: FileInfo, error: string): void {
        logger.error(`❌ Error procesando archivo: ${fileInfo.fileName} - ${error}`);

        this.processedFiles.set(this.getFileKey(fileInfo.filePath), {
            fileInfo,
            processed: false,
            error
        });
    }

    /**
     * Obtiene estadísticas del procesamiento
     */
    public getStats(): {
        totalFiles: number;
        processedFiles: number;
        pendingFiles: number;
        errorFiles: number;
        filesByType: Record<string, number>;
    } {
        const stats = {
            totalFiles: this.processedFiles.size,
            processedFiles: 0,
            pendingFiles: 0,
            errorFiles: 0,
            filesByType: {} as Record<string, number>
        };

        for (const [, file] of this.processedFiles) {
            if (file.processed) {
                stats.processedFiles++;
            } else if (file.error) {
                stats.errorFiles++;
            } else {
                stats.pendingFiles++;
            }

            const type = file.fileInfo.fileType;
            stats.filesByType[type] = (stats.filesByType[type] || 0) + 1;
        }

        return stats;
    }

    /**
     * Obtiene archivos pendientes de procesamiento
     */
    public getPendingFiles(): FileInfo[] {
        const pending: FileInfo[] = [];

        for (const [, file] of this.processedFiles) {
            if (!file.processed && !file.error) {
                pending.push(file.fileInfo);
            }
        }

        return pending;
    }

    /**
     * Obtiene archivos con errores
     */
    public getErrorFiles(): ProcessedFile[] {
        const errors: ProcessedFile[] = [];

        for (const [, file] of this.processedFiles) {
            if (file.error) {
                errors.push(file);
            }
        }

        return errors;
    }
}