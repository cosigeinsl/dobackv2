import { Delete as DeleteIcon, PictureAsPdf as PdfIcon, Save as SaveIcon } from '@mui/icons-material';
import {
    Box,
    Button,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
    FormControl,
    IconButton,
    MenuItem,
    Select,
    TextField,
    Typography
} from '@mui/material';
import { AdapterDateFns } from '@mui/x-date-pickers/AdapterDateFns';
import { DatePicker } from '@mui/x-date-pickers/DatePicker';
import { LocalizationProvider } from '@mui/x-date-pickers/LocalizationProvider';
import { es } from 'date-fns/locale';
import React, { useMemo, useState } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { usePDFExportContext } from '../../contexts/PDFExportContext';
import { useGlobalFilters } from '../../hooks/useGlobalFilters';
import '../../styles/global-filters-override.css';
import { logger } from '../../utils/logger';
import AdvancedPDFExportModal from '../export/AdvancedPDFExportModal';

interface GlobalFiltersBarProps {
    hideEndDate?: boolean;
    hidePresets?: boolean;
    hideParks?: boolean;
    hidePDFButton?: boolean;
    position?: 'fixed' | 'relative';
    singleVehicle?: boolean; // Si es true, solo permite seleccionar un vehículo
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
}

const GlobalFiltersBar: React.FC<GlobalFiltersBarProps> = ({
    hideEndDate = false,
    hidePresets = false,
    hideParks = false,
    hidePDFButton = false,
    position = 'fixed',
    singleVehicle = false,
    onGenerateMonthlyReports,
    generatingAllReports = false,
    reportGenerationProgress = null,
    selectedVehicleId,
    dailySummaries = [],
    sessions = []
}) => {
    const { user } = useAuth();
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

    // Hook para exportación PDF
    const { exportPDF, isExporting } = usePDFExportContext();

    const [showSaveDialog, setShowSaveDialog] = useState(false);
    const [presetName, setPresetName] = useState('');
    const [presetToDelete, setPresetToDelete] = useState<string | null>(null);
    const [showAdvancedExportModal, setShowAdvancedExportModal] = useState(false);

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
            return `Vehículo seleccionado: ${vehicle.identifier || vehicle.id} – ${vehicle.name}`;
        }

        const vehicleNames = selectedVehiclesList
            .slice(0, 3)
            .map(v => `${v.identifier || v.id} – ${v.name}`)
            .join(' · ');

        const remaining = selectedVehiclesList.length > 3
            ? ` (+${selectedVehiclesList.length - 3} más)`
            : '';

        return `Vehículos seleccionados (${selectedVehiclesList.length}): ${vehicleNames}${remaining}`;
    }, [filters.vehicles, vehicles]);

    return (
        <LocalizationProvider dateAdapter={AdapterDateFns} adapterLocale={es}>
            <Box
                className="global-filters-bar"
                sx={{
                    position: position,
                    ...(position === 'fixed' && {
                        top: '80px', // Separación del menú superior
                        left: '0',
                        width: '100%',
                        zIndex: 999
                    }),
                    height: '60px',
                    minHeight: '60px',
                    overflow: 'visible',
                    maxHeight: '60px',
                    backgroundColor: '#ffffff',
                    borderBottom: '1px solid rgba(14, 165, 233, 0.2)',
                    boxShadow: '0 2px 4px rgba(0,0,0,0.05)',
                    display: 'flex !important',
                    alignItems: 'center !important',
                    justifyContent: position === 'relative' ? 'flex-start' : 'space-evenly',
                    padding: position === 'relative' ? '4px 12px' : '4px 24px',
                    boxSizing: 'border-box',
                    overflowX: 'auto',
                    overflowY: 'hidden',
                    gap: position === 'relative' ? '8px' : '16px',
                    flexWrap: position === 'relative' ? 'nowrap' : 'nowrap',
                    '& .MuiFormControl-root': {
                        marginBottom: '0 !important',
                        paddingBottom: '0 !important'
                    },
                    '& .MuiOutlinedInput-root': {
                        marginBottom: '0 !important',
                        paddingBottom: '0 !important',
                        height: '32px !important'
                    },
                    '& .MuiInputLabel-root': {
                        transform: 'translate(14px, 10px) scale(0.75) !important',
                        top: '-1px !important',
                        backgroundColor: 'white !important',
                        padding: '0 4px !important',
                        '&.MuiInputLabel-shrink': {
                            transform: 'translate(14px, -9px) scale(0.75) !important',
                            top: '0px !important'
                        }
                    },
                    '& .MuiOutlinedInput-input': {
                        padding: '4px 8px !important'
                    }
                }}
            >
                {/* Desplegable de Presets */}
                {!hidePresets && (
                    <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', flexShrink: 0, overflow: 'visible', gap: 0, marginBottom: 0, paddingBottom: 0, lineHeight: 1 }}>
                        <FormControl size="small" sx={{
                            minWidth: position === 'relative' ? '120px !important' : '140px !important',
                            flexShrink: 0,
                            backgroundColor: '#ffffff !important',
                            borderRadius: '4px',
                            margin: 0,
                            padding: 0,
                            marginBottom: 0,
                            paddingBottom: 0,
                            lineHeight: 1,
                            '& .MuiFormControl-root': {
                                marginBottom: 0,
                                paddingBottom: 0,
                                backgroundColor: '#ffffff !important',
                                lineHeight: 1
                            },
                            '& .MuiInputBase-root': {
                                backgroundColor: '#ffffff !important',
                                borderRadius: '4px',
                                margin: 0,
                                padding: 0,
                                marginBottom: 0,
                                paddingBottom: 0,
                                height: '32px !important',
                                lineHeight: 1,
                                '&::after': {
                                    display: 'none'
                                }
                            },
                            '& .MuiOutlinedInput-notchedOutline': {
                                borderColor: 'rgba(30, 58, 138, 0.3)',
                                backgroundColor: '#ffffff !important',
                                marginBottom: 0,
                                paddingBottom: 0,
                                height: '32px !important'
                            },
                            '& .MuiOutlinedInput-root': {
                                marginBottom: 0,
                                paddingBottom: 0,
                                height: '32px !important',
                                backgroundColor: '#ffffff !important',
                                '& fieldset': {
                                    marginBottom: 0,
                                    paddingBottom: 0,
                                    height: '32px !important',
                                    backgroundColor: '#ffffff !important'
                                }
                            },
                            '&:hover .MuiOutlinedInput-notchedOutline': {
                                borderColor: 'rgba(30, 58, 138, 0.6)'
                            },
                            '&.Mui-focused .MuiOutlinedInput-notchedOutline': {
                                borderColor: '#1e3a8a',
                                borderWidth: '2px'
                            }
                        }}>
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
                                    fontSize: '0.7rem !important',
                                    height: '32px !important',
                                    backgroundColor: '#ffffff !important',
                                    borderRadius: '4px',
                                    margin: 0,
                                    padding: 0,
                                    marginBottom: 0,
                                    paddingBottom: 0,
                                    '& .MuiSelect-select': {
                                        padding: '4px 8px !important',
                                        paddingRight: '32px !important',
                                        backgroundColor: '#ffffff !important',
                                        color: '#000000 !important',
                                        fontWeight: 700,
                                        lineHeight: 1,
                                        display: 'flex !important',
                                        alignItems: 'center',
                                        opacity: '1 !important',
                                        visibility: 'visible !important',
                                        position: 'relative !important',
                                        zIndex: 10
                                    },
                                    '& .MuiSelect-nativeInput': {
                                        zIndex: 0
                                    },
                                    '& .MuiOutlinedInput-notchedOutline': {
                                        zIndex: 1,
                                        marginBottom: 0,
                                        paddingBottom: 0,
                                        backgroundColor: '#ffffff !important',
                                        height: '32px !important',
                                        borderColor: 'rgba(30, 58, 138, 0.3) !important',
                                        borderWidth: '1px !important',
                                        borderStyle: 'solid !important',
                                        boxSizing: 'border-box !important',
                                        overflow: 'visible !important'
                                    },
                                    '& .MuiSelect-icon': {
                                        color: '#000000 !important',
                                        right: '8px',
                                        zIndex: 11
                                    },
                                    '& .MuiOutlinedInput-root': {
                                        marginBottom: 0,
                                        paddingBottom: 0,
                                        height: '32px !important',
                                        backgroundColor: '#ffffff !important',
                                        overflow: 'visible !important',
                                        '& fieldset': {
                                            marginBottom: 0,
                                            paddingBottom: 0,
                                            height: '32px !important',
                                            backgroundColor: '#ffffff !important',
                                            borderColor: 'rgba(30, 58, 138, 0.3) !important',
                                            borderWidth: '1px !important',
                                            borderStyle: 'solid !important',
                                            boxSizing: 'border-box !important',
                                            overflow: 'visible !important'
                                        }
                                    },
                                    '&:hover .MuiOutlinedInput-notchedOutline': {
                                        borderColor: 'rgba(30, 58, 138, 0.6) !important'
                                    },
                                    '&.Mui-focused .MuiOutlinedInput-notchedOutline': {
                                        borderColor: '#1e3a8a !important',
                                        borderWidth: '2px !important'
                                    },
                                    '& .MuiInputBase-input': {
                                        backgroundColor: '#ffffff !important',
                                        color: '#000000 !important',
                                        lineHeight: 1,
                                        fontWeight: 700,
                                        opacity: '1 !important',
                                        visibility: 'visible !important',
                                        WebkitTextFillColor: '#000000 !important'
                                    },
                                    '& input': {
                                        color: '#000000 !important',
                                        WebkitTextFillColor: '#000000 !important'
                                    },
                                    '& *': {
                                        color: '#000000 !important'
                                    },
                                    '&::after': {
                                        display: 'none'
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
                        <Button
                            variant="outlined"
                            size="small"
                            onClick={() => setShowSaveDialog(true)}
                            sx={{
                                fontSize: '0.7rem',
                                height: '32px',
                                minWidth: '60px',
                                textTransform: 'none',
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
                    </Box>
                )}

                {/* Filtros: Parque, Vehículos, Fechas */}
                <Box sx={{ display: 'flex', alignItems: 'center', gap: position === 'relative' ? '8px' : '12px', flexShrink: 0, lineHeight: 1 }}>
                    {/* Select Parque */}
                    {!hideParks && (
                        <FormControl size="small" sx={{
                            minWidth: position === 'relative' ? '120px !important' : '140px !important',
                            flexShrink: 0,
                            backgroundColor: 'white !important',
                            borderRadius: '4px',
                            margin: 0,
                            padding: 0,
                            marginBottom: 0,
                            paddingBottom: 0,
                            lineHeight: 1,
                            '& .MuiFormControl-root': {
                                marginBottom: 0,
                                paddingBottom: 0,
                                backgroundColor: '#ffffff !important',
                                lineHeight: 1
                            },
                            '& .MuiInputBase-root': {
                                backgroundColor: '#ffffff !important',
                                borderRadius: '4px',
                                margin: 0,
                                padding: 0,
                                marginBottom: 0,
                                paddingBottom: 0,
                                height: '32px !important',
                                lineHeight: 1,
                                '&::after': {
                                    display: 'none'
                                }
                            },
                            '& .MuiOutlinedInput-notchedOutline': {
                                borderColor: 'rgba(30, 58, 138, 0.3)',
                                backgroundColor: '#ffffff !important',
                                marginBottom: 0,
                                paddingBottom: 0
                            },
                            '&:hover .MuiOutlinedInput-notchedOutline': {
                                borderColor: 'rgba(30, 58, 138, 0.6)'
                            },
                            '&.Mui-focused .MuiOutlinedInput-notchedOutline': {
                                borderColor: '#1e3a8a',
                                borderWidth: '2px'
                            }
                        }}>
                            <Select
                                value={selectedFireStation}
                                onChange={(e) => selectFireStation(e.target.value)}
                                displayEmpty
                                inputProps={{ 'aria-label': 'Parque' }}
                                MenuProps={{
                                    disablePortal: false,
                                    keepMounted: true,
                                    PaperProps: {
                                        sx: {
                                            '& .MuiMenuItem-root': {
                                                color: '#000000'
                                            },
                                            zIndex: 2500,
                                            maxHeight: 320,
                                            overflowY: 'auto'
                                        }
                                    }
                                }}
                                renderValue={(selected) => {
                                    if (!selected || selected === '') {
                                        return 'Parque';
                                    }
                                    const station = fireStations.find((s: any) => s.id === selected);
                                    return station?.name || selected;
                                }}
                                sx={{
                                    fontSize: '0.7rem !important',
                                    height: '32px !important',
                                    backgroundColor: '#ffffff !important',
                                    borderRadius: '4px',
                                    margin: 0,
                                    padding: 0,
                                    marginBottom: 0,
                                    paddingBottom: 0,
                                    '& .MuiSelect-select': {
                                        padding: '4px 8px !important',
                                        paddingRight: '32px !important',
                                        backgroundColor: '#ffffff !important',
                                        color: '#000000 !important',
                                        fontWeight: 700,
                                        lineHeight: 1,
                                        display: 'flex !important',
                                        alignItems: 'center',
                                        opacity: '1 !important',
                                        visibility: 'visible !important',
                                        position: 'relative !important',
                                        zIndex: 10
                                    },
                                    '& .MuiSelect-nativeInput': {
                                        zIndex: 0
                                    },
                                    '& .MuiOutlinedInput-notchedOutline': {
                                        zIndex: 1,
                                        marginBottom: 0,
                                        paddingBottom: 0,
                                        backgroundColor: '#ffffff !important',
                                        height: '32px !important',
                                        borderColor: 'rgba(30, 58, 138, 0.3) !important',
                                        borderWidth: '1px !important',
                                        borderStyle: 'solid !important',
                                        boxSizing: 'border-box !important',
                                        overflow: 'visible !important'
                                    },
                                    '& .MuiSelect-icon': {
                                        color: '#000000 !important',
                                        right: '8px',
                                        zIndex: 11
                                    },
                                    '& .MuiOutlinedInput-root': {
                                        marginBottom: 0,
                                        paddingBottom: 0,
                                        height: '32px !important',
                                        backgroundColor: '#ffffff !important',
                                        overflow: 'visible !important',
                                        '& fieldset': {
                                            marginBottom: 0,
                                            paddingBottom: 0,
                                            height: '32px !important',
                                            backgroundColor: '#ffffff !important',
                                            borderColor: 'rgba(30, 58, 138, 0.3) !important',
                                            borderWidth: '1px !important',
                                            borderStyle: 'solid !important',
                                            boxSizing: 'border-box !important',
                                            overflow: 'visible !important'
                                        }
                                    },
                                    '&:hover .MuiOutlinedInput-notchedOutline': {
                                        borderColor: 'rgba(30, 58, 138, 0.6) !important'
                                    },
                                    '&.Mui-focused .MuiOutlinedInput-notchedOutline': {
                                        borderColor: '#1e3a8a !important',
                                        borderWidth: '2px !important'
                                    },
                                    '& .MuiInputBase-input': {
                                        backgroundColor: '#ffffff !important',
                                        color: '#000000 !important',
                                        lineHeight: 1,
                                        fontWeight: 700,
                                        opacity: '1 !important',
                                        visibility: 'visible !important',
                                        WebkitTextFillColor: '#000000 !important'
                                    },
                                    '& input': {
                                        color: '#000000 !important',
                                        WebkitTextFillColor: '#000000 !important'
                                    },
                                    '& *': {
                                        color: '#000000 !important'
                                    },
                                    '&::after': {
                                        display: 'none'
                                    }
                                }}
                            >
                                <MenuItem value="" sx={{ fontSize: '0.75rem', display: 'none' }}>Todos los Parques</MenuItem>
                                {fireStations.map((station: any) => (
                                    <MenuItem key={station.id} value={station.id} sx={{ fontSize: '0.75rem' }}>
                                        {station.name}
                                    </MenuItem>
                                ))}
                            </Select>
                        </FormControl>
                    )}

                    {/* Select Vehículos */}
                    <FormControl size="small" sx={{
                        minWidth: position === 'relative' ? '140px !important' : '160px !important',
                        flexShrink: 0,
                        backgroundColor: 'white !important',
                        borderRadius: '4px',
                        margin: 0,
                        padding: 0,
                        marginBottom: 0,
                        paddingBottom: 0,
                        '& .MuiFormControl-root': {
                            marginBottom: 0,
                            paddingBottom: 0,
                            backgroundColor: '#ffffff !important'
                        },
                        '& .MuiInputBase-root': {
                            backgroundColor: '#ffffff !important',
                            borderRadius: '4px',
                            margin: 0,
                            padding: 0,
                            marginBottom: 0,
                            paddingBottom: 0,
                            height: '32px !important'
                        },
                        '& .MuiOutlinedInput-notchedOutline': {
                            borderColor: 'rgba(30, 58, 138, 0.3)',
                            backgroundColor: '#ffffff !important',
                            marginBottom: 0,
                            paddingBottom: 0,
                            height: '32px !important'
                        },
                        '& .MuiOutlinedInput-root': {
                            marginBottom: 0,
                            paddingBottom: 0,
                            height: '32px !important',
                            backgroundColor: '#ffffff !important',
                            '& fieldset': {
                                marginBottom: 0,
                                paddingBottom: 0,
                                height: '32px !important',
                                backgroundColor: '#ffffff !important',
                                borderColor: 'rgba(30, 58, 138, 0.3) !important'
                            }
                        },
                        '&:hover .MuiOutlinedInput-notchedOutline': {
                            borderColor: 'rgba(30, 58, 138, 0.6)'
                        },
                        '&.Mui-focused .MuiOutlinedInput-notchedOutline': {
                            borderColor: '#1e3a8a',
                            borderWidth: '2px'
                        }
                    }}>
                        <Select
                            multiple={!singleVehicle}
                            value={singleVehicle ? (filters.vehicles.length > 0 ? filters.vehicles[0] : '') : filters.vehicles}
                            onChange={handleVehicleChange}
                            displayEmpty
                            inputProps={{ 'aria-label': 'Vehículos' }}
                            MenuProps={{
                                disablePortal: false,
                                keepMounted: true,
                                PaperProps: {
                                    sx: {
                                        '& .MuiMenuItem-root': {
                                            color: '#000000'
                                        },
                                        zIndex: 2500,
                                        maxHeight: 320,
                                        overflowY: 'auto'
                                    }
                                }
                            }}
                            renderValue={(selected) => {
                                const selectedArray = singleVehicle
                                    ? (selected ? [selected] : [])
                                    : (Array.isArray(selected) ? selected : []);

                                if (selectedArray.length === 0) {
                                    return 'Vehículos';
                                }

                                const firstVehicle = vehicles.find(v =>
                                    v.id === selectedArray[0] ||
                                    v.identifier === selectedArray[0] ||
                                    v.dobackId === selectedArray[0]
                                );
                                const label = selectedArray.length > 1
                                    ? `${firstVehicle?.name || selectedArray[0]} +${selectedArray.length - 1}`
                                    : firstVehicle?.name || selectedArray[0];

                                return label;
                            }}
                            sx={{
                                fontSize: '0.7rem !important',
                                height: '32px !important',
                                backgroundColor: '#ffffff !important',
                                borderRadius: '4px',
                                margin: 0,
                                padding: 0,
                                marginBottom: 0,
                                paddingBottom: 0,
                                '& .MuiSelect-select': {
                                    padding: '4px 8px !important',
                                    paddingRight: '32px !important',
                                    backgroundColor: '#ffffff !important',
                                    color: '#000000 !important',
                                    fontWeight: 700,
                                    lineHeight: 1,
                                    display: 'flex !important',
                                    alignItems: 'center',
                                    opacity: '1 !important',
                                    visibility: 'visible !important',
                                    position: 'relative !important',
                                    zIndex: 10
                                },
                                '& .MuiSelect-nativeInput': {
                                    zIndex: 0
                                },
                                '& .MuiOutlinedInput-notchedOutline': {
                                    zIndex: 1,
                                    marginBottom: 0,
                                    paddingBottom: 0,
                                    backgroundColor: '#ffffff !important',
                                    height: '32px !important',
                                    borderColor: 'rgba(30, 58, 138, 0.3) !important',
                                    borderWidth: '1px !important',
                                    borderStyle: 'solid !important',
                                    boxSizing: 'border-box !important',
                                    overflow: 'visible !important'
                                },
                                '& .MuiSelect-icon': {
                                    color: '#000000 !important',
                                    right: '8px',
                                    zIndex: 11
                                },
                                '& .MuiOutlinedInput-root': {
                                    marginBottom: 0,
                                    paddingBottom: 0,
                                    height: '32px !important',
                                    backgroundColor: '#ffffff !important',
                                    '& fieldset': {
                                        marginBottom: 0,
                                        paddingBottom: 0,
                                        height: '32px !important',
                                        backgroundColor: '#ffffff !important',
                                        borderColor: 'rgba(30, 58, 138, 0.3) !important'
                                    }
                                },
                                '&:hover .MuiOutlinedInput-notchedOutline': {
                                    borderColor: 'rgba(30, 58, 138, 0.6) !important'
                                },
                                '&.Mui-focused .MuiOutlinedInput-notchedOutline': {
                                    borderColor: '#1e3a8a !important',
                                    borderWidth: '2px !important'
                                },
                                '& .MuiInputBase-input': {
                                    backgroundColor: '#ffffff !important',
                                    color: '#000000 !important',
                                    fontWeight: 700,
                                    opacity: '1 !important',
                                    visibility: 'visible !important',
                                    WebkitTextFillColor: '#000000 !important'
                                },
                                '& input': {
                                    color: '#000000 !important',
                                    WebkitTextFillColor: '#000000 !important'
                                },
                                '& *': {
                                    color: '#000000 !important'
                                },
                                '&::after': {
                                    display: 'none'
                                }
                            }}
                        >
                            {vehicles.map((vehicle) => (
                                <MenuItem key={vehicle.id} value={vehicle.id} sx={{ fontSize: '0.75rem' }}>
                                    {vehicle.name}
                                </MenuItem>
                            ))}
                        </Select>
                    </FormControl>

                    <DatePicker
                        label="Inicio"
                        value={startDateValue}
                        minDate={minDate}
                        maxDate={maxDate}
                        format="dd/MM/yyyy"
                        slotProps={{
                            textField: {
                                size: 'small',
                                sx: {
                                    fontSize: '0.7rem !important',
                                    height: '32px !important',
                                    minWidth: position === 'relative' ? '120px !important' : '140px !important',
                                    flexShrink: 0,
                                    backgroundColor: '#ffffff !important',
                                    borderRadius: '4px',
                                    margin: 0,
                                    padding: 0,
                                    marginBottom: 0,
                                    paddingBottom: 0,
                                    color: '#1e3a8a !important',
                                    '& .MuiInputBase-root': {
                                        pointerEvents: 'auto',
                                        height: '32px !important',
                                        backgroundColor: '#ffffff !important',
                                        borderRadius: '4px',
                                        margin: 0,
                                        padding: 0,
                                        marginBottom: 0,
                                        paddingBottom: 0,
                                        color: '#1e3a8a !important',
                                        '& .MuiOutlinedInput-notchedOutline': {
                                            borderColor: 'rgba(30, 58, 138, 0.3)',
                                            backgroundColor: '#ffffff !important',
                                            marginBottom: 0,
                                            paddingBottom: 0,
                                            height: '32px !important'
                                        },
                                        '& .MuiOutlinedInput-root': {
                                            marginBottom: 0,
                                            paddingBottom: 0,
                                            height: '32px !important',
                                            backgroundColor: '#ffffff !important',
                                            '& fieldset': {
                                                marginBottom: 0,
                                                paddingBottom: 0,
                                                height: '32px !important',
                                                backgroundColor: '#ffffff !important',
                                                borderColor: 'rgba(30, 58, 138, 0.3) !important'
                                            }
                                        },
                                        '&:hover .MuiOutlinedInput-notchedOutline': {
                                            borderColor: 'rgba(30, 58, 138, 0.6)'
                                        },
                                        '&.Mui-focused .MuiOutlinedInput-notchedOutline': {
                                            borderColor: '#1e3a8a',
                                            borderWidth: '2px'
                                        }
                                    },
                                    '& .MuiInputBase-input': {
                                        padding: position === 'relative' ? '4px 8px !important' : '4px 12px !important',
                                        height: '32px !important',
                                        backgroundColor: '#ffffff !important',
                                        color: '#1e3a8a !important',
                                        lineHeight: 1,
                                        fontWeight: 600
                                    },
                                    '& .MuiInputLabel-root': {
                                        lineHeight: 1,
                                        color: '#1e3a8a !important',
                                        transform: 'translate(14px, 10px) scale(0.75)',
                                        backgroundColor: '#ffffff !important',
                                        padding: '0 4px',
                                        top: '-1px',
                                        fontWeight: 600,
                                        '&.MuiInputLabel-shrink': {
                                            transform: 'translate(14px, -9px) scale(0.75)',
                                            backgroundColor: '#ffffff !important',
                                            top: '0px'
                                        }
                                    },
                                    '& .MuiInputLabel-formControl': {
                                        top: '-1px',
                                        left: 0,
                                        lineHeight: 1,
                                        backgroundColor: '#ffffff !important'
                                    },
                                    '& *': {
                                        color: '#1e3a8a !important'
                                    }
                                }
                            },
                            popper: {
                                sx: {
                                    zIndex: 9999 // Por encima de filtros (999) y navegación (1000)
                                },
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

                    {!hideEndDate && (
                        <DatePicker
                            label="Fin"
                            value={endDateValue}
                            minDate={minDate}
                            maxDate={maxDate}
                            format="dd/MM/yyyy"
                            slotProps={{
                                textField: {
                                    size: 'small',
                                    sx: {
                                        fontSize: '0.7rem !important',
                                        height: '32px !important',
                                        minWidth: position === 'relative' ? '120px !important' : '140px !important',
                                        flexShrink: 0,
                                        backgroundColor: '#ffffff !important',
                                        borderRadius: '4px',
                                        margin: 0,
                                        padding: 0,
                                        marginBottom: 0,
                                        paddingBottom: 0,
                                        color: '#1e3a8a !important',
                                        '& .MuiInputBase-root': {
                                            pointerEvents: 'auto',
                                            height: '32px !important',
                                            backgroundColor: '#ffffff !important',
                                            borderRadius: '4px',
                                            margin: 0,
                                            padding: 0,
                                            marginBottom: 0,
                                            paddingBottom: 0,
                                            color: '#1e3a8a !important',
                                            '& .MuiOutlinedInput-notchedOutline': {
                                                borderColor: 'rgba(30, 58, 138, 0.3)',
                                                backgroundColor: '#ffffff !important',
                                                marginBottom: 0,
                                                paddingBottom: 0,
                                                height: '32px !important'
                                            },
                                            '& .MuiOutlinedInput-root': {
                                                marginBottom: 0,
                                                paddingBottom: 0,
                                                height: '32px !important',
                                                backgroundColor: '#ffffff !important',
                                                '& fieldset': {
                                                    marginBottom: 0,
                                                    paddingBottom: 0,
                                                    height: '32px !important',
                                                    backgroundColor: '#ffffff !important',
                                                    borderColor: 'rgba(30, 58, 138, 0.3) !important'
                                                }
                                            },
                                            '&:hover .MuiOutlinedInput-notchedOutline': {
                                                borderColor: 'rgba(30, 58, 138, 0.6)'
                                            },
                                            '&.Mui-focused .MuiOutlinedInput-notchedOutline': {
                                                borderColor: '#1e3a8a',
                                                borderWidth: '2px'
                                            }
                                        },
                                        '& .MuiInputBase-input': {
                                            padding: position === 'relative' ? '4px 8px !important' : '4px 12px !important',
                                            height: '32px !important',
                                            backgroundColor: '#ffffff !important',
                                            color: '#1e3a8a !important',
                                            lineHeight: 1,
                                            fontWeight: 600
                                        },
                                        '& .MuiInputLabel-root': {
                                            lineHeight: 1,
                                            color: '#1e3a8a !important',
                                            transform: 'translate(14px, 10px) scale(0.75)',
                                            backgroundColor: '#ffffff !important',
                                            padding: '0 4px',
                                            top: '-1px',
                                            fontWeight: 600,
                                            '&.MuiInputLabel-shrink': {
                                                transform: 'translate(14px, -9px) scale(0.75)',
                                                backgroundColor: '#ffffff !important',
                                                top: '0px'
                                            }
                                        },
                                        '& .MuiInputLabel-formControl': {
                                            top: '-1px',
                                            left: 0,
                                            lineHeight: 1,
                                            backgroundColor: '#ffffff !important'
                                        },
                                        '& *': {
                                            color: '#1e3a8a !important'
                                        }
                                    }
                                },
                                popper: {
                                    sx: {
                                        zIndex: 9999 // Por encima de filtros (999) y navegación (1000)
                                    },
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

                {/* Botones de limpieza de filtros y PDF */}
                {!hidePDFButton && (
                    <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', flexShrink: 0 }}>
                        {/* Botón Limpiar fecha */}
                        <Button
                            variant="outlined"
                            size="small"
                            onClick={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                logger.info('Limpiando fecha de filtros');
                                updateFilters({
                                    dateRange: {
                                        start: '',
                                        end: ''
                                    }
                                });
                            }}
                            sx={{
                                fontSize: '0.7rem',
                                height: '32px',
                                minWidth: 'auto',
                                textTransform: 'none',
                                borderColor: '#f97316',
                                color: '#f97316',
                                '&:hover': {
                                    borderColor: '#ea580c',
                                    backgroundColor: '#fff7ed'
                                }
                            }}
                        >
                            Limpiar fecha
                        </Button>

                        {/* Botón Limpiar todo */}
                        <Button
                            variant="outlined"
                            size="small"
                            onClick={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                logger.info('Limpiando todos los filtros (fechas y vehículos vacíos)');
                                // ✅ Limpiar todo: fechas vacías y vehículos vacíos (no carga datos)
                                updateFilters({
                                    vehicles: [],
                                    dateRange: {
                                        start: '',
                                        end: ''
                                    }
                                });
                            }}
                            sx={{
                                fontSize: '0.7rem',
                                height: '32px',
                                minWidth: 'auto',
                                textTransform: 'none',
                                borderColor: '#ef4444',
                                color: '#ef4444',
                                '&:hover': {
                                    borderColor: '#dc2626',
                                    backgroundColor: '#fef2f2'
                                }
                            }}
                        >
                            Limpiar todo
                        </Button>

                        {/* Botón PDF */}
                        <Button
                            variant="outlined"
                            size="small"
                            onClick={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                logger.info('🔵 Botón PDF clickeado, abriendo modal de exportación');
                                setShowAdvancedExportModal(true);
                            }}
                            disabled={isExporting}
                            sx={{
                                fontSize: '0.7rem',
                                height: '32px',
                                minWidth: '60px',
                                textTransform: 'none',
                                borderColor: '#3b82f6',
                                color: '#3b82f6',
                                '&:hover': {
                                    borderColor: '#2563eb',
                                    backgroundColor: '#eff6ff'
                                },
                                '&:disabled': {
                                    opacity: 0.5
                                }
                            }}
                        >
                            {isExporting ? '...' : 'PDF'}
                        </Button>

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
                                    fontSize: '0.7rem',
                                    height: '32px',
                                    minWidth: 'auto',
                                    textTransform: 'none',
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
                            Se guardará: Parque "{fireStations.find(s => s.id === selectedFireStation)?.name || 'Todos'}",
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
                            ¿Estás seguro de que quieres eliminar la plantilla "{presets.find(p => p.id === presetToDelete)?.name || ''}"?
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

                {/* Modal de Exportación Avanzada */}
                <AdvancedPDFExportModal
                    open={showAdvancedExportModal}
                    onClose={() => setShowAdvancedExportModal(false)}
                />
            </Box>
        </LocalizationProvider>
    );
};

export default GlobalFiltersBar;