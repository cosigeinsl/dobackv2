import Box from '@mui/material/Box';
import Chip from '@mui/material/Chip';
import Typography from '@mui/material/Typography';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import React, { useMemo } from 'react';
import { useLocation } from 'react-router-dom';
import { useGlobalFilters } from '../../hooks/useGlobalFilters';
import type { FilterVehicleOption, GlobalFilters } from '../../types/filters';
import { logger } from '../../utils/logger';

/** Fila de vehículo en lista (API puede incluir `model` fuera del DTO mínimo). */
type VehicleListRow = FilterVehicleOption & { model?: string | number | null };

interface SelectedFiltersBarProps {
    className?: string;
    hideVehicles?: boolean; // Si es true, oculta la información de vehículos
    hideEndDate?: boolean; // Si es true, solo muestra fecha de inicio
    /** Mensaje de estado vacío integrado en la barra (ej. "Sin datos. Elige un vehículo...") para ocupar menos espacio */
    emptyStateMessage?: string;
}

const SelectedFiltersBar: React.FC<SelectedFiltersBarProps> = ({ className, hideVehicles = false, hideEndDate = false, emptyStateMessage }) => {
    const location = useLocation();
    const {
        filters,
        vehicles,
        selectedFireStation,
        fireStations
    } = useGlobalFilters();

    // Si estamos en rutas de visores (sesiones, visor-operativo, visor), ocultar vehículos y mostrar solo fecha de inicio
    const isVisorRoute = location.pathname === '/dashboard/sesiones' ||
        location.pathname === '/formacion/visor-operativo' ||
        location.pathname === '/formacion/visor';
    const shouldHideVehicles = hideVehicles || isVisorRoute;
    const shouldHideEndDate = hideEndDate || isVisorRoute;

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
        const getAllVehicleIds = (v: VehicleListRow): string[] => {
            const ids: string[] = [];
            if (v.id) ids.push(String(v.id));
            if (v.identifier) ids.push(String(v.identifier));
            if (v.dobackId) ids.push(String(v.dobackId));
            return ids.filter(Boolean);
        };

        // Filtrar vehículos seleccionados usando todos los campos posibles
        const selectedVehiclesList = (vehicles as VehicleListRow[]).filter((v) => {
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
        if (!filters.dateRange?.start || filters.dateRange.start === '') {
            return null;
        }
        try {
            const startDate = format(new Date(filters.dateRange.start), 'dd/MM/yyyy', { locale: es });
            // Si shouldHideEndDate es true, solo mostrar fecha de inicio
            if (shouldHideEndDate) {
                return startDate;
            }
            // Si no hay fecha de fin, solo mostrar fecha de inicio
            if (!filters.dateRange?.end || filters.dateRange.end === '') {
                return startDate;
            }
            const endDate = format(new Date(filters.dateRange.end), 'dd/MM/yyyy', { locale: es });
            return `${startDate} - ${endDate}`;
        } catch (error) {
            return null;
        }
    }, [filters.dateRange, shouldHideEndDate]);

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
        const allClaves: GlobalFilters['clave'][number][] = ['0', '2', '5', 'other'];
        const hasAllClaves = allClaves.every((c) => filters.clave.includes(c));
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
        const allSeverities: GlobalFilters['severity'][number][] = ['G', 'M', 'L'];
        const hasAllSeverities = allSeverities.every((s) => filters.severity.includes(s));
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
        const station = fireStations.find(fs => fs.id === selectedFireStation || (fs as { id?: string; name?: string; identifier?: string }).identifier === selectedFireStation);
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

    // Agrupar filtros en un array
    // ✅ IMPORTANTE: Este hook debe ejecutarse SIEMPRE, antes de cualquier return condicional
    const activeFilters = useMemo(() => {
        const filtersList = [];
        // Ocultar información de fechas en rutas de visores
        if (dateRangeDisplay && !shouldHideEndDate) {
            filtersList.push({ label: `Fechas: ${dateRangeDisplay}` });
        }
        if (rotativoDisplay) filtersList.push({ label: `Rotativo: ${rotativoDisplay}` });
        if (clavesDisplay) filtersList.push({ label: `Claves: ${clavesDisplay}` });
        if (severityDisplay) filtersList.push({ label: `Severidad: ${severityDisplay}` });
        if (roadTypeDisplay) filtersList.push({ label: `Tipo de vía: ${roadTypeDisplay}` });
        if (fireStationDisplay) filtersList.push({ label: `Parque: ${fireStationDisplay}` });
        return filtersList;
    }, [dateRangeDisplay, rotativoDisplay, clavesDisplay, severityDisplay, roadTypeDisplay, fireStationDisplay, shouldHideEndDate]);

    // ✅ En rutas de visores, no mostrar la barra en absoluto
    // ✅ IMPORTANTE: Todos los hooks deben ejecutarse antes de cualquier return condicional
    if (isVisorRoute) {
        return null;
    }

    // Solo mostrar si hay filtros avanzados activos (rotativo, claves, severidad, tipo vía, parque)
    // o un emptyStateMessage. Vehículos + fechas ya se ven en GlobalFiltersBar.
    const hasAdvancedFilters = !!(rotativoDisplay || clavesDisplay || severityDisplay || roadTypeDisplay || fireStationDisplay);
    if (!hasAdvancedFilters && !emptyStateMessage) {
        return null;
    }

    return (
        <Box
            className={className}
            sx={{
                border: '1px solid rgba(59, 130, 246, 0.3)',
                borderRadius: '6px',
                padding: '4px 8px',
                backgroundColor: '#ffffff',
                display: 'flex',
                flexDirection: 'row',
                gap: '8px',
                alignItems: 'center',
                flexWrap: 'wrap',
                minHeight: '28px'
            }}
        >
            {/* ✅ Vehículos seleccionados - Oculto si shouldHideVehicles es true */}
            {!shouldHideVehicles && finalSelectedVehiclesDisplay && (
                <Box sx={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    flexShrink: 0,
                    whiteSpace: 'nowrap',
                    minWidth: 'fit-content'
                }}>
                    <Typography
                        variant="body2"
                        sx={{
                            fontWeight: 600,
                            color: '#1e40af',
                            fontSize: '0.75rem'
                        }}
                    >
                        {finalSelectedVehiclesDisplay.includes('Todos los vehículos') || (filters.vehicles && filters.vehicles.length > 1)
                            ? 'Vehículos:'
                            : 'Vehículo:'}
                    </Typography>
                    <Typography
                        variant="body2"
                        sx={{
                            color: '#1e3a8a',
                            fontSize: '0.75rem',
                            fontWeight: 500
                        }}
                    >
                        {finalSelectedVehiclesDisplay}
                    </Typography>
                </Box>
            )}

            {/* ✅ Filtros activos */}
            {activeFilters.length > 0 && (
                <Box sx={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    gap: '6px',
                    alignItems: 'center',
                    flex: 1,
                    minWidth: 0
                }}>
                    {activeFilters.map((filter, index) => (
                        <Chip
                            key={index}
                            label={filter.label}
                            size="small"
                            sx={{
                                backgroundColor: '#dbeafe',
                                color: '#1e3a8a',
                                fontWeight: 500,
                                fontSize: '0.7rem',
                                height: '24px',
                                border: '1px solid rgba(59, 130, 246, 0.2)',
                                '& .MuiChip-label': {
                                    padding: '0 8px',
                                    lineHeight: '24px'
                                },
                                '&:hover': {
                                    backgroundColor: '#bfdbfe'
                                }
                            }}
                        />
                    ))}
                </Box>
            )}
            {/* Mensaje de estado vacío integrado en la misma barra para ocupar menos espacio */}
            {emptyStateMessage && (
                <Typography
                    variant="body2"
                    sx={{
                        color: '#64748b',
                        fontSize: '0.75rem',
                        flex: '1 1 auto',
                        minWidth: 0
                    }}
                >
                    · {emptyStateMessage}
                </Typography>
            )}
        </Box>
    );
};

export default SelectedFiltersBar;
