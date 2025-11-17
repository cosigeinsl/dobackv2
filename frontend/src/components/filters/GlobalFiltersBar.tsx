import { BookmarkBorder as BookmarkIcon, Delete as DeleteIcon, Save as SaveIcon } from '@mui/icons-material';
import {
    Box,
    Button,
    Chip,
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
import { usePDFExportContext } from '../../contexts/PDFExportContext';
import { useGlobalFilters } from '../../hooks/useGlobalFilters';
import { logger } from '../../utils/logger';

const GlobalFiltersBar: React.FC = () => {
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

    const handleVehicleChange = (event: any) => {
        const value = event.target.value;
        updateFilters({ vehicles: typeof value === 'string' ? value.split(',') : value });
    };

    const handleSavePreset = () => {
        if (presetName.trim()) {
            createPreset(presetName.trim(), filters);
            setPresetName('');
            setShowSaveDialog(false);
            logger.info('Preset guardado:', presetName);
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
        if (!filters.dateRange?.start) return null;
        try {
            const date = new Date(filters.dateRange.start + 'T00:00:00');
            return isNaN(date.getTime()) ? null : date;
        } catch {
            return null;
        }
    }, [filters.dateRange?.start]);

    const endDateValue = useMemo(() => {
        if (!filters.dateRange?.end) return null;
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

    return (
        <LocalizationProvider dateAdapter={AdapterDateFns} adapterLocale={es}>
            <Box
                sx={{
                    position: 'fixed',
                    top: '60px', // Justo debajo del menú superior
                    left: '0',
                    width: '100%',
                    height: 'auto',
                    minHeight: '70px',
                    maxHeight: '90px',
                    backgroundColor: '#ffffff',
                    borderBottom: '1px solid #e2e8f0',
                    boxShadow: '0 2px 4px rgba(0,0,0,0.05)',
                    display: 'flex !important',
                    alignItems: 'center !important',
                    justifyContent: 'space-evenly !important',
                    padding: '4px 24px !important',
                    boxSizing: 'border-box',
                    overflowX: 'auto',
                    overflowY: 'hidden',
                    gap: '16px',
                    zIndex: 999
                }}
            >
                {/* Desplegable de Presets */}
                <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', flexShrink: 0, overflow: 'visible', gap: '4px' }}>
                    <FormControl size="small" sx={{ minWidth: '140px !important', flexShrink: 0 }}>
                        <Select
                            value={activePreset || ''}
                            onChange={(e) => {
                                const presetId = e.target.value;
                                if (presetId) {
                                    applyPreset(presetId);
                                }
                            }}
                            displayEmpty
                            sx={{ fontSize: '0.7rem !important', height: '32px !important' }}
                            renderValue={(selected) => {
                                if (!selected) {
                                    return (
                                        <Typography sx={{ fontSize: '0.75rem', color: 'text.secondary', display: 'flex', alignItems: 'center', gap: 0.5 }}>
                                            <BookmarkIcon sx={{ fontSize: '0.875rem' }} />
                                            Presets
                                        </Typography>
                                    );
                                }
                                const preset = presets.find(p => p.id === selected);
                                return (
                                    <Typography sx={{ fontSize: '0.75rem', color: 'text.primary' }}>
                                        {preset?.name || selected}
                                    </Typography>
                                );
                            }}
                        >
                            <MenuItem value="" sx={{ fontSize: '0.75rem' }}>Seleccionar preset...</MenuItem>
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

                <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', flexShrink: 0, overflow: 'visible', gap: '4px' }}>

                    {/* Select Parque */}
                    <FormControl size="small" sx={{ minWidth: '140px !important', flexShrink: 0 }}>
                        <Select
                            value={selectedFireStation}
                            onChange={(e) => selectFireStation(e.target.value)}
                            displayEmpty
                            sx={{ fontSize: '0.7rem !important', height: '32px !important' }}
                            renderValue={(selected) => {
                                if (!selected) {
                                    return (
                                        <Typography sx={{ fontSize: '0.75rem', color: 'text.secondary' }}>
                                            Parque
                                        </Typography>
                                    );
                                }
                                const station = fireStations.find((s: any) => s.id === selected);
                                return (
                                    <Typography sx={{ fontSize: '0.75rem', color: 'text.primary' }}>
                                        {station?.name || selected}
                                    </Typography>
                                );
                            }}
                        >
                            <MenuItem value="" sx={{ fontSize: '0.75rem' }}>Todos los Parques</MenuItem>
                            {fireStations.map((station: any) => (
                                <MenuItem key={station.id} value={station.id} sx={{ fontSize: '0.75rem' }}>
                                    {station.name}
                                </MenuItem>
                            ))}
                        </Select>
                    </FormControl>

                    {/* Select Vehículos */}
                    <FormControl size="small" sx={{ minWidth: '160px !important', flexShrink: 0 }}>
                        <Select
                            multiple
                            value={filters.vehicles}
                            onChange={handleVehicleChange}
                            displayEmpty
                            sx={{ fontSize: '0.7rem !important', height: '32px !important' }}
                            renderValue={(selected) => {
                                if (selected.length === 0) {
                                    return (
                                        <Typography sx={{ fontSize: '0.75rem', color: 'text.secondary' }}>
                                            Vehículos
                                        </Typography>
                                    );
                                }

                                // Mostrar nombre del primer vehículo seleccionado
                                // Buscar por id O por identifier (para retrocompatibilidad)
                                const firstVehicle = vehicles.find(v =>
                                    v.id === selected[0] ||
                                    v.identifier === selected[0] ||
                                    v.dobackId === selected[0]
                                );
                                const label = selected.length > 1
                                    ? `${firstVehicle?.name || selected[0]} +${selected.length - 1}`
                                    : firstVehicle?.name || selected[0];

                                return (
                                    <Chip
                                        label={label}
                                        size="small"
                                        sx={{ fontSize: '0.7rem', height: '26px' }}
                                    />
                                );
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
                                    minWidth: '140px !important',
                                    flexShrink: 0,
                                    '& .MuiInputBase-root': {
                                        pointerEvents: 'auto',
                                        height: '32px !important'
                                    },
                                    '& .MuiInputBase-input': {
                                        padding: '6px 12px !important'
                                    }
                                }
                            },
                            popper: {
                                sx: {
                                    zIndex: 9999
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
                                    minWidth: '140px !important',
                                    flexShrink: 0,
                                    '& .MuiInputBase-root': {
                                        pointerEvents: 'auto',
                                        height: '32px !important'
                                    },
                                    '& .MuiInputBase-input': {
                                        padding: '6px 12px !important'
                                    }
                                }
                            },
                            popper: {
                                sx: {
                                    zIndex: 9999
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
                </Box>

                {/* Botón PDF */}
                <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', flexShrink: 0 }}>
                    <Button
                        variant="outlined"
                        size="small"
                        onClick={() => exportPDF()}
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
                </Box>
            </Box>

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
                    Guardar Preset de Filtros
                </DialogTitle>
                <DialogContent>
                    <TextField
                        fullWidth
                        label="Nombre del preset"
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
                    Eliminar Preset
                </DialogTitle>
                <DialogContent>
                    <Typography>
                        ¿Estás seguro de que quieres eliminar el preset "{presets.find(p => p.id === presetToDelete)?.name || ''}"?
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
        </LocalizationProvider>
    );
};

export default GlobalFiltersBar;