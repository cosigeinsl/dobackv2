/**
 * CAN Decoder Service
 *
 * STUB — Real CAN decoding is NOT implemented.
 *
 * To implement for production, integrate:
 *   - python-can for file reading (.can, .pcap, .pcapng, .asc, .blf)
 *   - A DBC parser for message definitions
 *   - An external decoding microservice or subprocess bridge
 *
 * Until then, any attempt to decode a CAN file will:
 *   1. Log a clear WARNING so operators know it was skipped
 *   2. Return success:false with a descriptive error
 *   3. Never throw (callers treat CAN decoding as optional)
 */

import { logger } from '../utils/logger';
import * as fs from 'fs';

export interface DecodeCANResult {
    success: boolean;
    decodedFilePath?: string;
    processingTime?: number;
    messageCount?: number;
    error?: string;
}

const CAN_EXTENSIONS = ['.can', '.pcap', '.pcapng', '.asc', '.blf'];

export class CANDecoderService {
    /**
     * Returns false — CAN decoding is not yet implemented.
     * Callers can gate decode attempts behind this check.
     */
    isAvailable(): boolean {
        return false;
    }

    /**
     * Returns true when the file extension is a known CAN format.
     */
    private isCANFile(filePath: string): boolean {
        const lower = filePath.toLowerCase();
        return CAN_EXTENSIONS.some(ext => lower.endsWith(ext));
    }

    /**
     * Attempts to decode a CAN file.
     *
     * Because this is a stub, it always returns success:false for real CAN
     * files and logs a WARNING so operators can see what was skipped.
     * Non-CAN files are passed through unchanged (success:true, no processing).
     */
    async decodeCANFile(filePath: string): Promise<DecodeCANResult> {
        const startTime = Date.now();

        if (!this.isCANFile(filePath)) {
            // Not a CAN file — pass through without touching it
            return {
                success: true,
                decodedFilePath: filePath,
                processingTime: Date.now() - startTime,
                messageCount: 0,
            };
        }

        if (!fs.existsSync(filePath)) {
            logger.warn('CANDecoderService: CAN file not found, skipping decode', { filePath });
            return {
                success: false,
                error: `CAN file not found: ${filePath}`,
            };
        }

        // STUB: real decoding is not implemented — log loudly so operators know
        logger.warn(
            'CANDecoderService: CAN decoding is NOT implemented (stub). ' +
            'File was detected as a CAN format but will not be decoded. ' +
            'Integrate python-can + DBC parser to enable real decoding.',
            { filePath }
        );

        return {
            success: false,
            error:
                'CAN decoding is not available. ' +
                'A python-can + DBC integration is required to process this file type.',
        };
    }
}
