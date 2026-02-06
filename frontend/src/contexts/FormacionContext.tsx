/**
 * FormacionContext - Context para compartir estado de filtros en la app de formación
 * 
 * @version 1.0
 * @date 2026-01-12
 */

import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';

interface FormacionContextType {
    selectedVehicleId: string;
    selectedDate: string;
    /** Fechas (YYYY-MM-DD) que tienen sesiones para el vehículo seleccionado; se usan para marcar el calendario */
    daysWithSessions: string[];
    setSelectedVehicleId: (id: string) => void;
    setSelectedDate: (date: string) => void;
    setDaysWithSessions: (dates: string[]) => void;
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
        setDaysWithSessions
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
