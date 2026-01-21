import { useState } from 'react';
import { apiService } from '../services/api';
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

            // PASO 1: Subir archivos
            logger.info('📤 Subiendo archivos...');
            const formData = new FormData();
            files.forEach(file => {
                formData.append('files', file);
            });

            // ✅ MEJORA: Timeout aumentado de 2 min → configurable (5 min en prod, 10 min en dev)
            const response = await apiService.post('/api/upload/multiple', formData, {
                headers: {
                    'Content-Type': 'multipart/form-data'
                },
                timeout: FEATURE_FLAGS.uploadTimeoutMs
            });

            if (response.success) {
                setUploadResult(response.data as UploadResult);
                logger.info('✅ Archivos subidos correctamente');
                return response.data as UploadResult;
            } else {
                setUploadError(response.error || 'Error subiendo archivos');
                return null;
            }
        } catch (error: any) {
            const errorMessage = error?.response?.data?.error || error?.message || 'Error de conexión al subir archivos';
            setUploadError(errorMessage);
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
