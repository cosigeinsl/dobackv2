/**
 * FormacionContext - Context para compartir estado de filtros en la app de formación
 * y acciones de la barra del visor (ej. añadir nuevo caso).
 *
 * @version 1.1
 * @date 2026-01-12
 */

import React, { createContext, useCallback, useContext, useEffect, useRef, useState, ReactNode } from 'react';

interface FormacionContextType {
    selectedVehicleId: string;
    selectedDate: string;
    /** Fechas (YYYY-MM-DD) que tienen sesiones para el vehículo seleccionado; se usan para marcar el calendario */
    daysWithSessions: string[];
    setSelectedVehicleId: (id: string) => void;
    setSelectedDate: (date: string) => void;
    setDaysWithSessions: (dates: string[]) => void;
    /** Registrar callback para el botón "Añadir nuevo caso" de la barra (visor). Pasar null para desregistrar. */
    registerAddCaseHandler: (fn: (() => void) | null) => void;
    /** Disparar la acción de añadir caso (abre modal en el visor cuando está registrado). */
    triggerAddCase: () => void;
    /** Registrar callback para el botón "Evaluar sesión" de la barra (visor). Pasar null para desregistrar. */
    registerEvaluateHandler: (fn: (() => void) | null) => void;
    /** Disparar la acción de evaluar sesión (abre modal en el visor cuando está registrado). */
    triggerEvaluate: () => void;
}

const FormacionContext = createContext<FormacionContextType | undefined>(undefined);

interface FormacionProviderProps {
    children: ReactNode;
}

export const FormacionProvider: React.FC<FormacionProviderProps> = ({ children }) => {
    // Inicializar desde localStorage o valores por defecto
    const [selectedVehicleId, setSelectedVehicleId] = useState<string>(() => {
        return localStorage.getItem('formacion_vehicleId') || '';
    });
    
    const [selectedDate, setSelectedDate] = useState<string>(() => {
        return localStorage.getItem('formacion_date') || new Date().toISOString().split('T')[0];
    });

    const [daysWithSessions, setDaysWithSessions] = useState<string[]>([]);

    // Ref para el callback "Añadir nuevo caso" (registrado por SessionsAndRoutesView en el visor)
    const addCaseHandlerRef = useRef<(() => void) | null>(null);
    const registerAddCaseHandler = useCallback((fn: (() => void) | null) => {
        addCaseHandlerRef.current = fn;
    }, []);
    const triggerAddCase = useCallback(() => {
        addCaseHandlerRef.current?.();
    }, []);

    // Ref para el callback "Evaluar sesión" (solo org Formación)
    const evaluateHandlerRef = useRef<(() => void) | null>(null);
    const registerEvaluateHandler = useCallback((fn: (() => void) | null) => {
        evaluateHandlerRef.current = fn;
    }, []);
    const triggerEvaluate = useCallback(() => {
        evaluateHandlerRef.current?.();
    }, []);

    // Guardar en localStorage cuando cambian
    useEffect(() => {
        if (selectedVehicleId) {
            localStorage.setItem('formacion_vehicleId', selectedVehicleId);
        }
    }, [selectedVehicleId]);

    useEffect(() => {
        if (selectedDate) {
            localStorage.setItem('formacion_date', selectedDate);
        }
    }, [selectedDate]);

    const value: FormacionContextType = {
        selectedVehicleId,
        selectedDate,
        daysWithSessions,
        setSelectedVehicleId,
        setSelectedDate,
        setDaysWithSessions,
        registerAddCaseHandler,
        triggerAddCase,
        registerEvaluateHandler,
        triggerEvaluate
    };

    return (
        <FormacionContext.Provider value={value}>
            {children}
        </FormacionContext.Provider>
    );
};

export const useFormacionContext = (): FormacionContextType => {
    const context = useContext(FormacionContext);
    if (!context) {
        throw new Error('useFormacionContext must be used within a FormacionProvider');
    }
    return context;
};

/** Versión opcional: devuelve undefined si no está dentro de FormacionProvider (ej. barra en MainLayout). */
export const useFormacionContextOptional = (): FormacionContextType | undefined => {
    return useContext(FormacionContext);
};
