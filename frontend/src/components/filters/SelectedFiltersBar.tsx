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
        // Si no hay vehículos disponibles, no mostrar nada
        if (vehicles.length === 0) {
            return null;
        }
        
        // ✅ SIEMPRE mostrar "Todos los vehículos" si no hay selección o el array está vacío
        if (!filters.vehicles || filters.vehicles.length === 0) {
            logger.info('✅ SelectedFiltersBar: No hay selección, mostrando todos:', vehicles.length);
            return `Todos los vehículos (${vehicles.length})`;
        }
        
        // Obtener todos los IDs posibles de cada vehículo
        const getAllVehicleIds = (v: any): string[] => {
            const ids: string[] = [];
            if (v.id) ids.push(String(v.id));
            if (v.identifier) ids.push(String(v.identifier));
            if (v.dobackId) ids.push(String(v.dobackId));
            return ids.filter(Boolean);
        };
        
        // Filtrar vehículos seleccionados usando todos los campos posibles
        const selectedVehiclesList = vehicles.filter(v => {
            const vehicleIds = getAllVehicleIds(v);
            const selectedIds = filters.vehicles.map(id => String(id));
            return vehicleIds.some(vId => selectedIds.includes(vId));
        });
        
        // Si no se encontraron vehículos, mostrar "Todos los vehículos"
        if (selectedVehiclesList.length === 0) {
            logger.info('✅ SelectedFiltersBar: No se encontraron vehículos, mostrando todos:', vehicles.length);
            return `Todos los vehículos (${vehicles.length})`;
        }
        
        // ✅ Verificar si todos los vehículos están seleccionados
        if (selectedVehiclesList.length === vehicles.length) {
            logger.info('✅ SelectedFiltersBar: Todos los vehículos seleccionados');
            return `Todos los vehículos (${vehicles.length})`;
        }
        
        // Si hay un solo vehículo seleccionado
        if (selectedVehiclesList.length === 1) {
            const vehicle = selectedVehiclesList[0];
            const vehicleId = vehicle.name || vehicle.dobackId || vehicle.identifier || vehicle.id;
            const model = vehicle.model ? String(vehicle.model).trim() : '';
            return model && model.length > 0 ? `${vehicleId} ${model}` : vehicleId;
        }
        
        // Si hay múltiples vehículos seleccionados (pero no todos)
        const vehicleNames = selectedVehiclesList
            .slice(0, 3)
            .map(v => {
                const vehicleId = v.name || v.dobackId || v.identifier || v.id;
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
        if (!filters.dateRange?.start || !filters.dateRange?.end || 
            filters.dateRange.start === '' || filters.dateRange.end === '') {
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

    // ✅ GARANTIZAR: Si hay vehículos disponibles, SIEMPRE mostrar la información
    const finalSelectedVehiclesDisplay = selectedVehiclesDisplay || (vehicles.length > 0 ? `Todos los vehículos (${vehicles.length})` : null);
    
    // Verificar si hay algún filtro activo
    const hasActiveFilters = useMemo(() => {
        return !!(
            finalSelectedVehiclesDisplay ||
            dateRangeDisplay ||
            rotativoDisplay ||
            clavesDisplay ||
            severityDisplay ||
            roadTypeDisplay ||
            fireStationDisplay
        );
    }, [finalSelectedVehiclesDisplay, dateRangeDisplay, rotativoDisplay, clavesDisplay, severityDisplay, roadTypeDisplay, fireStationDisplay]);

    // ✅ SIEMPRE mostrar si hay vehículos disponibles O si hay otros filtros activos
    // Solo ocultar si no hay vehículos Y no hay otros filtros
    if (!hasActiveFilters && vehicles.length === 0) {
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
                {/* Columna 1: Vehículos seleccionados - SIEMPRE mostrar si hay vehículos */}
                {finalSelectedVehiclesDisplay && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '4px', flexShrink: 0, whiteSpace: 'nowrap' }}>
                        <span style={{ fontWeight: 600, color: '#1e40af', fontSize: '0.75rem' }}>
                            {finalSelectedVehiclesDisplay.includes('Todos los vehículos') || (filters.vehicles && filters.vehicles.length > 1)
                                ? 'Vehículos:' 
                                : 'Vehículo:'}
                        </span>
                        <span style={{ color: '#1e3a8a', fontSize: '0.75rem' }}>
                            {finalSelectedVehiclesDisplay}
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
