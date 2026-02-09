/**
 * PDFExportOptionsContext - Contexto para opciones de exportación PDF avanzada
 *
 * Almacena las opciones seleccionadas por el usuario. getOptions() devuelve las opciones
 * actuales en el momento de la llamada (ref) para evitar closure obsoleta al exportar.
 */

import React, { createContext, useContext, useRef, useState, ReactNode } from 'react';
import { PDFExportOptions, DEFAULT_PDF_EXPORT_OPTIONS } from '../types/pdfExport';

/** Re-export para compatibilidad con consumidores que importan ExportOptions desde aquí */
export type ExportOptions = PDFExportOptions;

interface PDFExportOptionsContextType {
    options: ExportOptions;
    setOptions: (options: ExportOptions) => void;
    resetOptions: () => void;
    getOptions: () => ExportOptions;
}

const defaultOptions: ExportOptions = { ...DEFAULT_PDF_EXPORT_OPTIONS };

const PDFExportOptionsContext = createContext<PDFExportOptionsContextType | undefined>(undefined);

export const PDFExportOptionsProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
    const [options, setOptionsState] = useState<ExportOptions>(defaultOptions);
    const optionsRef = useRef<ExportOptions>(defaultOptions);

    const setOptions = (next: ExportOptions) => {
        optionsRef.current = next;
        setOptionsState(next);
    };

    const resetOptions = () => {
        optionsRef.current = defaultOptions;
        setOptionsState(defaultOptions);
    };

    const getOptions = (): ExportOptions => {
        return optionsRef.current ?? options;
    };

    return (
        <PDFExportOptionsContext.Provider
            value={{
                options,
                setOptions,
                resetOptions,
                getOptions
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
            setOptions: () => { /* noop */ },
            resetOptions: () => { /* noop */ },
            getOptions: () => defaultOptions
        };
    }
    return context;
};

