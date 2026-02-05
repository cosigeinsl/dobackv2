/**
 * Stub CAN decoder service.
 * Decodificación CAN real puede integrarse aquí (ej. script Python).
 */

import { logger } from '../utils/logger';

export interface DecodeCANResult {
    success: boolean;
    decodedFilePath?: string;
    processingTime?: number;
    messageCount?: number;
    error?: string;
}

export class CANDecoderService {
    async decodeCANFile(_filePath: string): Promise<DecodeCANResult> {
        logger.warn('CANDecoderService: decodificación CAN no implementada (stub)');
        return {
            success: false,
            error: 'Decodificación CAN no disponible'
        };
    }
}
