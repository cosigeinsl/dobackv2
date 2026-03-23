import { useMutation } from '@tanstack/react-query';
import { API_CONFIG, UPLOAD_ENDPOINTS } from '../config/api';
import { api } from '../services/api';
import { logger } from '../utils/logger';

interface StabilityUploadParams {
    /** Referencia de UI; el backend identifica vehículo por nombre de archivo Doback */
    vehicleId: string;
    file: File;
    sessionId?: string;
}

/**
 * Subida al pipeline canónico POST /api/upload-unified/unified (mismo que FileUploadManager).
 * El fichero debe cumplir el formato ESTABILIDAD_DOBACK###_YYYYMMDD[_###].txt.
 */
export const useStabilityUpload = () => {
    return useMutation({
        mutationFn: async ({ vehicleId, file, sessionId }: StabilityUploadParams) => {
            logger.info('Iniciando subida de estabilidad vía upload-unified', {
                vehicleId,
                fileName: file.name,
                fileSize: file.size,
                sessionId
            });

            const formData = new FormData();
            formData.append('files', file);

            try {
                const response = await api.post<{ success?: boolean; data?: unknown }>(
                    UPLOAD_ENDPOINTS.UNIFIED,
                    formData,
                    {
                        timeout: API_CONFIG.TIMEOUTS.UPLOAD,
                    }
                );

                logger.info('Archivo subido exitosamente', {
                    response: response.data
                });

                return response.data;
            } catch (error) {
                logger.error('Error al subir archivo', {
                    error,
                    vehicleId,
                    fileName: file.name
                });
                throw error;
            }
        },
    });
}; 