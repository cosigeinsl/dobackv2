import { Request, Response } from 'express';
import { logger } from '../utils/logger';

const NOT_IMPLEMENTED_RESPONSE = {
    success: false,
    error: 'Endpoint no implementado todavía',
    code: 'NOT_IMPLEMENTED'
} as const;

export class UploadsController {
    // Obtener lotes de subida
    getBatches = async (_req: Request, res: Response) => {
        res.status(501).json(NOT_IMPLEMENTED_RESPONSE);
    };

    // Obtener lote específico
    getBatch = async (_req: Request, res: Response) => {
        res.status(501).json(NOT_IMPLEMENTED_RESPONSE);
    };

    // Crear nuevo lote de subida
    createBatch = async (_req: Request, res: Response) => {
        res.status(501).json(NOT_IMPLEMENTED_RESPONSE);
    };

    // Iniciar procesamiento de lote
    startBatch = async (_req: Request, res: Response) => {
        res.status(501).json(NOT_IMPLEMENTED_RESPONSE);
    };

    // Cancelar lote
    cancelBatch = async (_req: Request, res: Response) => {
        res.status(501).json(NOT_IMPLEMENTED_RESPONSE);
    };

    // Obtener progreso de lote
    getBatchProgress = async (_req: Request, res: Response) => {
        res.status(501).json(NOT_IMPLEMENTED_RESPONSE);
    };

    // Reintentar archivo
    retryFile = async (_req: Request, res: Response) => {
        res.status(501).json(NOT_IMPLEMENTED_RESPONSE);
    };

    // Descartar archivo
    discardFile = async (_req: Request, res: Response) => {
        res.status(501).json(NOT_IMPLEMENTED_RESPONSE);
    };

    // Obtener estadísticas de subidas
    getUploadStats = async (_req: Request, res: Response) => {
        res.status(501).json(NOT_IMPLEMENTED_RESPONSE);
    };

    // Obtener configuración de subidas
    getUploadSettings = async (_req: Request, res: Response) => {
        res.status(501).json(NOT_IMPLEMENTED_RESPONSE);
    };

    // Actualizar configuración de subidas
    updateUploadSettings = async (_req: Request, res: Response) => {
        res.status(501).json(NOT_IMPLEMENTED_RESPONSE);
    };

    // Obtener patrones de archivo
    getFilePatterns = async (_req: Request, res: Response) => {
        res.status(501).json(NOT_IMPLEMENTED_RESPONSE);
    };

    // Crear patrón de archivo
    createFilePattern = async (_req: Request, res: Response) => {
        res.status(501).json(NOT_IMPLEMENTED_RESPONSE);
    };

    // Actualizar patrón de archivo
    updateFilePattern = async (_req: Request, res: Response) => {
        res.status(501).json(NOT_IMPLEMENTED_RESPONSE);
    };

    // Eliminar patrón de archivo
    deleteFilePattern = async (_req: Request, res: Response) => {
        res.status(501).json(NOT_IMPLEMENTED_RESPONSE);
    };

    // Obtener asistente para crear vehículo
    getVehicleCreationAssistant = async (_req: Request, res: Response) => {
        res.status(501).json(NOT_IMPLEMENTED_RESPONSE);
    };

    // Crear vehículo desde asistente
    createVehicleFromAssistant = async (_req: Request, res: Response) => {
        res.status(501).json(NOT_IMPLEMENTED_RESPONSE);
    };

    // Probar conexión FTP
    testFTPConnection = async (_req: Request, res: Response) => {
        res.status(501).json(NOT_IMPLEMENTED_RESPONSE);
    };

    // Escanear directorio local
    scanLocalDirectory = async (_req: Request, res: Response) => {
        res.status(501).json(NOT_IMPLEMENTED_RESPONSE);
    };
}
