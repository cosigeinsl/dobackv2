/**
 * AdvancedPDFExportModal - Modal de Exportación Avanzada
 * 
 * Proporciona opciones específicas de exportación PDF para cada página del sistema.
 * Detecta automáticamente la página actual y muestra opciones relevantes.
 * 
 * @version 1.0
 */

import {
    Checkbox,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
    FormControlLabel,
    FormGroup,
    Button,
    Typography,
    Box,
    Divider,
    IconButton,
    Alert
} from '@mui/material';
import { Close as CloseIcon, PictureAsPdf as PDFIcon } from '@mui/icons-material';
import React, { useState, useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { usePDFExportContext } from '../../contexts/PDFExportContext';
import { usePDFExportOptions } from '../../contexts/PDFExportOptionsContext';
import { logger } from '../../utils/logger';

interface ExportOptions {
    includeKPIs: boolean;
    includeCharts: boolean;
    includeMaps: boolean;
    includeEvents: boolean;
    includeTables: boolean;
    includeAllEvents: boolean; // Para incluir todos los eventos, no solo top 20
    includeOperationalKeys: boolean;
    includeEventDetails: boolean;
    includeFullDayMap: boolean; // Para sesiones: mapa día completo
    includeSessionAnalysis: boolean; // Para sesiones: análisis de cada salida
    pageSpecific?: Record<string, any>; // Opciones específicas por página
}

interface AdvancedPDFExportModalProps {
    open: boolean;
    onClose: () => void;
    currentPage?: string;
}

const PAGE_NAMES: Record<string, string> = {
    '/dashboard': 'Panel de Control',
    '/dashboard/panel': 'Panel de Control',
    '/dashboard/estados-tiempos': 'Estados y Tiempos',
    '/dashboard/puntos-negros': 'Puntos Negros',
    '/dashboard/velocidad': 'Velocidad',
    '/dashboard/sesiones': 'Sesiones y Recorridos',
    '/dashboard/documentacion-kpis': 'Documentación KPIs',
    '/dashboard/geocercas': 'Geocercas + Rotativo + GPS',
    // Retrocompatibilidad con query params
    '/dashboard?tab=0': 'Panel de Control',
    '/dashboard?tab=1': 'Estados y Tiempos',
    '/dashboard?tab=2': 'Puntos Negros',
    '/dashboard?tab=3': 'Velocidad',
    '/dashboard?tab=4': 'Sesiones y Recorridos',
    '/dashboard?tab=5': 'Documentación KPIs',
    '/dashboard?tab=6': 'Geocercas + Rotativo + GPS',
    // Rutas legacy
    '/estados-tiempos': 'Estados y Tiempos',
    '/puntos-negros': 'Puntos Negros',
    '/velocidad': 'Velocidad',
    '/sesiones': 'Sesiones y Recorridos'
};

const AdvancedPDFExportModal: React.FC<AdvancedPDFExportModalProps> = ({
    open,
    onClose,
    currentPage
}) => {
    const location = useLocation();
    const navigate = useNavigate();
    const { exportPDF, isExporting } = usePDFExportContext();
    const { setOptions: setExportOptions } = usePDFExportOptions();

    // Detectar página actual
    const getCurrentPageName = (): string => {
        if (currentPage) return currentPage;
        const path = location.pathname;
        const search = location.search;
        const fullPath = `${path}${search}`;
        return PAGE_NAMES[fullPath] || PAGE_NAMES[path] || 'Reporte General';
    };

    const pageName = getCurrentPageName();
    
    // Estado de opciones de exportación
    const [options, setOptions] = useState<ExportOptions>({
        includeKPIs: true,
        includeCharts: true,
        includeMaps: true,
        includeEvents: true,
        includeTables: true,
        includeAllEvents: false, // Por defecto false, pero activado según la página
        includeOperationalKeys: true,
        includeEventDetails: true,
        includeFullDayMap: false,
        includeSessionAnalysis: false
    });

    // Actualizar opciones según la página
    useEffect(() => {
        const path = location.pathname;
        const search = location.search;
        const fullPath = `${path}${search}`;

        // Configuración por defecto según la página
        if (path === '/dashboard/estados-tiempos' || fullPath.includes('dashboard?tab=1') || path === '/estados-tiempos') {
            // Estados y Tiempos
            setOptions({
                includeKPIs: true,
                includeCharts: true,
                includeMaps: false,
                includeEvents: true,
                includeTables: true,
                includeAllEvents: true, // Todos los eventos
                includeOperationalKeys: true,
                includeEventDetails: true,
                includeFullDayMap: false,
                includeSessionAnalysis: false
            });
        } else if (path === '/dashboard/puntos-negros' || fullPath.includes('dashboard?tab=2') || path === '/puntos-negros') {
            // Puntos Negros
            setOptions({
                includeKPIs: true,
                includeCharts: true,
                includeMaps: true,
                includeEvents: true,
                includeTables: true,
                includeAllEvents: true, // Ranking completo
                includeOperationalKeys: false,
                includeEventDetails: true,
                includeFullDayMap: false,
                includeSessionAnalysis: false
            });
        } else if (path === '/dashboard/velocidad' || fullPath.includes('dashboard?tab=3') || path === '/velocidad') {
            // Velocidad
            setOptions({
                includeKPIs: true,
                includeCharts: true,
                includeMaps: true,
                includeEvents: true,
                includeTables: true,
                includeAllEvents: true, // Todos los excesos
                includeOperationalKeys: false,
                includeEventDetails: true,
                includeFullDayMap: false,
                includeSessionAnalysis: false
            });
        } else if (path === '/dashboard/sesiones' || fullPath.includes('dashboard?tab=4') || path === '/sesiones') {
            // Sesiones y Recorridos
            setOptions({
                includeKPIs: true,
                includeCharts: true,
                includeMaps: true,
                includeEvents: true,
                includeTables: true,
                includeAllEvents: true,
                includeOperationalKeys: false,
                includeEventDetails: true,
                includeFullDayMap: true, // Mapa día completo
                includeSessionAnalysis: true // Análisis de cada salida
            });
        } else {
            // Panel de Control (por defecto)
            setOptions({
                includeKPIs: true,
                includeCharts: true,
                includeMaps: false,
                includeEvents: true,
                includeTables: true,
                includeAllEvents: true, // Todos los KPIs y eventos
                includeOperationalKeys: true,
                includeEventDetails: true,
                includeFullDayMap: false,
                includeSessionAnalysis: false
            });
        }
    }, [location]);

    const handleOptionChange = (option: keyof ExportOptions) => {
        setOptions(prev => ({
            ...prev,
            [option]: !prev[option]
        }));
    };

    const handleExport = async () => {
        try {
            logger.info('🔵 [MODAL] Iniciando exportación PDF avanzada', { 
                page: pageName, 
                options,
                hasExportPDF: !!exportPDF,
                exportPDFType: typeof exportPDF
            });

            // Guardar opciones en el contexto para que los componentes las usen
            setExportOptions(options);

            // Ejecutar la función de exportación registrada
            // Los componentes deberían leer las opciones del contexto
            if (!exportPDF) {
                const errorMsg = 'No hay función de exportación registrada';
                logger.error('❌ [MODAL] ' + errorMsg);
                alert(`Error: ${errorMsg}. Por favor, recarga la página.`);
                return;
            }

            logger.info('🔵 [MODAL] Llamando a exportPDF del contexto');
            await exportPDF();
            logger.info('✅ [MODAL] Exportación PDF avanzada completada');
            onClose();
        } catch (error: any) {
            const errorMessage = error instanceof Error ? error.message : String(error);
            const errorStack = error instanceof Error ? error.stack : undefined;
            
            logger.error('❌ [MODAL] Error en exportación PDF avanzada', { 
                error: errorMessage,
                stack: errorStack,
                page: pageName,
                hasExportPDF: !!exportPDF
            });
            
            logger.error('❌ [MODAL] Error completo en exportación PDF avanzada:', {
                message: errorMessage,
                stack: errorStack,
                error,
                page: pageName,
                options
            });
            
            // ✅ Mensaje más informativo
            let userMessage = `Error al exportar PDF: ${errorMessage}`;
            if (errorMessage.includes('ruta no tiene puntos GPS')) {
                userMessage += '\n\nPor favor, asegúrate de que la ruta tenga puntos GPS válidos.';
            } else if (errorMessage.includes('sesión') || errorMessage.includes('ruta seleccionada')) {
                userMessage += '\n\nPor favor, selecciona un vehículo y un día con datos disponibles.';
            } else {
                userMessage += '\n\nPor favor, revisa la consola (F12) para más detalles.';
            }
            
            alert(userMessage);
        }
    };

    // ✅ CORRECCIÓN: Obtener descripción específica según la página
    const getPageSpecificDescription = () => {
        const path = location.pathname;
        const search = location.search;
        const fullPath = `${path}${search}`;

        if (path === '/dashboard/estados-tiempos' || fullPath.includes('dashboard?tab=1') || path === '/estados-tiempos') {
            return 'Estados y Tiempos: Análisis completo de estados operacionales, distribuciones temporales y gráficas detalladas.';
        } else if (path === '/dashboard/puntos-negros' || fullPath.includes('dashboard?tab=2') || path === '/puntos-negros') {
            return 'Puntos Negros: Ranking completo de zonas críticas con análisis detallado.';
        } else if (path === '/dashboard/velocidad' || fullPath.includes('dashboard?tab=3') || path === '/velocidad') {
            return 'Velocidad: Análisis completo de excesos de velocidad con todos los detalles.';
        } else if (path === '/dashboard/sesiones' || fullPath.includes('dashboard?tab=4') || path === '/sesiones') {
            return 'Sesiones y Recorridos: Análisis completo del día con mapa día completo y análisis de cada salida.';
        } else {
            return 'Panel de Control: Reporte completo con todos los KPIs, claves operacionales y eventos.';
        }
    };

    // ✅ CORRECCIÓN: Obtener opciones visibles según la página
    const getVisibleOptions = () => {
        const path = location.pathname;
        const search = location.search;
        const fullPath = `${path}${search}`;
        const isEstadosTiempos = path === '/dashboard/estados-tiempos' || fullPath.includes('dashboard?tab=1') || path === '/estados-tiempos';
        const isPuntosNegros = path === '/dashboard/puntos-negros' || fullPath.includes('dashboard?tab=2') || path === '/puntos-negros';
        const isVelocidad = path === '/dashboard/velocidad' || fullPath.includes('dashboard?tab=3') || path === '/velocidad';
        const isSesiones = path === '/dashboard/sesiones' || fullPath.includes('dashboard?tab=4') || path === '/sesiones';
        const isPanelControl = !isEstadosTiempos && !isPuntosNegros && !isVelocidad && !isSesiones;

        return {
            showKPIs: true, // Siempre visible
            showCharts: true, // Siempre visible
            showMaps: !isEstadosTiempos && !isPanelControl, // No en Estados y Tiempos ni Panel de Control
            showEvents: true, // Siempre visible
            showAllEvents: true, // Siempre visible
            showTables: true, // Siempre visible
            showOperationalKeys: isPanelControl || isEstadosTiempos, // Solo Panel de Control y Estados y Tiempos
            showEventDetails: true, // Siempre visible
            showFullDayMap: isSesiones, // Solo Sesiones
            showSessionAnalysis: isSesiones // Solo Sesiones
        };
    };

    const visibleOptions = getVisibleOptions();

    return (
        <Dialog
            open={open}
            onClose={onClose}
            maxWidth="md"
            fullWidth
            PaperProps={{
                sx: {
                    borderRadius: 2,
                    boxShadow: '0 8px 32px rgba(0,0,0,0.12)'
                }
            }}
        >
            <DialogTitle
                sx={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    borderBottom: '1px solid',
                    borderColor: 'divider',
                    pb: 2
                }}
            >
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
                    <PDFIcon sx={{ fontSize: 28, color: 'primary.main' }} />
                    <Box>
                        <Typography variant="h6" component="div">
                            Exportación Avanzada de PDF
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                            {pageName}
                        </Typography>
                    </Box>
                </Box>
                <IconButton onClick={onClose} size="small">
                    <CloseIcon />
                </IconButton>
            </DialogTitle>

            <DialogContent sx={{ pt: 3 }}>
                <Box sx={{ mb: 2, p: 2, bgcolor: 'grey.50', borderRadius: 1 }}>
                    <Typography variant="body2" color="text.secondary">
                        {getPageSpecificDescription()}
                    </Typography>
                </Box>

                <Divider sx={{ my: 3 }} />

                <FormGroup>
                    <Typography variant="subtitle1" gutterBottom sx={{ fontWeight: 600, mb: 1 }}>
                        Opciones de Contenido
                    </Typography>

                    {visibleOptions.showKPIs && (
                    <FormControlLabel
                        control={
                            <Checkbox
                                checked={options.includeKPIs}
                                onChange={() => handleOptionChange('includeKPIs')}
                            />
                        }
                        label={
                            <Box>
                                <Typography variant="body2" sx={{ fontWeight: 500 }}>
                                    Incluir KPIs y Métricas
                                </Typography>
                                <Typography variant="caption" color="text.secondary">
                                    Todos los indicadores clave de rendimiento
                                </Typography>
                            </Box>
                        }
                        sx={{ mb: 1.5 }}
                    />
                    )}

                    {visibleOptions.showCharts && (
                    <FormControlLabel
                        control={
                            <Checkbox
                                checked={options.includeCharts}
                                onChange={() => handleOptionChange('includeCharts')}
                            />
                        }
                        label={
                            <Box>
                                <Typography variant="body2" sx={{ fontWeight: 500 }}>
                                    Incluir Gráficas
                                </Typography>
                                <Typography variant="caption" color="text.secondary">
                                    Gráficas de barras, pastel y evolución temporal
                                </Typography>
                            </Box>
                        }
                        sx={{ mb: 1.5 }}
                    />
                    )}

                    {visibleOptions.showMaps && (
                    <FormControlLabel
                        control={
                            <Checkbox
                                checked={options.includeMaps}
                                onChange={() => handleOptionChange('includeMaps')}
                            />
                        }
                        label={
                            <Box>
                                <Typography variant="body2" sx={{ fontWeight: 500 }}>
                                    Incluir Mapas
                                </Typography>
                                <Typography variant="caption" color="text.secondary">
                                    Visualización geográfica de datos y eventos
                                </Typography>
                            </Box>
                        }
                        sx={{ mb: 1.5 }}
                    />
                    )}

                    {visibleOptions.showEvents && (
                    <FormControlLabel
                        control={
                            <Checkbox
                                checked={options.includeEvents}
                                onChange={() => handleOptionChange('includeEvents')}
                            />
                        }
                        label={
                            <Box>
                                <Typography variant="body2" sx={{ fontWeight: 500 }}>
                                    Incluir Eventos
                                </Typography>
                                <Typography variant="caption" color="text.secondary">
                                    Eventos detectados y analizados
                                </Typography>
                            </Box>
                        }
                        sx={{ mb: 1.5 }}
                    />
                    )}

                    {visibleOptions.showAllEvents && (
                    <FormControlLabel
                        control={
                            <Checkbox
                                checked={options.includeAllEvents}
                                onChange={() => handleOptionChange('includeAllEvents')}
                            />
                        }
                        label={
                            <Box>
                                <Typography variant="body2" sx={{ fontWeight: 500 }}>
                                    Incluir TODOS los Eventos
                                </Typography>
                                <Typography variant="caption" color="text.secondary">
                                    Sin límite de eventos (puede ser un archivo grande)
                                </Typography>
                            </Box>
                        }
                        sx={{ mb: 1.5 }}
                    />
                    )}

                    {visibleOptions.showTables && (
                    <FormControlLabel
                        control={
                            <Checkbox
                                checked={options.includeTables}
                                onChange={() => handleOptionChange('includeTables')}
                            />
                        }
                        label={
                            <Box>
                                <Typography variant="body2" sx={{ fontWeight: 500 }}>
                                    Incluir Tablas Detalladas
                                </Typography>
                                <Typography variant="caption" color="text.secondary">
                                    Tablas completas con todos los datos
                                </Typography>
                            </Box>
                        }
                        sx={{ mb: 1.5 }}
                    />
                    )}

                    {visibleOptions.showOperationalKeys && (
                        <FormControlLabel
                            control={
                                <Checkbox
                                    checked={options.includeOperationalKeys}
                                    onChange={() => handleOptionChange('includeOperationalKeys')}
                                />
                            }
                            label={
                                <Box>
                                    <Typography variant="body2" sx={{ fontWeight: 500 }}>
                                        Incluir Claves Operacionales
                                    </Typography>
                                    <Typography variant="caption" color="text.secondary">
                                        Análisis completo de claves 0-5
                                    </Typography>
                                </Box>
                            }
                            sx={{ mb: 1.5 }}
                        />
                    )}

                    {visibleOptions.showEventDetails && (
                    <FormControlLabel
                        control={
                            <Checkbox
                                checked={options.includeEventDetails}
                                onChange={() => handleOptionChange('includeEventDetails')}
                            />
                        }
                        label={
                            <Box>
                                <Typography variant="body2" sx={{ fontWeight: 500 }}>
                                    Incluir Detalles de Eventos
                                </Typography>
                                <Typography variant="caption" color="text.secondary">
                                    Información detallada de cada evento (ubicación, hora, severidad)
                                </Typography>
                            </Box>
                        }
                        sx={{ mb: 1.5 }}
                    />
                    )}

                    {visibleOptions.showFullDayMap && (
                            <FormControlLabel
                                control={
                                    <Checkbox
                                        checked={options.includeFullDayMap}
                                        onChange={() => handleOptionChange('includeFullDayMap')}
                                    />
                                }
                                label={
                                    <Box>
                                        <Typography variant="body2" sx={{ fontWeight: 500 }}>
                                            Mapa del Día Completo
                                        </Typography>
                                        <Typography variant="caption" color="text.secondary">
                                            Mapa con todos los tramos del día seleccionado
                                        </Typography>
                                    </Box>
                                }
                                sx={{ mb: 1.5 }}
                            />
                    )}

                    {visibleOptions.showSessionAnalysis && (
                            <FormControlLabel
                                control={
                                    <Checkbox
                                        checked={options.includeSessionAnalysis}
                                        onChange={() => handleOptionChange('includeSessionAnalysis')}
                                    />
                                }
                                label={
                                    <Box>
                                        <Typography variant="body2" sx={{ fontWeight: 500 }}>
                                            Análisis de Cada Salida
                                        </Typography>
                                        <Typography variant="caption" color="text.secondary">
                                            Análisis individual detallado de cada sesión/salida
                                        </Typography>
                                    </Box>
                                }
                                sx={{ mb: 1.5 }}
                            />
                    )}
                </FormGroup>

                <Alert severity="warning" sx={{ mt: 3 }}>
                    <Typography variant="body2">
                        <strong>Nota:</strong> Al incluir todas las opciones y todos los eventos, el PDF puede ser muy grande y tardar más tiempo en generarse.
                    </Typography>
                </Alert>
            </DialogContent>

            <DialogActions sx={{ px: 3, pb: 2.5, pt: 2, borderTop: '1px solid', borderColor: 'divider' }}>
                <Button onClick={onClose} disabled={isExporting}>
                    Cancelar
                </Button>
                <Button
                    onClick={handleExport}
                    variant="contained"
                    disabled={isExporting}
                    startIcon={<PDFIcon />}
                    sx={{ minWidth: 140 }}
                >
                    {isExporting ? 'Generando...' : 'Exportar PDF'}
                </Button>
            </DialogActions>
        </Dialog>
    );
};

export default AdvancedPDFExportModal;

