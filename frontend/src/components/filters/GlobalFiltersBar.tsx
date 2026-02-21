import AddCircleOutlineIcon from '@mui/icons-material/AddCircleOutline';
import AssessmentIcon from '@mui/icons-material/Assessment';
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome';
import DeleteIcon from '@mui/icons-material/Delete';
import PdfIcon from '@mui/icons-material/PictureAsPdf';
import SaveIcon from '@mui/icons-material/Save';
import TableChartIcon from '@mui/icons-material/TableChart';
import ViewTimelineIcon from '@mui/icons-material/ViewTimeline';
import Autocomplete from '@mui/material/Autocomplete';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import FormControl from '@mui/material/FormControl';
import FormHelperText from '@mui/material/FormHelperText';
import IconButton from '@mui/material/IconButton';
import MenuItem from '@mui/material/MenuItem';
import Select from '@mui/material/Select';
import TextField from '@mui/material/TextField';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import { AdapterDateFns } from '@mui/x-date-pickers/AdapterDateFns';
import { DatePicker } from '@mui/x-date-pickers/DatePicker';
import { LocalizationProvider } from '@mui/x-date-pickers/LocalizationProvider';
import { PickersDay, PickersDayProps } from '@mui/x-date-pickers/PickersDay';
import { es } from 'date-fns/locale';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'react-hot-toast';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAppMode } from '../../contexts/AppModeContext';
import { useAuth } from '../../contexts/AuthContext';
import { useFormacionContextOptional } from '../../contexts/FormacionContext';
import { usePDFExportContext } from '../../contexts/PDFExportContext';
import { useVisorOperativo } from '../../contexts/VisorOperativoContext';
import { useCalendarSessionDates } from '../../hooks/useCalendarSessionDates';
import { useGlobalFilters } from '../../hooks/useGlobalFilters';
import '../../styles/global-filters-override.css';
import { getVehicleDisplayName } from '../../utils/displayNames';
import { logger } from '../../utils/logger';
import AdvancedPDFExportModal from '../export/AdvancedPDFExportModal';

interface GlobalFiltersBarProps {
    hideEndDate?: boolean;
    hidePresets?: boolean;
    hideParks?: boolean;
    hidePDFButton?: boolean;
    singleVehicle?: boolean; // Si es true, solo permite seleccionar un vehículo
    hideVehicles?: boolean; // Si es true, oculta el selector de vehículos (para visor operativo)
    hideVehiclesInfo?: boolean; // Si es true, oculta la información de vehículos seleccionados
    onGenerateMonthlyReports?: () => Promise<void>;
    generatingAllReports?: boolean;
    reportGenerationProgress?: {
        current: number;
        total: number;
        currentDate: string;
    } | null;
    selectedVehicleId?: string | null;
    dailySummaries?: Array<{ vehicleId: string; date: string }>;
    sessions?: Array<{ vehicleId: string; dateKey?: string }>;
    /** Fechas (YYYY-MM-DD) con sesiones para marcar en el calendario (visor formación) */
    daysWithSessions?: string[];
    // 🆕 Botones de formación
    onCompareClick?: () => void;
    onSaveCaseClick?: () => void;
    showFormacionButtons?: boolean;
}

const GlobalFiltersBar: React.FC<GlobalFiltersBarProps> = ({
    hideEndDate = false,
    hidePresets = false,
    hideParks = false,
    hidePDFButton = false,
    singleVehicle = false,
    hideVehicles = false,
    hideVehiclesInfo = false,
    onGenerateMonthlyReports,
    generatingAllReports = false,
    reportGenerationProgress = null,
    selectedVehicleId,
    dailySummaries = [],
    sessions = [],
    daysWithSessions = [],
    onCompareClick,
    onSaveCaseClick,
    showFormacionButtons = false
}) => {
    const { user } = useAuth();
    const { anonymize } = useAppMode();
    const isManager = user?.role === 'MANAGER';
    const {
        filters,
        vehicles,
        fireStations,
        selectedFireStation,
        updateFilters,
        createPreset,
        deletePreset,
        selectFireStation,
        presets,
        applyPreset,
        activePreset
    } = useGlobalFilters();

    // 🔍 DEBUG: Ver qué datos tenemos
    useEffect(() => {
        logger.info('🔍 GlobalFiltersBar - Estado actual:', {
            vehiclesCount: vehicles.length,
            fireStationsCount: fireStations.length,
            selectedFireStation,
            hideParks,
            hidePDFButton,
            vehicles: vehicles.slice(0, 3),
            fireStations: fireStations.slice(0, 3)
        });
    }, [vehicles, fireStations, hideParks]);

    // Hook para exportación PDF
    const { exportPDF, exportPDFV2, exportPDFV2Alt, hasExportFunctionV2, hasExportFunctionV2Alt, isExporting } = usePDFExportContext();
    const { useAdvancedTimeline, setUseAdvancedTimeline, isVisorOperativoTab } = useVisorOperativo();
    const location = useLocation();
    const navigate = useNavigate();
    const formacionOptional = useFormacionContextOptional();
    // Mostrar botón Vista Básica/Avanzada en Visor Operativo (dashboard o formación)
    const showVistaToggle = isVisorOperativoTab ||
        location.pathname === '/dashboard/visor-operativo' ||
        location.pathname === '/formacion/visor' ||
        location.pathname === '/formacion/visor-operativo';
    // Mostrar botón "Añadir nuevo caso" en la barra del visor operativo (formación)
    const showAddCaseButton = location.pathname === '/formacion/visor' || location.pathname === '/formacion/visor-operativo';
    // "Evaluar sesión" solo si formación está habilitada para la organización
    const showEvaluateButton = showAddCaseButton && (user?.formacionHabilitada ?? false);
    // Modo compacto en visor para evitar superposición de iconos por falta de espacio
    const isVisorBar = showVistaToggle || showAddCaseButton;

    const [showSaveDialog, setShowSaveDialog] = useState(false);
    const [presetName, setPresetName] = useState('');
    const [presetToDelete, setPresetToDelete] = useState<string | null>(null);
    const [showAdvancedExportModal, setShowAdvancedExportModal] = useState(false);
    const [showNewPDFDialog, setShowNewPDFDialog] = useState(false);

    const handleVehicleChange = (event: any) => {
        const value = event.target.value;
        if (singleVehicle) {
            // Si es selección única, tomar solo el primer valor
            const vehicleId = typeof value === 'string' ? value : (Array.isArray(value) ? value[0] : '');
            updateFilters({ vehicles: vehicleId ? [vehicleId] : [] });
        } else {
            // Selección múltiple (comportamiento original)
            updateFilters({ vehicles: typeof value === 'string' ? value.split(',') : value });
        }
    };

    const handleSavePreset = () => {
        if (presetName.trim()) {
            createPreset(presetName.trim(), filters);
            setPresetName('');
            setShowSaveDialog(false);
            logger.info('Plantilla guardada:', presetName);
        }
    };

    const handleDeletePreset = (presetId: string, event: React.MouseEvent) => {
        event.stopPropagation(); // Evitar que se seleccione el preset al hacer clic en eliminar
        setPresetToDelete(presetId);
    };

    const confirmDeletePreset = () => {
        if (presetToDelete) {
            deletePreset(presetToDelete);
            setPresetToDelete(null);
        }
    };

    // ✅ CORREGIDO: Memoizar valores de fecha para evitar recálculos que bloquean la navegación
    const startDateValue = useMemo(() => {
        if (!filters.dateRange?.start || filters.dateRange.start === '') return null;
        try {
            const date = new Date(filters.dateRange.start + 'T00:00:00');
            return isNaN(date.getTime()) ? null : date;
        } catch {
            return null;
        }
    }, [filters.dateRange?.start]);

    const endDateValue = useMemo(() => {
        if (!filters.dateRange?.end || filters.dateRange.end === '') return null;
        try {
            const date = new Date(filters.dateRange.end + 'T00:00:00');
            return isNaN(date.getTime()) ? null : date;
        } catch {
            return null;
        }
    }, [filters.dateRange?.end]);

    // ✅ CORREGIDO: Memoizar minDate y maxDate para evitar recrearlos en cada render
    const minDate = useMemo(() => new Date('2020-01-01'), []);
    const maxDate = useMemo(() => new Date('2100-12-31'), []);

    // ✅ Hook que carga automáticamente fechas con sesiones para el calendario
    // Funciona en TODAS las páginas donde se muestra el calendario
    const {
        daysWithSessions: autoFetchedDays,
        handleMonthChange
    } = useCalendarSessionDates({
        vehicleIds: filters.vehicles || [],
        selectedDate: filters.dateRange?.start || undefined,
        externalDates: daysWithSessions
    });

    // Set de fechas con sesiones para marcar en el calendario
    const daysWithSessionsSet = useMemo(
        () => new Set(autoFetchedDays),
        [autoFetchedDays]
    );

    // Componente de día personalizado con punto azul para fechas con sesiones
    const renderSessionDay = useCallback((props: PickersDayProps) => {
        const d = props.day as Date;
        const key = d
            ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
            : '';
        const hasSessions = key && daysWithSessionsSet.has(key);
        return (
            <PickersDay
                {...props}
                sx={{
                    ...(typeof props.sx === 'object' && props.sx ? props.sx : {}),
                    ...(hasSessions
                        ? {
                            position: 'relative',
                            '&::after': {
                                content: '""',
                                position: 'absolute',
                                bottom: 2,
                                left: '50%',
                                transform: 'translateX(-50%)',
                                width: 6,
                                height: 6,
                                borderRadius: '50%',
                                bgcolor: '#1976d2',
                                boxShadow: '0 0 0 1px rgba(0,0,0,0.1)'
                            }
                        }
                        : {})
                }}
            />
        );
    }, [daysWithSessionsSet]);

    // Formatear vehículos seleccionados para mostrar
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

        if (selectedVehiclesList.length === 1) {
            const vehicle = selectedVehiclesList[0];
            return `Vehículo seleccionado: ${vehicle.identifier || vehicle.id} – ${getVehicleDisplayName(vehicle, anonymize)}`;
        }

        const vehicleNames = selectedVehiclesList
            .slice(0, 3)
            .map(v => `${v.identifier || v.id} – ${getVehicleDisplayName(v, anonymize)}`)
            .join(' · ');

        const remaining = selectedVehiclesList.length > 3
            ? ` (+${selectedVehiclesList.length - 3} más)`
            : '';

        return `Vehículos seleccionados (${selectedVehiclesList.length}): ${vehicleNames}${remaining}`;
    }, [filters.vehicles, vehicles, anonymize]);

    // ✅ ESTILOS COMPARTIDOS - Altura mínima para barra compacta (28px)
    const commonInputStyles = {
        height: '28px',
        minHeight: '28px',
        maxHeight: '28px',
        backgroundColor: '#ffffff',
        borderRadius: '4px',
        margin: 0,
        padding: 0,
        '& .MuiOutlinedInput-root': {
            height: '28px',
            margin: 0,
            padding: 0,
            backgroundColor: '#ffffff',
            '& fieldset': {
                borderColor: 'rgba(30, 58, 138, 0.3)',
                height: '28px'
            },
            '&:hover fieldset': {
                borderColor: 'rgba(30, 58, 138, 0.6)'
            },
            '&.Mui-focused fieldset': {
                borderColor: '#1e3a8a',
                borderWidth: '2px'
            }
        },
        '& .MuiInputBase-input': {
            padding: '2px 8px',
            height: '28px',
            fontSize: '0.75rem',
            fontWeight: 600,
            color: '#1e3a8a'
        },
        '& .MuiInputLabel-root': {
            fontSize: '0.75rem',
            fontWeight: 600,
            color: '#1e3a8a',
            transform: 'translate(14px, 8px) scale(0.75)',
            backgroundColor: '#ffffff',
            padding: '0 4px',
            '&.MuiInputLabel-shrink': {
                transform: 'translate(14px, -9px) scale(0.75)',
                top: '0px'
            }
        }
    };

    const commonButtonStyles = {
        fontSize: '0.75rem',
        height: '28px',
        minHeight: '28px',
        textTransform: 'none',
        fontWeight: 600
    };

    // La barra se renderiza desde MainLayout con position: fixed
    // Aquí solo definimos el contenido y estilos internos
    const filtersBarContent = (
        <LocalizationProvider dateAdapter={AdapterDateFns} adapterLocale={es}>
            <Box
                className="global-filters-bar"
                component="div"
                data-tour="filters-bar"
                sx={{
                    width: '100%',
                    minHeight: '36px',
                    background: '#ffffff',
                    backgroundColor: '#ffffff',
                    borderBottom: '1px solid rgba(0, 0, 0, 0.08)',
                    boxShadow: 'none',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '4px 10px',
                    boxSizing: 'border-box',
                    gap: '6px',
                    flexWrap: 'nowrap',
                    overflowX: 'auto',
                    overflowY: 'hidden',
                    margin: 0,
                    '& .MuiFormControl-root': {
                        margin: 0,
                        padding: 0
                    }
                }}
            >
                {/* ✅ GRUPO 1: Presets (Plantillas) - oculto en visor para ganar espacio */}
                {!hidePresets && !isVisorBar && (
                    <Box sx={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '6px',
                        flexShrink: 0
                    }}>
                        <FormControl
                            size="small"
                            sx={{
                                minWidth: '118px',
                                flexShrink: 0,
                                ...commonInputStyles
                            }}
                        >
                            <Select
                                value={activePreset || ''}
                                onChange={(e) => {
                                    const presetId = e.target.value;
                                    if (presetId) {
                                        applyPreset(presetId);
                                    }
                                }}
                                displayEmpty
                                inputProps={{ 'aria-label': 'Plantillas' }}
                                MenuProps={{
                                    PaperProps: {
                                        sx: {
                                            zIndex: 10000, // ✅ Z-index muy alto
                                            '& .MuiMenuItem-root': {
                                                color: '#000000'
                                            }
                                        }
                                    }
                                }}
                                renderValue={(selected) => {
                                    if (!selected || selected === '') {
                                        return 'Plantillas';
                                    }
                                    const preset = presets.find(p => p.id === selected);
                                    return preset?.name || selected;
                                }}
                                sx={{
                                    ...commonInputStyles,
                                    '& .MuiSelect-select': {
                                        padding: '4px 32px 4px 8px',
                                        color: '#000000',
                                        fontWeight: 700,
                                        display: 'flex',
                                        alignItems: 'center'
                                    },
                                    '& .MuiSelect-icon': {
                                        color: '#1e3a8a',
                                        right: '8px'
                                    }
                                }}
                            >
                                <MenuItem value="" sx={{ fontSize: '0.75rem', display: 'none' }}>Seleccionar plantilla...</MenuItem>
                                {presets.map((preset) => (
                                    <MenuItem
                                        key={preset.id}
                                        value={preset.id}
                                        sx={{
                                            fontSize: '0.75rem',
                                            display: 'flex',
                                            justifyContent: 'space-between',
                                            alignItems: 'center'
                                        }}
                                    >
                                        <span>{preset.name}</span>
                                        {/* Mostrar botón de eliminar para todos los presets excepto los marcados como isDefault */}
                                        {!preset.isDefault && (
                                            <IconButton
                                                size="small"
                                                onClick={(e) => handleDeletePreset(preset.id, e)}
                                                sx={{
                                                    ml: 1,
                                                    p: 0.5,
                                                    color: 'error.main',
                                                    '&:hover': {
                                                        backgroundColor: 'error.light',
                                                        color: 'error.dark'
                                                    }
                                                }}
                                            >
                                                <DeleteIcon sx={{ fontSize: '0.875rem' }} />
                                            </IconButton>
                                        )}
                                    </MenuItem>
                                ))}
                            </Select>
                        </FormControl>
                        <Tooltip title="Guardar filtros actuales como plantilla">
                            <Button
                                variant="outlined"
                                size="small"
                                onClick={() => setShowSaveDialog(true)}
                                sx={{
                                    ...commonButtonStyles,
                                    minWidth: '52px',
                                    borderColor: '#10b981',
                                    color: '#10b981',
                                    '&:hover': {
                                        borderColor: '#059669',
                                        backgroundColor: '#ecfdf5'
                                    }
                                }}
                                startIcon={<SaveIcon sx={{ fontSize: '0.875rem' }} />}
                            >
                                Guardar
                            </Button>
                        </Tooltip>
                    </Box>
                )}

                {/* ✅ GRUPO 2: Filtros principales (Parque, Vehículos, Fechas) - anchos y estilos unificados */}
                <Box sx={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                    flexShrink: 1,
                    flex: 1,
                    minWidth: 0
                }}>
                    {/* Autocomplete Parque - ancho fijo, mismo estilo que vehículos */}
                    {!hideParks && (
                        <Autocomplete
                            className="global-filters-park-autocomplete"
                            value={fireStations.find((s: any) => s.id === selectedFireStation) || null}
                            options={fireStations}
                            getOptionLabel={(option: any) => option?.name || ''}
                            onChange={(_, newValue: any) => selectFireStation(newValue?.id || '')}
                            size="small"
                            sx={{
                                minWidth: '180px',
                                width: '180px',
                                flexShrink: 0,
                                ...commonInputStyles,
                                '& .MuiOutlinedInput-root': {
                                    height: '28px',
                                    minHeight: '28px',
                                    maxHeight: '28px'
                                }
                            }}
                            slotProps={{
                                popper: {
                                    disablePortal: false,
                                    sx: { zIndex: 10000 },
                                    placement: 'bottom-start',
                                    modifiers: [{ name: 'offset', options: { offset: [0, 4] } }]
                                },
                                paper: {
                                    sx: {
                                        zIndex: 10000,
                                        minWidth: 180,
                                        maxWidth: 280,
                                        maxHeight: '70vh',
                                        boxShadow: '0 4px 6px rgba(0, 0, 0, 0.1)'
                                    }
                                }
                            }}
                            renderInput={(params) => (
                                <TextField
                                    {...params}
                                    label="Parque"
                                    placeholder="Seleccionar"
                                    InputLabelProps={{ ...params.InputLabelProps, shrink: true }}
                                />
                            )}
                        />
                    )}

                    {/* Autocomplete Vehículos - mismo ancho fijo y estilo que parque */}
                    {!hideVehicles && (
                        <FormControl
                            size="small"
                            sx={{ minWidth: '220px', flexShrink: 0 }}
                        >
                            <Autocomplete
                                className="global-filters-vehicles-autocomplete"
                                multiple={!singleVehicle}
                                value={(() => {
                                    const selectedIds = filters.vehicles || [];
                                    if (selectedIds.length === 0) return singleVehicle ? null : [];
                                    const match = (v: any, id: string) =>
                                        String(v.id) === String(id) || String(v.identifier) === String(id) || String(v.dobackId) === String(id);
                                    if (singleVehicle) {
                                        return vehicles.find(v => match(v, selectedIds[0])) || { id: selectedIds[0], name: `Vehículo ${selectedIds[0]}`, licensePlate: '' };
                                    }
                                    return selectedIds.map(id =>
                                        vehicles.find(v => match(v, id)) || { id, name: `Vehículo ${id}`, licensePlate: '' }
                                    );
                                })()}
                                options={vehicles}
                                getOptionLabel={(vehicle: any) => `${getVehicleDisplayName(vehicle, anonymize)} ${vehicle.licensePlate ? `(${vehicle.licensePlate})` : ''}`}
                                onChange={(_, newValue: any) => {
                                    if (singleVehicle) {
                                        const v = newValue;
                                        const id = v ? (v.id ?? v.identifier ?? v.dobackId) : '';
                                        updateFilters({ vehicles: id ? [id] : [] });
                                    } else {
                                        const ids = (Array.isArray(newValue) ? newValue : []).map((v: any) => v.id ?? v.identifier ?? v.dobackId).filter(Boolean);
                                        updateFilters({ vehicles: ids });
                                    }
                                }}
                                disableCloseOnSelect
                                disableClearable
                                size="small"
                                sx={{
                                    minWidth: '220px',
                                    width: '220px',
                                    flexShrink: 0,
                                    ...commonInputStyles,
                                    '& .MuiOutlinedInput-root': {
                                        height: '28px',
                                        minHeight: '28px',
                                        maxHeight: '28px'
                                    },
                                    '& .MuiAutocomplete-input': {
                                        minWidth: 0
                                    }
                                }}
                                renderTags={(value) => {
                                    if (value.length === 0) return null;
                                    const first = value[0];
                                    const shortName = first.name || first.identifier || String(first.id);
                                    const label = value.length === 1 ? shortName : `${shortName} +${value.length - 1}`;
                                    return (
                                        <Chip
                                            size="small"
                                            label={label}
                                            onDelete={() => updateFilters({ vehicles: [] })}
                                            sx={{
                                                fontSize: '0.75rem',
                                                fontWeight: 700,
                                                maxWidth: '100%',
                                                '& .MuiChip-label': { overflow: 'hidden', textOverflow: 'ellipsis' }
                                            }}
                                        />
                                    );
                                }}
                                slotProps={{
                                    popper: {
                                        disablePortal: false,
                                        sx: { zIndex: 10000 },
                                        placement: 'bottom-start',
                                        modifiers: [{ name: 'offset', options: { offset: [0, 4] } }]
                                    },
                                    paper: {
                                        sx: {
                                            zIndex: 10000,
                                            minWidth: 220,
                                            maxWidth: 320,
                                            maxHeight: '70vh',
                                            backgroundColor: '#ffffff',
                                            boxShadow: '0 4px 6px rgba(0, 0, 0, 0.1)'
                                        }
                                    }
                                }}
                                renderInput={(params) => (
                                    <TextField
                                        {...params}
                                        label="Vehículos"
                                        placeholder={filters.vehicles?.length ? '' : 'Selecciona vehículos para filtrar'}
                                        InputLabelProps={{ ...params.InputLabelProps, shrink: true }}
                                        inputProps={{
                                            ...params.inputProps,
                                            style: { ...(params.inputProps?.style as object), minWidth: 0 }
                                        }}
                                    />
                                )}
                            />
                            {!filters.vehicles?.length && (
                                <FormHelperText sx={{ mx: 0, mt: 0.5, fontSize: '0.7rem' }}>
                                    Selecciona al menos un vehículo para ver datos
                                </FormHelperText>
                            )}
                        </FormControl>
                    )}

                    {/* DatePicker Inicio - con puntos azules en días con sesiones */}
                    <DatePicker
                        label="Inicio"
                        value={startDateValue}
                        minDate={minDate}
                        maxDate={maxDate}
                        format="dd/MM/yyyy"
                        onMonthChange={handleMonthChange}
                        slots={
                            daysWithSessionsSet.size > 0
                                ? { day: renderSessionDay }
                                : undefined
                        }
                        slotProps={{
                            textField: {
                                size: 'small',
                                sx: {
                                    ...commonInputStyles,
                                    minWidth: '118px',
                                    flexShrink: 0
                                }
                            },
                            popper: {
                                sx: { zIndex: 10000 },
                                placement: 'bottom-start'
                            },
                            actionBar: {
                                actions: ['clear', 'today', 'cancel', 'accept']
                            }
                        }}
                        onChange={(date) => {
                            if (date) {
                                const year = date.getFullYear();
                                const month = String(date.getMonth() + 1).padStart(2, '0');
                                const day = String(date.getDate()).padStart(2, '0');
                                const newStartDate = `${year}-${month}-${day}`;
                                logger.info('📅 Cambiando fecha inicio:', { date, newStartDate, currentFilters: filters.dateRange });
                                updateFilters({
                                    dateRange: {
                                        ...filters.dateRange,
                                        start: newStartDate
                                    }
                                });
                            } else {
                                logger.info('📅 Limpiando fecha inicio');
                                updateFilters({
                                    dateRange: {
                                        ...filters.dateRange,
                                        start: ''
                                    }
                                });
                            }
                        }}
                    />

                    {/* DatePicker Fin - con puntos azules en días con sesiones */}
                    {!hideEndDate && (
                        <DatePicker
                            label="Fin"
                            value={endDateValue}
                            minDate={minDate}
                            maxDate={maxDate}
                            format="dd/MM/yyyy"
                            onMonthChange={handleMonthChange}
                            slots={
                                daysWithSessionsSet.size > 0
                                    ? { day: renderSessionDay }
                                    : undefined
                            }
                            slotProps={{
                                textField: {
                                    size: 'small',
                                    sx: {
                                        ...commonInputStyles,
                                        minWidth: '118px',
                                        flexShrink: 0
                                    }
                                },
                                popper: {
                                    sx: { zIndex: 10000 },
                                    placement: 'bottom-start'
                                },
                                actionBar: {
                                    actions: ['clear', 'today', 'cancel', 'accept']
                                }
                            }}
                            onChange={(date) => {
                                if (date) {
                                    const year = date.getFullYear();
                                    const month = String(date.getMonth() + 1).padStart(2, '0');
                                    const day = String(date.getDate()).padStart(2, '0');
                                    const newEndDate = `${year}-${month}-${day}`;
                                    logger.info('📅 Cambiando fecha fin:', { date, newEndDate, currentFilters: filters.dateRange });
                                    updateFilters({
                                        dateRange: {
                                            ...filters.dateRange,
                                            end: newEndDate
                                        }
                                    });
                                } else {
                                    logger.info('📅 Limpiando fecha fin');
                                    updateFilters({
                                        dateRange: {
                                            ...filters.dateRange,
                                            end: ''
                                        }
                                    });
                                }
                            }}
                        />
                    )}
                </Box>

                {/* ✅ GRUPO 3: Acciones (TV Wall, Vista Básica/Avanzada, Limpiar, PDF) - tamaños uniformes */}
                {(!hidePDFButton || showVistaToggle) && (
                    <Box sx={{
                        display: 'flex',
                        gap: '6px',
                        alignItems: 'center',
                        flexShrink: 0
                    }}>
                        {/* Botón Vista Básica/Avanzada */}
                        {showVistaToggle && (
                            <Tooltip title="Cambiar entre timeline simplificado y vista con HUD 3D">
                                <Button
                                    variant={useAdvancedTimeline ? 'contained' : 'outlined'}
                                    size="small"
                                    onClick={() => setUseAdvancedTimeline(!useAdvancedTimeline)}
                                    startIcon={useAdvancedTimeline ? <TableChartIcon sx={{ fontSize: '1rem' }} /> : <ViewTimelineIcon sx={{ fontSize: '1rem' }} />}
                                    sx={{
                                        ...commonButtonStyles,
                                        px: 2
                                    }}
                                >
                                    {useAdvancedTimeline ? 'Vista Básica' : 'Vista Avanzada'}
                                </Button>
                            </Tooltip>
                        )}
                        {/* Botón Añadir nuevo caso */}
                        {showAddCaseButton && (
                            <Tooltip title="Guardar esta sesión como caso de estudio">
                                <Button
                                    variant="contained"
                                    size="small"
                                    onClick={(e) => {
                                        e.preventDefault();
                                        e.stopPropagation();
                                        if (formacionOptional?.triggerAddCase) {
                                            formacionOptional.triggerAddCase();
                                        } else {
                                            navigate('/formacion/casos');
                                        }
                                    }}
                                    startIcon={<AddCircleOutlineIcon sx={{ fontSize: '1rem' }} />}
                                    sx={{
                                        ...commonButtonStyles,
                                        px: 2,
                                        backgroundColor: '#2563eb',
                                        color: 'white',
                                        '&:hover': { backgroundColor: '#1d4ed8' }
                                    }}
                                >
                                    Añadir nuevo caso
                                </Button>
                            </Tooltip>
                        )}
                        {/* Botón Evaluar sesión (solo org Formación) */}
                        {showEvaluateButton && (
                            <Tooltip title="Abrir evaluación de conductor">
                                <Button
                                    variant="contained"
                                    size="small"
                                    onClick={(e) => {
                                        e.preventDefault();
                                        e.stopPropagation();
                                        if (formacionOptional?.triggerEvaluate) {
                                            formacionOptional.triggerEvaluate();
                                        } else {
                                            navigate('/formacion/evaluacion');
                                        }
                                    }}
                                    startIcon={<AssessmentIcon sx={{ fontSize: '1rem' }} />}
                                    sx={{
                                        ...commonButtonStyles,
                                        px: 2,
                                        backgroundColor: '#ea580c',
                                        color: 'white',
                                        '&:hover': { backgroundColor: '#c2410c' }
                                    }}
                                >
                                    Evaluar sesión
                                </Button>
                            </Tooltip>
                        )}
                        {/* Botón Limpiar todo */}
                        {!hidePDFButton && (
                            <Tooltip title="Borrar vehículos y fechas seleccionados">
                                <Button
                                    variant="outlined"
                                    size="small"
                                    onClick={(e) => {
                                        e.preventDefault();
                                        e.stopPropagation();
                                        logger.info('Limpiando todos los filtros');
                                        updateFilters({
                                            vehicles: [],
                                            dateRange: { start: '', end: '' }
                                        });
                                    }}
                                    startIcon={<DeleteIcon sx={{ fontSize: '1rem' }} />}
                                    sx={{
                                        ...commonButtonStyles,
                                        fontSize: isVisorBar ? '0.7rem' : '0.75rem',
                                        minWidth: isVisorBar ? 'auto' : undefined,
                                        px: isVisorBar ? 1 : 2,
                                        borderColor: '#ef4444',
                                        color: '#ef4444',
                                        '&:hover': { borderColor: '#dc2626', backgroundColor: '#fef2f2' }
                                    }}
                                >
                                    Limpiar todo
                                </Button>
                            </Tooltip>
                        )}
                        {/* Botón PDF */}
                        {!hidePDFButton && (
                            <Tooltip title="Exportar reporte en PDF">
                                <Button
                                    data-tour="export-button"
                                    variant="outlined"
                                    size="small"
                                    onClick={(e) => {
                                        e.preventDefault();
                                        e.stopPropagation();
                                        logger.info('🔵 Botón PDF clickeado, abriendo modal de exportación');
                                        setShowAdvancedExportModal(true);
                                    }}
                                    disabled={isExporting || (!hasExportFunctionV2 && !hasExportFunctionV2Alt)}
                                    startIcon={<PdfIcon sx={{ fontSize: '1rem' }} />}
                                    sx={{
                                        ...commonButtonStyles,
                                        fontSize: isVisorBar ? '0.7rem' : '0.75rem',
                                        minWidth: isVisorBar ? 'auto' : '48px',
                                        px: isVisorBar ? 1 : 1.5,
                                        borderColor: '#3b82f6',
                                        color: '#3b82f6',
                                        '&:hover': { borderColor: '#2563eb', backgroundColor: '#eff6ff' },
                                        '&:disabled': { opacity: 0.5 }
                                    }}
                                >
                                    {isExporting ? '...' : 'PDF'}
                                </Button>
                            </Tooltip>
                        )}

                        {/* Botón PDF Nuevo (PDFV2) */}
                        {!hidePDFButton && (
                            <Tooltip title="Exportar reporte en PDF (Nuevo)">
                                <Button
                                    variant="contained"
                                    size="small"
                                    onClick={(e) => {
                                        e.preventDefault();
                                        e.stopPropagation();
                                        logger.info('🟣 Botón PDF Nuevo clickeado, abriendo selector de método');
                                        if (!hasExportFunctionV2 && !hasExportFunctionV2Alt) {
                                            toast.error('PDF Nuevo no disponible en esta pantalla');
                                            return;
                                        }
                                        setShowNewPDFDialog(true);
                                    }}
                                    disabled={isExporting || (!hasExportFunctionV2 && !hasExportFunctionV2Alt)}
                                    startIcon={<AutoAwesomeIcon sx={{ fontSize: '1rem' }} />}
                                    sx={{
                                        ...commonButtonStyles,
                                        fontSize: isVisorBar ? '0.7rem' : '0.75rem',
                                        minWidth: isVisorBar ? 'auto' : '48px',
                                        px: isVisorBar ? 1 : 1.5,
                                        backgroundColor: '#7c3aed',
                                        color: '#ffffff',
                                        '&:hover': { backgroundColor: '#6d28d9' },
                                        '&:disabled': { opacity: 0.5 }
                                    }}
                                >
                                    {isExporting ? '...' : 'PDF Nuevo'}
                                </Button>
                            </Tooltip>
                        )}

                        {/* Botón Reportes del Mes - Solo para ADMIN */}
                        {onGenerateMonthlyReports && selectedVehicleId && !isManager && (
                            <Button
                                variant="outlined"
                                size="small"
                                onClick={async (e) => {
                                    e.preventDefault();
                                    e.stopPropagation();
                                    logger.info('🔵 Iniciando generación de reportes mensuales');
                                    try {
                                        await onGenerateMonthlyReports();
                                    } catch (error) {
                                        logger.error('❌ Error en generateMonthlyReports', { error });
                                    }
                                }}
                                disabled={generatingAllReports}
                                startIcon={<PdfIcon sx={{ fontSize: '0.9rem' }} />}
                                sx={{
                                    ...commonButtonStyles,
                                    borderColor: '#10b981',
                                    color: '#10b981',
                                    '&:hover': {
                                        borderColor: '#059669',
                                        backgroundColor: '#ecfdf5'
                                    },
                                    '&:disabled': {
                                        opacity: 0.5
                                    }
                                }}
                            >
                                {generatingAllReports && reportGenerationProgress
                                    ? `Generando... (${reportGenerationProgress.current}/${reportGenerationProgress.total})`
                                    : (() => {
                                        // Calcular días del mes seleccionado
                                        const fromDate = filters.dateRange?.start ? new Date(filters.dateRange.start) : null;
                                        const toDate = filters.dateRange?.end ? new Date(filters.dateRange.end) : null;

                                        let summariesForVehicle = dailySummaries.filter(s => s.vehicleId === selectedVehicleId);
                                        if (fromDate && toDate) {
                                            summariesForVehicle = summariesForVehicle.filter(s => {
                                                const date = new Date(s.date);
                                                return date >= fromDate && date <= toDate;
                                            });
                                        }

                                        const uniqueDays = summariesForVehicle.length > 0
                                            ? summariesForVehicle.length
                                            : (() => {
                                                let sessionsForVehicle = sessions.filter(s => s.vehicleId === selectedVehicleId);
                                                if (fromDate && toDate) {
                                                    sessionsForVehicle = sessionsForVehicle.filter(s => {
                                                        if (!s.dateKey) return false;
                                                        const date = new Date(`${s.dateKey}T00:00:00`);
                                                        return date >= fromDate && date <= toDate;
                                                    });
                                                }
                                                return new Set(sessionsForVehicle.map(s => s.dateKey).filter(Boolean)).size;
                                            })();

                                        return `Reportes Mes${uniqueDays > 0 ? ` (${uniqueDays})` : ''}`;
                                    })()
                                }
                            </Button>
                        )}

                        {generatingAllReports && reportGenerationProgress && (
                            <Typography variant="caption" sx={{ fontSize: '0.65rem', color: 'text.secondary', whiteSpace: 'nowrap' }}>
                                {reportGenerationProgress.currentDate}
                            </Typography>
                        )}
                    </Box>
                )}

                {/* ✅ GRUPO 4: Botones de Formación */}
                {showFormacionButtons && (
                    <Box sx={{
                        display: 'flex',
                        gap: '6px',
                        alignItems: 'center',
                        flexShrink: 0
                    }}>
                        <Button
                            variant="contained"
                            size="small"
                            onClick={onCompareClick}
                            disableRipple
                            sx={{
                                ...commonButtonStyles,
                                backgroundColor: '#9333ea',
                                color: 'white',
                                px: 1.5,
                                boxShadow: 'none',
                                '&:hover': {
                                    backgroundColor: '#7e22ce',
                                    boxShadow: 'none'
                                }
                            }}
                        >
                            🟣 Comparar
                        </Button>

                        <Button
                            variant="contained"
                            size="small"
                            onClick={onSaveCaseClick}
                            disableRipple
                            sx={{
                                ...commonButtonStyles,
                                backgroundColor: '#2563eb',
                                color: 'white',
                                px: 1.5,
                                boxShadow: 'none',
                                '&:hover': {
                                    backgroundColor: '#1d4ed8',
                                    boxShadow: 'none'
                                }
                            }}
                        >
                            🔵 Guardar Caso
                        </Button>
                    </Box>
                )}

                {/* Dialog para guardar preset */}
                <Dialog
                    open={showSaveDialog}
                    onClose={() => {
                        setShowSaveDialog(false);
                        setPresetName('');
                    }}
                    maxWidth="sm"
                    fullWidth
                >
                    <DialogTitle>
                        Guardar Plantilla de Filtros
                    </DialogTitle>
                    <DialogContent>
                        <TextField
                            fullWidth
                            label="Nombre de la plantilla"
                            placeholder="Ej: Las Rozas - Vehículo X - Noviembre"
                            value={presetName}
                            onChange={(e) => setPresetName(e.target.value)}
                            size="small"
                            sx={{ mt: 2 }}
                            onKeyPress={(e) => {
                                if (e.key === 'Enter' && presetName.trim()) {
                                    handleSavePreset();
                                }
                            }}
                            autoFocus
                        />
                        <Typography variant="caption" color="text.secondary" sx={{ mt: 1, display: 'block' }}>
                            Se guardará: Parque &quot;{fireStations.find(s => s.id === selectedFireStation)?.name || 'Todos'}&quot;,
                            {filters.vehicles.length > 0
                                ? ` ${filters.vehicles.length} vehículo(s) seleccionado(s),`
                                : ' todos los vehículos,'}
                            fechas del {filters.dateRange?.start || 'inicio'} al {filters.dateRange?.end || 'fin'}
                        </Typography>
                    </DialogContent>
                    <DialogActions>
                        <Button onClick={() => {
                            setShowSaveDialog(false);
                            setPresetName('');
                        }}>
                            Cancelar
                        </Button>
                        <Button
                            variant="contained"
                            onClick={handleSavePreset}
                            disabled={!presetName.trim()}
                            startIcon={<SaveIcon />}
                        >
                            Guardar
                        </Button>
                    </DialogActions>
                </Dialog>

                {/* Dialog de confirmación para eliminar preset */}
                <Dialog
                    open={presetToDelete !== null}
                    onClose={() => setPresetToDelete(null)}
                    maxWidth="sm"
                    fullWidth
                >
                    <DialogTitle>
                        Eliminar Plantilla
                    </DialogTitle>
                    <DialogContent>
                        <Typography>
                            ¿Estás seguro de que quieres eliminar la plantilla &quot;{presets.find(p => p.id === presetToDelete)?.name || ''}&quot;?
                        </Typography>
                        <Typography variant="caption" color="text.secondary" sx={{ mt: 1, display: 'block' }}>
                            Esta acción no se puede deshacer.
                        </Typography>
                    </DialogContent>
                    <DialogActions>
                        <Button onClick={() => setPresetToDelete(null)}>
                            Cancelar
                        </Button>
                        <Button
                            variant="contained"
                            color="error"
                            onClick={confirmDeletePreset}
                            startIcon={<DeleteIcon />}
                        >
                            Eliminar
                        </Button>
                    </DialogActions>
                </Dialog>

                <Dialog open={showNewPDFDialog} onClose={() => setShowNewPDFDialog(false)} maxWidth="xs" fullWidth>
                    <DialogTitle>Selecciona motor PDF nuevo</DialogTitle>
                    <DialogContent>
                        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                            Elige el motor nuevo para exportar desde esta pantalla.
                        </Typography>
                        <Button
                            fullWidth
                            variant="outlined"
                            disabled={!hasExportFunctionV2 || isExporting}
                            sx={{ mb: 1.2, justifyContent: 'flex-start' }}
                            onClick={async () => {
                                setShowNewPDFDialog(false);
                                if (!hasExportFunctionV2) return;
                                await exportPDFV2();
                            }}
                        >
                            Nuevo A · API v2 Reports (/api/v2/reports)
                        </Button>
                        <Button
                            fullWidth
                            variant="outlined"
                            disabled={!hasExportFunctionV2Alt || isExporting}
                            sx={{ justifyContent: 'flex-start' }}
                            onClick={async () => {
                                setShowNewPDFDialog(false);
                                if (!hasExportFunctionV2Alt) return;
                                await exportPDFV2Alt();
                            }}
                        >
                            Nuevo B · Motor PDF-V2 (/api/pdf-v2)
                        </Button>
                    </DialogContent>
                    <DialogActions>
                        <Button onClick={() => setShowNewPDFDialog(false)}>Cancelar</Button>
                    </DialogActions>
                </Dialog>

                {/* Modal de Exportación Avanzada */}
                <AdvancedPDFExportModal
                    open={showAdvancedExportModal}
                    onClose={() => setShowAdvancedExportModal(false)}
                />
            </Box>
        </LocalizationProvider>
    );

    return filtersBarContent;
};

export default GlobalFiltersBar;
