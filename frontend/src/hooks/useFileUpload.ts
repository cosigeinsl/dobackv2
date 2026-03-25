import { useState } from 'react';
import { UPLOAD_ENDPOINTS } from '../config/api';
import { apiService } from '../services/api';
import { formatUploadApiAxiosError, formatUploadApiErrorBody } from '../utils/uploadApiErrorMessage';
import { logger } from '../utils/logger';
import { FEATURE_FLAGS, isFeatureEnabled } from '../config/features';

export interface UploadResult {
    totalFiles: number;
    vehicleGroups: number;
    results: Array<{
        vehicleId: string;
        date: string;
        files: {
            [key: string]: {
                fileName: string;
                sessionsCount: number;
                measurementsCount: number;
                fileSize: number;
            };
        };
        sessions: {
            [key: string]: Array<{
                sessionNumber: number;
                startTime: string;
                measurementsCount: number;
            }>;
        };
        totalSessions: number;
        totalMeasurements: number;
    }>;
    errors?: Array<{
        file: string;
        error: string;
    }>;
}

/** Transforma respuesta de upload-unified a formato UploadResult para compatibilidad UI */
export function transformUploadUnifiedResponse(
    raw: Record<string, unknown>,
    filesCount: number
): UploadResult {
    const rawData = raw?.data as Record<string, unknown> | undefined;
    const rawResults = raw?.results as { sessionDetails?: unknown[] }[] | undefined;
    const sessionDetails = (raw?.sessionDetails ?? rawData?.sessionDetails ?? rawResults?.[0]?.sessionDetails ?? []) as Record<string, unknown>[];
    const problemas = (rawData?.problemas ?? raw?.problemas ?? []) as unknown[];

    const byVehicle = new Map<string, { date: string; sessions: Record<string, unknown>[] }>();
    for (const s of sessionDetails) {
        const vid = String(s.vehicleIdentifier || s.vehicle_id || 'Desconocido');
        const date = s.startTime ? new Date(s.startTime as string).toISOString().slice(0, 10) : '';
        if (!byVehicle.has(vid)) byVehicle.set(vid, { date, sessions: [] });
        const entry = byVehicle.get(vid);
        if (entry) entry.sessions.push(s);
    }

    const results: UploadResult['results'] = Array.from(byVehicle.entries()).map(([vehicleId, { date, sessions }]) => {
        const totalMeasurements = sessions.reduce((sum, s) => sum + ((s.measurements as number) || 0), 0);
        const files: Record<string, { fileName: string; sessionsCount: number; measurementsCount: number; fileSize: number }> = {};
        ['estabilidad', 'gps', 'rotativo'].forEach((t) => {
            files[t] = { fileName: 'Procesado', sessionsCount: sessions.length, measurementsCount: totalMeasurements, fileSize: 0 };
        });
        return {
            vehicleId,
            date,
            files,
            sessions: {},
            totalSessions: sessions.length,
            totalMeasurements
        };
    });

    return {
        totalFiles: filesCount,
        vehicleGroups: results.length || 1,
        results: results.length > 0 ? results : [{
            vehicleId: 'Varios',
            date: new Date().toISOString().slice(0, 10),
            files: {},
            sessions: {},
            totalSessions: (raw?.totalSaved ?? rawData?.sesionesCreadas ?? 0) as number,
            totalMeasurements: ((rawData?.estadisticas as Record<string, unknown>)?.totalMediciones ?? 0) as number
        }],
        errors: problemas.length > 0 ? (problemas as { archivo?: string; file?: string; error?: string; message?: string }[]).map((p) => ({ file: p.archivo || p.file || 'archivo', error: p.error || p.message || '' })) : undefined
    };
}

export const useFileUpload = () => {
    const [uploading, setUploading] = useState(false);
    const [uploadResult, setUploadResult] = useState<UploadResult | null>(null);
    const [uploadError, setUploadError] = useState<string | null>(null);

    const uploadFiles = async (files: File[]) => {
        if (files.length === 0) return;

        setUploading(true);
        setUploadError(null);

        try {
            // ✅ MEJORA: Limpieza BD solo si feature flag está activo (testing/dev)
            if (isFeatureEnabled('allowDatabaseCleanup')) {
                logger.warn('🧹 [TESTING MODE] Limpiando base de datos antes de subir archivos...');
                try {
                    const cleanResponse = await apiService.post('/api/clean-all-sessions', {});
                    if (cleanResponse.success) {
                        logger.info('✅ Base de datos limpiada correctamente', cleanResponse.data);
                    } else {
                        logger.warn('⚠️ No se pudo limpiar la base de datos, continuando con la subida...');
                    }
                } catch (cleanError) {
                    logger.warn('⚠️ Error al limpiar base de datos, continuando con la subida...', cleanError);
                }
            }

            // PASO 1: Subir archivos (endpoint recomendado: upload-unified)
            logger.info('📤 Subiendo archivos...');
            const formData = new FormData();
            files.forEach(file => {
                formData.append('files', file);
            });

            const response = await apiService.post<Record<string, unknown>>(UPLOAD_ENDPOINTS.UNIFIED, formData, {
                headers: {
                    'Content-Type': 'multipart/form-data'
                },
                timeout: FEATURE_FLAGS.uploadTimeoutMs
            });

            if (response.success) {
                const transformed = transformUploadUnifiedResponse(response as unknown as Record<string, unknown>, files.length);
                setUploadResult(transformed);
                logger.info('✅ Archivos subidos correctamente');
                return transformed;
            } else {
                setUploadError(
                    formatUploadApiErrorBody(
                        {
                            message: typeof response.message === 'string' ? response.message : undefined,
                            error: typeof response.error === 'string' ? response.error : undefined,
                            code: typeof (response as { code?: string }).code === 'string'
                                ? (response as { code?: string }).code
                                : undefined,
                        },
                        'Error subiendo archivos'
                    )
                );
                return null;
            }
        } catch (error: unknown) {
            setUploadError(
                formatUploadApiAxiosError(error, 'Error de conexión al subir archivos')
            );
            logger.error('Error al subir archivos:', error);
            return null;
        } finally {
            setUploading(false);
        }
    };

    const clearUploadState = () => {
        setUploadResult(null);
        setUploadError(null);
    };

    return {
        uploading,
        uploadResult,
        uploadError,
        uploadFiles,
        clearUploadState
    };
};
