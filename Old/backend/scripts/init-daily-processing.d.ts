import { DailyProcessingService } from '../src/services/DailyProcessingService';
/**
 * Inicializa el servicio de procesamiento diario para todas las organizaciones
 */
export declare function initDailyProcessingService(): Promise<void>;
/**
 * Detiene el servicio de procesamiento diario
 */
export declare function stopDailyProcessingService(): Promise<void>;
/**
 * Obtiene el estado del servicio de procesamiento diario
 */
export declare function getDailyProcessingServiceStatus(): {
    isRunning: boolean;
    service: DailyProcessingService | null;
};
/**
 * Ejecuta procesamiento manual para una fecha específica
 */
export declare function runManualDailyProcessing(targetDate?: string): Promise<any>;
/**
 * Obtiene los reportes de procesamiento recientes
 */
export declare function getRecentProcessingReports(limit?: number): Promise<any[]>;
//# sourceMappingURL=init-daily-processing.d.ts.map