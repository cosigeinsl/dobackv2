import React, { createContext, ReactNode, useCallback, useContext, useRef, useState } from 'react';

interface PDFExportFunction {
    (): void | Promise<void>;
}

interface PDFExportContextType {
    registerExportFunction: (fn: PDFExportFunction) => void;
    unregisterExportFunction: () => void;
    exportPDF: () => void | Promise<void>;
    isExporting: boolean;
    setIsExporting: (value: boolean) => void;
}

const PDFExportContext = createContext<PDFExportContextType | undefined>(undefined);

export const PDFExportProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
    // ✅ CORRECCIÓN: Usar useRef en lugar de useState para evitar re-renders infinitos
    const exportFunctionRef = useRef<PDFExportFunction | null>(null);
    const [isExporting, setIsExporting] = useState(false);

    // ✅ CORRECCIÓN: Usar useCallback para estabilizar las funciones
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
                setIsExporting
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
        return {
            registerExportFunction: () => { /* noop */ },
            unregisterExportFunction: () => { /* noop */ },
            exportPDF: () => { /* noop */ },
            isExporting: false,
            setIsExporting: () => { /* noop */ }
        };
    }
    return context;
};

