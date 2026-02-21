import React, { createContext, ReactNode, useCallback, useContext, useRef, useState } from 'react';

interface PDFExportFunction {
    (): void | Promise<void>;
}

interface PDFExportContextType {
    registerExportFunction: (fn: PDFExportFunction) => void;
    unregisterExportFunction: () => void;
    exportPDF: () => void | Promise<void>;
    registerExportFunctionV2: (fn: PDFExportFunction) => void;
    unregisterExportFunctionV2: () => void;
    exportPDFV2: () => void | Promise<void>;
    registerExportFunctionV2Alt: (fn: PDFExportFunction) => void;
    unregisterExportFunctionV2Alt: () => void;
    exportPDFV2Alt: () => void | Promise<void>;
    hasExportFunctionV2: boolean;
    hasExportFunctionV2Alt: boolean;
    isExporting: boolean;
    setIsExporting: (value: boolean) => void;
}

const PDFExportContext = createContext<PDFExportContextType | undefined>(undefined);

export const PDFExportProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
    // ✅ CORRECCIÓN: Usar useRef en lugar de useState para evitar re-renders infinitos
    const exportFunctionRef = useRef<PDFExportFunction | null>(null);
    const exportFunctionV2Ref = useRef<PDFExportFunction | null>(null);
    const exportFunctionV2AltRef = useRef<PDFExportFunction | null>(null);
    const [isExporting, setIsExporting] = useState(false);
    const [hasExportFunctionV2, setHasExportFunctionV2] = useState(false);
    const [hasExportFunctionV2Alt, setHasExportFunctionV2Alt] = useState(false);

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

    const registerExportFunctionV2 = useCallback((fn: PDFExportFunction) => {
        exportFunctionV2Ref.current = fn;
        setHasExportFunctionV2(true);
    }, []);

    const unregisterExportFunctionV2 = useCallback(() => {
        exportFunctionV2Ref.current = null;
        setHasExportFunctionV2(false);
    }, []);

    const exportPDFV2 = useCallback(() => {
        if (exportFunctionV2Ref.current) {
            return exportFunctionV2Ref.current();
        }
    }, []);
    const registerExportFunctionV2Alt = useCallback((fn: PDFExportFunction) => {
        exportFunctionV2AltRef.current = fn;
        setHasExportFunctionV2Alt(true);
    }, []);

    const unregisterExportFunctionV2Alt = useCallback(() => {
        exportFunctionV2AltRef.current = null;
        setHasExportFunctionV2Alt(false);
    }, []);

    const exportPDFV2Alt = useCallback(() => {
        if (exportFunctionV2AltRef.current) {
            return exportFunctionV2AltRef.current();
        }
    }, []);

    return (
        <PDFExportContext.Provider
            value={{
                registerExportFunction,
                unregisterExportFunction,
                exportPDF,
                registerExportFunctionV2,
                unregisterExportFunctionV2,
                exportPDFV2,
                registerExportFunctionV2Alt,
                unregisterExportFunctionV2Alt,
                exportPDFV2Alt,
                hasExportFunctionV2,
                hasExportFunctionV2Alt,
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
            registerExportFunctionV2: () => { /* noop */ },
            unregisterExportFunctionV2: () => { /* noop */ },
            exportPDFV2: () => { /* noop */ },
            registerExportFunctionV2Alt: () => { /* noop */ },
            unregisterExportFunctionV2Alt: () => { /* noop */ },
            exportPDFV2Alt: () => { /* noop */ },
            hasExportFunctionV2: false,
            hasExportFunctionV2Alt: false,
            isExporting: false,
            setIsExporting: () => { /* noop */ }
        };
    }
    return context;
};
