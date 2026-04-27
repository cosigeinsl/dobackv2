import { useState, useCallback as _useCallback } from 'react';
import { logger as _logger } from '../utils/logger';

interface _SessionExportData {
    id: string;
    vehicleName: string;
    startTime: string;
    endTime: string;
    distance: number;
    duration: string;
}

interface _RouteExportData {
    route: Array<{ lat: number; lng: number; speed: number; timestamp: Date }>;
    events: Array<any>;
}

interface UseSessionExportResult {
    exporting: boolean;
    exportError: string | null;
}

/**
 * Hook para gestionar el estado de exportación de sesiones
 * Nota: La lógica de exportación real se mantiene en el componente principal
 * Este hook solo maneja el estado de carga
 */
export const useSessionExport = (): UseSessionExportResult => {
    const [exporting, _setExporting] = useState(false);
    const [exportError, _setExportError] = useState<string | null>(null);

    // TODO: En el futuro, mover la lógica de exportación aquí
    // Por ahora, este hook solo proporciona el estado

    return {
        exporting,
        exportError
    };
};
