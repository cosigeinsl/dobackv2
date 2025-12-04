import React, { useMemo } from 'react';
import { Chip, Box, Typography } from '@mui/material';
import { useGlobalFilters } from '../../hooks/useGlobalFilters';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import { logger } from '../../utils/logger';

interface SelectedFiltersBarProps {
    className?: string;
}

const SelectedFiltersBar: React.FC<SelectedFiltersBarProps> = ({ className }) => {
    const {
        filters,
        vehicles,
        selectedFireStation,
        fireStations
    } = useGlobalFilters();

    // Formatear vehículos seleccionados
    const selectedVehiclesDisplay = useMemo(() => {
        if (!filters.vehicles || filters.vehicles.length === 0) {
            return null;
        }
        
        const selectedVehiclesList = vehicles.filter(v => 
            filters.vehicles.includes(v.id) || 
            filters.vehicles.includes(v.identifier) || 
            filters.vehicles.includes(v.dobackId)
        );
        
        if (selectedVehiclesList.length === 0) {
            return null;
        }
        
        // Debug: verificar qué campos tienen los vehículos
        if (selectedVehiclesList.length > 0 && process.env.NODE_ENV === 'development') {
            logger.debug('🔍 SelectedFiltersBar - Vehículo ejemplo:', {
                name: selectedVehiclesList[0].name,
                model: selectedVehiclesList[0].model,
                brand: selectedVehiclesList[0].brand,
                identifier: selectedVehiclesList[0].identifier,
                allFields: Object.keys(selectedVehiclesList[0])
            });
        }
        
        if (selectedVehiclesList.length === 1) {
            const vehicle = selectedVehiclesList[0];
            // Mostrar name seguido del model si está disponible (ej: "41.11 BRP Rozas")
            const vehicleId = vehicle.name || vehicle.dobackId || vehicle.identifier || vehicle.id;
            // Intentar obtener model de diferentes formas posibles
            const model = vehicle.model ? String(vehicle.model).trim() : '';
            return model && model.length > 0 ? `${vehicleId} ${model}` : vehicleId;
        }
        
        const vehicleNames = selectedVehiclesList
            .slice(0, 3)
            .map(v => {
                const vehicleId = v.name || v.dobackId || v.identifier || v.id;
                // Intentar obtener model de diferentes formas posibles
                const model = v.model ? String(v.model).trim() : '';
                return model && model.length > 0 ? `${vehicleId} ${model}` : vehicleId;
            })
            .join(' · ');
        
        const remaining = selectedVehiclesList.length > 3 
            ? ` (+${selectedVehiclesList.length - 3} más)`
            : '';
        
        return `${vehicleNames}${remaining}`;
    }, [filters.vehicles, vehicles]);

    // Formatear rango de fechas
    const dateRangeDisplay = useMemo(() => {
        if (!filters.dateRange?.start || !filters.dateRange?.end) {
            return null;
        }
        try {
            const startDate = format(new Date(filters.dateRange.start), 'dd/MM/yyyy', { locale: es });
            const endDate = format(new Date(filters.dateRange.end), 'dd/MM/yyyy', { locale: es });
            return `${startDate} - ${endDate}`;
        } catch (error) {
            return null;
        }
    }, [filters.dateRange]);

    // Formatear rotativo
    const rotativoDisplay = useMemo(() => {
        if (filters.rotativo === 'all') {
            return null;
        }
        return filters.rotativo === 'on' ? 'Encendido' : 'Apagado';
    }, [filters.rotativo]);

    // Formatear claves
    const clavesDisplay = useMemo(() => {
        if (!filters.clave || filters.clave.length === 0) {
            return null;
        }
        // Si están todas las claves seleccionadas, no mostrar
        const allClaves = ['0', '2', '5', 'other'];
        const hasAllClaves = allClaves.every(c => filters.clave.includes(c as any));
        if (hasAllClaves && filters.clave.length === allClaves.length) {
            return null;
        }
        return filters.clave.map(c => {
            if (c === '0') return '0';
            if (c === '2') return '2';
            if (c === '5') return '5';
            return 'Otros';
        }).join(', ');
    }, [filters.clave]);

    // Formatear severidad
    const severityDisplay = useMemo(() => {
        if (!filters.severity || filters.severity.length === 0) {
            return null;
        }
        // Si están todas las severidades seleccionadas, no mostrar
        const allSeverities = ['G', 'M', 'L'];
        const hasAllSeverities = allSeverities.every(s => filters.severity.includes(s as any));
        if (hasAllSeverities && filters.severity.length === allSeverities.length) {
            return null;
        }
        return filters.severity.map(s => {
            if (s === 'G') return 'Grave';
            if (s === 'M') return 'Moderada';
            if (s === 'L') return 'Leve';
            return s;
        }).join(', ');
    }, [filters.severity]);

    // Formatear tipo de vía
    const roadTypeDisplay = useMemo(() => {
        if (!filters.roadType || filters.roadType.length === 0) {
            return null;
        }
        return filters.roadType.join(', ');
    }, [filters.roadType]);

    // Formatear parque
    const fireStationDisplay = useMemo(() => {
        if (!selectedFireStation) {
            return null;
        }
        const station = fireStations.find(fs => fs.id === selectedFireStation || fs.identifier === selectedFireStation);
        return station?.name || selectedFireStation;
    }, [selectedFireStation, fireStations]);

    // Verificar si hay algún filtro activo
    const hasActiveFilters = useMemo(() => {
        return !!(
            selectedVehiclesDisplay ||
            dateRangeDisplay ||
            rotativoDisplay ||
            clavesDisplay ||
            severityDisplay ||
            roadTypeDisplay ||
            fireStationDisplay
        );
    }, [selectedVehiclesDisplay, dateRangeDisplay, rotativoDisplay, clavesDisplay, severityDisplay, roadTypeDisplay, fireStationDisplay]);

    // Si no hay filtros activos, no mostrar nada
    if (!hasActiveFilters) {
        return null;
    }

    // Agrupar filtros en un array
    const activeFilters = useMemo(() => {
        const filtersList = [];
        if (dateRangeDisplay) filtersList.push({ label: `Fechas: ${dateRangeDisplay}` });
        if (rotativoDisplay) filtersList.push({ label: `Rotativo: ${rotativoDisplay}` });
        if (clavesDisplay) filtersList.push({ label: `Claves: ${clavesDisplay}` });
        if (severityDisplay) filtersList.push({ label: `Severidad: ${severityDisplay}` });
        if (roadTypeDisplay) filtersList.push({ label: `Tipo de vía: ${roadTypeDisplay}` });
        if (fireStationDisplay) filtersList.push({ label: `Parque: ${fireStationDisplay}` });
        return filtersList;
    }, [dateRangeDisplay, rotativoDisplay, clavesDisplay, severityDisplay, roadTypeDisplay, fireStationDisplay]);

    return (
        <div 
            className={`border border-blue-200 rounded-lg p-2 ${className || ''}`} 
            style={{ backgroundColor: '#ffffff' }}
        >
            <div style={{ display: 'flex', flexDirection: 'row', gap: '12px', alignItems: 'center', flexWrap: 'nowrap' }}>
                {/* Columna 1: Vehículos seleccionados */}
                {selectedVehiclesDisplay && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '4px', flexShrink: 0, whiteSpace: 'nowrap' }}>
                        <span style={{ fontWeight: 600, color: '#1e40af', fontSize: '0.75rem' }}>
                            {filters.vehicles && filters.vehicles.length > 1 
                                ? `Vehículos (${filters.vehicles.length}):` 
                                : 'Vehículo:'}
                        </span>
                        <span style={{ color: '#1e3a8a', fontSize: '0.75rem' }}>
                            {selectedVehiclesDisplay}
                        </span>
                    </div>
                )}
                
                {/* Columna 2: Filtros */}
                {activeFilters.length > 0 && (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px', alignItems: 'center', flex: 1, minWidth: 0 }}>
                        {activeFilters.map((filter, index) => (
                            <Chip 
                                key={index}
                                label={filter.label}
                                size="small"
                                sx={{ 
                                    backgroundColor: '#bfdbfe',
                                    color: '#1e3a8a',
                                    fontWeight: 500,
                                    fontSize: '0.7rem',
                                    height: '20px',
                                    '& .MuiChip-label': {
                                        padding: '0 6px',
                                        lineHeight: '20px'
                                    }
                                }}
                            />
                        ))}
                    </div>
                )}
            </div>
        </div>
    );
};

export default SelectedFiltersBar;

