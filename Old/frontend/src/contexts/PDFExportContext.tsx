import React, { createContext, ReactNode, useCallback, useContext, useRef, useState } from 'react';
import { enhancedPDFExportService } from '../services/enhancedPDFExportService';
import { logger } from '../utils/logger';

interface PDFExportFunction {
    (): void | Promise<void>;
}

/** Función estable para capturar elementos (evita "captureElementEnhanced is not defined" en closures) */
export type CaptureElementEnhancedFn = (elementId: string, scale?: number) => Promise<string | null>;

interface PDFExportContextType {
    registerExportFunction: (fn: PDFExportFunction) => void;
    unregisterExportFunction: () => void;
    exportPDF: () => void | Promise<void>;
    isExporting: boolean;
    setIsExporting: (value: boolean) => void;
    /** Siempre disponible desde el contexto; usar en lugar de usePDFExport().captureElementEnhanced para evitar errores globales */
    captureElementEnhanced: CaptureElementEnhancedFn;
}

const PDFExportContext = createContext<PDFExportContextType | undefined>(undefined);

export const PDFExportProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
    const exportFunctionRef = useRef<PDFExportFunction | null>(null);
    const [isExporting, setIsExporting] = useState(false);

    /** Función estable en el contexto: evita ReferenceError en componentes que registran export desde GlobalFiltersBar */
    const captureElementEnhanced = useCallback<CaptureElementEnhancedFn>(async (elementId: string, scale = 3) => {
        try {
            return await enhancedPDFExportService.captureElement(elementId, scale);
        } catch (error) {
            logger.error('Error capturando elemento mejorado', { elementId, error });
            return null;
        }
    }, []);

    const registerExportFunction = useCallback((fn: PDFExportFunction) => {
        exportFunctionRef.current = fn;
    }, []);

    const unregisterExportFunction = useCallback(() => {
        exportFunctionRef.current = null;
    }, []);

    const exportPDF = useCallback(() => {
        if (exportFunctionRef.current) {
            return exportFunctionRef.current();
        }
    }, []);

    return (
        <PDFExportContext.Provider
            value={{
                registerExportFunction,
                unregisterExportFunction,
                exportPDF,
                isExporting,
                setIsExporting,
                captureElementEnhanced
            }}
        >
            {children}
        </PDFExportContext.Provider>
    );
};

export const usePDFExportContext = () => {
    const context = useContext(PDFExportContext);
    if (!context) {
        // Retornar valores por defecto si no hay provider (para compatibilidad)
        const noopCapture: CaptureElementEnhancedFn = async () => null;
        return {
            registerExportFunction: () => { /* noop */ },
            unregisterExportFunction: () => { /* noop */ },
            exportPDF: () => { /* noop */ },
            isExporting: false,
            setIsExporting: () => { /* noop */ },
            captureElementEnhanced: noopCapture
        };
    }
    return context;
};

