/**
 * Contexto para el Visor Operativo: estado de vista (básica/avanzada) y si el tab activo es Visor Operativo.
 * Permite mostrar el botón Vista Básica/Avanzada en la barra de filtros cuando corresponde.
 */
import React, { createContext, useContext, useState } from 'react';

interface VisorOperativoContextValue {
    useAdvancedTimeline: boolean;
    setUseAdvancedTimeline: (value: boolean) => void;
    isVisorOperativoTab: boolean;
    setIsVisorOperativoTab: (value: boolean) => void;
}

const defaultValue: VisorOperativoContextValue = {
    useAdvancedTimeline: false,
    setUseAdvancedTimeline: () => { /* noop */ },
    isVisorOperativoTab: false,
    setIsVisorOperativoTab: () => { /* noop */ }
};

const VisorOperativoContext = createContext<VisorOperativoContextValue>(defaultValue);

export const VisorOperativoProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const [useAdvancedTimeline, setUseAdvancedTimeline] = useState(false);
    const [isVisorOperativoTab, setIsVisorOperativoTab] = useState(false);
    return (
        <VisorOperativoContext.Provider
            value={{
                useAdvancedTimeline,
                setUseAdvancedTimeline,
                isVisorOperativoTab,
                setIsVisorOperativoTab
            }}
        >
            {children}
        </VisorOperativoContext.Provider>
    );
};

export const useVisorOperativo = (): VisorOperativoContextValue => {
    const ctx = useContext(VisorOperativoContext);
    return ctx ?? defaultValue;
};
