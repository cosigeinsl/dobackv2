/**
 * 🔄 MASS UPLOAD CONTROLLER - ACTUALIZADO
 * 
 * Ahora usa UnifiedFileProcessorV2 para procesamiento correcto
 * con correlación de sesiones y validación completa.
 * 
 * @version 2.0
 * @date 2025-12-09
 */

import { Request, Response } from 'express';
import { TokenPayload } from '../types/auth';
import { unifiedFileProcessorV2 } from '../services/upload/UnifiedFileProcessorV2';
import { organizationService } from '../services/OrganizationService';
import { logger } from '../utils/logger';
import {
    MASS_UPLOAD_ERROR_CODES,
    sendMassUploadError,
} from '../validation/massUploadSchemas';

interface FileInfo {
    originalname: string;
    buffer: Buffer;
    mimetype: string;
    size: number;
}

export interface MassUploadAuthenticatedRequest extends Request {
    user?: TokenPayload;
    orgId?: string;
}

interface VehicleGroup {
    vehicleName: string;
    date: string;
    files: {
        [type: string]: FileInfo[];
    };
}

export class MassUploadController {
    /**
     * Subida masiva de archivos usando UnifiedFileProcessorV2
     * 
     * ✅ ACTUALIZADO: Ahora usa el procesador unificado moderno
     * - Correlaciona sesiones GPS + Estabilidad + Rotativo
     * - Valida distancia y velocidad
     * - Genera eventos y segmentos automáticamente
     */
    async uploadMultipleFiles(req: MassUploadAuthenticatedRequest, res: Response) {
        try {
            logger.info('📤 Iniciando subida masiva de archivos (UnifiedFileProcessorV2)', {
                user: req.user?.email
            });

            if (!req.orgId) {
                return sendMassUploadError(
                    res,
                    401,
                    MASS_UPLOAD_ERROR_CODES.ORG_REQUIRED,
                    'Organización no resuelta'
                );
            }

            if (!req.user?.id) {
                return sendMassUploadError(
                    res,
                    401,
                    MASS_UPLOAD_ERROR_CODES.USER_REQUIRED,
                    'Usuario no autenticado'
                );
            }

            const files = req.files as Record<string, FileInfo[]>;

            // Contar archivos totales
            let totalFilesReceived = 0;
            for (const [type, fileList] of Object.entries(files)) {
                totalFilesReceived += fileList.length;
                logger.info(`  📁 ${type}: ${fileList.length} archivo(s)`);
            }

            logger.info(`📦 Total archivos recibidos: ${totalFilesReceived}`);

            // Convertir archivos a formato esperado por UnifiedFileProcessorV2
            const archivosParaProcesar: Array<{ nombre: string; buffer: Buffer }> = [];

            for (const [type, fileList] of Object.entries(files)) {
                for (const file of fileList) {
                    archivosParaProcesar.push({
                        nombre: file.originalname,
                        buffer: file.buffer
                    });
                }
            }

            logger.info(`🔄 Procesando ${archivosParaProcesar.length} archivos con UnifiedFileProcessorV2...`);

            const org = await organizationService.getOrganizationSelect(req.orgId!, { formacionHabilitada: true });
            const trainingMode = (org as { formacionHabilitada?: boolean } | null)?.formacionHabilitada === true;

            // ✅ Procesar con UnifiedFileProcessorV2 (correlación correcta)
            const { UPLOAD_CONFIG } = await import('../services/upload/UploadConfig');
            const resultado = await unifiedFileProcessorV2.procesarArchivos(
                archivosParaProcesar,
                req.orgId,
                req.user!.id,
                { ...UPLOAD_CONFIG, ...(trainingMode ? { trainingMode: true } : {}) }
            );

            // Preparar resultados por vehículo para mantener compatibilidad con frontend
            const vehicleResults = this.agruparResultadosPorVehiculo(resultado.sessionDetails || []);

            logger.info(`✅ Procesamiento completado`, {
                archivos: resultado.filesProcessed,
                sesionesCreadas: resultado.sesionesCreadas,
                sesionesOmitidas: resultado.sesionesOmitidas,
                sesionesRechazadas: resultado.sesionesRechazadasPorFiltro
            });

            return res.json({
                success: true,
                message: `Procesamiento completado: ${resultado.sesionesCreadas} sesiones creadas, ${resultado.sesionesOmitidas || 0} omitidas`,
                results: vehicleResults,
                summary: {
                    totalSessionsCreated: resultado.sesionesCreadas,
                    totalFilesProcessed: resultado.filesProcessed,
                    totalVehicles: vehicleResults.length,
                    successfulVehicles: vehicleResults.filter(r => r.success).length,
                    totalSessionsOmitted: resultado.sesionesOmitidas || 0,
                    totalSessionsRejected: resultado.sesionesRechazadasPorFiltro || 0,
                    processingTimeMs: resultado.processingTimeMs
                },
                // Datos adicionales para debug
                estadisticas: resultado.estadisticas,
                problemas: resultado.problemas,
                warnings: resultado.warnings
            });

        } catch (error: unknown) {
            const msg = error instanceof Error ? error.message : 'Error desconocido';
            logger.error('❌ Error en subida masiva:', { error: msg });
            return sendMassUploadError(
                res,
                500,
                MASS_UPLOAD_ERROR_CODES.PROCESSING_FAILED,
                'Error procesando archivos',
                process.env.NODE_ENV === 'production' ? undefined : { cause: msg }
            );
        }
    }

    /**
     * Agrupa los resultados de sessionDetails por vehículo
     * para mantener compatibilidad con el frontend existente
     */
    private agruparResultadosPorVehiculo(sessionDetails: unknown[]): Array<{
        vehicleName: string;
        success: boolean;
        error?: string;
        sessionsCreated: number;
        filesProcessed: number;
        sessionDetails: unknown[];
    }> {
        const vehicleMap = new Map<string, {
            vehicleName: string;
            success: boolean;
            sessionsCreated: number;
            filesProcessed: number;
            sessionDetails: unknown[];
            errors: string[];
        }>();

        for (const sessionRaw of sessionDetails) {
            const session = sessionRaw as { status?: string; reason?: string; archivos?: { estabilidad?: string; gps?: string; rotativo?: string } };
            // Extraer nombre de vehículo del archivo
            const vehicleName = this.extractVehicleName(session);

            if (!vehicleMap.has(vehicleName)) {
                vehicleMap.set(vehicleName, {
                        vehicleName,
            success: true,
                    sessionsCreated: 0,
                    filesProcessed: 0,
                    sessionDetails: [],
                    errors: []
                });
            }

            const vehicle = vehicleMap.get(vehicleName)!;
            vehicle.sessionDetails.push(session);

            if (session.status === 'CREADA') {
                vehicle.sessionsCreated++;
            }

            // Contar archivos únicos procesados
            const archivos = session.archivos || {};
            if (archivos.estabilidad) vehicle.filesProcessed++;
            if (archivos.gps) vehicle.filesProcessed++;
            if (archivos.rotativo) vehicle.filesProcessed++;

            // Registrar errores si los hay
            if (session.status === 'OMITIDA' && session.reason) {
                vehicle.errors.push(session.reason);
            }
        }

        // Convertir a array y marcar éxito/fallo
        return Array.from(vehicleMap.values()).map(v => ({
            vehicleName: v.vehicleName.toUpperCase(),
            success: v.sessionsCreated > 0 || v.errors.length === 0,
            error: v.errors.length > 0 ? v.errors[0] : undefined,
            sessionsCreated: v.sessionsCreated,
            filesProcessed: v.filesProcessed,
            sessionDetails: v.sessionDetails
        }));
    }

    /**
     * Extrae el nombre del vehículo de una sesión procesada
     */
    private extractVehicleName(session: unknown): string {
        // Intentar extraer de los archivos
        const s = session as { archivos?: { estabilidad?: string; gps?: string; rotativo?: string } };
        const archivos = s.archivos || {};
        const fileName = archivos.estabilidad || archivos.gps || archivos.rotativo || '';
        
        // Patrón: TIPO_DOBACK###_YYYYMMDD.txt
        const match = fileName.match(/_(DOBACK\d+)_/i);
        if (match) {
            return match[1].toLowerCase();
        }

        return 'desconocido';
    }
}
