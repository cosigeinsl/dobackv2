import React, { createContext, useContext, useState, ReactNode } from 'react';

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
    const [exportFunction, setExportFunction] = useState<PDFExportFunction | null>(null);
    const [isExporting, setIsExporting] = useState(false);

    const registerExportFunction = (fn: PDFExportFunction) => {
        setExportFunction(() => fn);
    };

    const unregisterExportFunction = () => {
        setExportFunction(null);
    };

    const exportPDF = () => {
        if (exportFunction) {
            return exportFunction();
        }
    };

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
            registerExportFunction: () => {},
            unregisterExportFunction: () => {},
            exportPDF: () => {},
            isExporting: false,
            setIsExporting: () => {}
        };
    }
    return context;
};

