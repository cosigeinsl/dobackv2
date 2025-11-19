/**
 * PDFExportOptionsContext - Contexto para opciones de exportación PDF avanzada
 * 
 * Almacena las opciones de exportación seleccionadas por el usuario
 * para que los componentes las usen al generar PDFs
 */

import React, { createContext, useContext, useState, ReactNode } from 'react';

export interface ExportOptions {
    includeKPIs: boolean;
    includeCharts: boolean;
    includeMaps: boolean;
    includeEvents: boolean;
    includeTables: boolean;
    includeAllEvents: boolean;
    includeOperationalKeys: boolean;
    includeEventDetails: boolean;
    includeFullDayMap: boolean;
    includeSessionAnalysis: boolean;
    pageSpecific?: Record<string, any>;
}

interface PDFExportOptionsContextType {
    options: ExportOptions;
    setOptions: (options: ExportOptions) => void;
    resetOptions: () => void;
}

const defaultOptions: ExportOptions = {
    includeKPIs: true,
    includeCharts: true,
    includeMaps: true,
    includeEvents: true,
    includeTables: true,
    includeAllEvents: false,
    includeOperationalKeys: true,
    includeEventDetails: true,
    includeFullDayMap: false,
    includeSessionAnalysis: false
};

const PDFExportOptionsContext = createContext<PDFExportOptionsContextType | undefined>(undefined);

export const PDFExportOptionsProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
    const [options, setOptions] = useState<ExportOptions>(defaultOptions);

    const resetOptions = () => {
        setOptions(defaultOptions);
    };

    return (
        <PDFExportOptionsContext.Provider
            value={{
                options,
                setOptions,
                resetOptions
            }}
        >
            {children}
        </PDFExportOptionsContext.Provider>
    );
};

export const usePDFExportOptions = () => {
    const context = useContext(PDFExportOptionsContext);
    if (!context) {
        return {
            options: defaultOptions,
            setOptions: () => {},
            resetOptions: () => {}
        };
    }
    return context;
};

