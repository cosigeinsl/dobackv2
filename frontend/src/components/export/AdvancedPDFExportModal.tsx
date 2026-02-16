/**
 * AdvancedPDFExportModal - Modal de Exportación Avanzada
 * 
 * Proporciona opciones específicas de exportación PDF para cada página del sistema.
 * Detecta automáticamente la página actual y muestra opciones relevantes.
 * 
 * @version 1.0
 */

import CloseIcon from '@mui/icons-material/Close';
import PDFIcon from '@mui/icons-material/PictureAsPdf';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Checkbox from '@mui/material/Checkbox';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import Divider from '@mui/material/Divider';
import FormControlLabel from '@mui/material/FormControlLabel';
import FormGroup from '@mui/material/FormGroup';
import IconButton from '@mui/material/IconButton';
import Typography from '@mui/material/Typography';
import React, { useEffect, useState } from 'react';
import { toast } from 'react-hot-toast';
import { useLocation, useNavigate } from 'react-router-dom';
import { usePDFExportContext } from '../../contexts/PDFExportContext';
import { usePDFExportOptions } from '../../contexts/PDFExportOptionsContext';
import type { PDFExportOptions } from '../../types/pdfExport';
import { logger } from '../../utils/logger';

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
    '/dashboard/sesiones': 'Sesiones',
    '/dashboard/visor-operativo': 'Visor Operativo',
    '/dashboard/tendencias': 'Tendencias KPIs',
    '/dashboard/documentacion-kpis': 'Documentación KPIs',
    '/dashboard/geocercas': 'Geocercas + Rotativo + GPS',
    // Retrocompatibilidad con query params
    '/dashboard?tab=0': 'Panel de Control',
    '/dashboard?tab=1': 'Estados y Tiempos',
    '/dashboard?tab=2': 'Puntos Negros',
    '/dashboard?tab=3': 'Velocidad',
    '/dashboard?tab=4': 'Visor Operativo',
    '/dashboard?tab=5': 'Documentación KPIs',
    '/dashboard?tab=6': 'Geocercas + Rotativo + GPS',
    // Rutas legacy
    '/estados-tiempos': 'Estados y Tiempos',
    '/puntos-negros': 'Puntos Negros',
    '/velocidad': 'Velocidad',
    '/sesiones': 'Visor Operativo',
    // Rutas formación
    '/formacion/visor': 'Visor Operativo',
    '/formacion/visor-operativo': 'Visor Operativo',
    '/formacion/comparador': 'Comparador',
    '/formacion/casos': 'Casos de Estudio'
};

const AdvancedPDFExportModal: React.FC<AdvancedPDFExportModalProps> = ({
    open,
    onClose,
    currentPage
}) => {
    const location = useLocation();
    const navigate = useNavigate();
    const { exportPDF, isExporting, setIsExporting } = usePDFExportContext();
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
    const [options, setOptions] = useState<PDFExportOptions>({
        includeKPIs: true,
        includeCharts: true,
        includeMaps: true,
        includeEvents: true,
        includeTables: true,
        includeAllEvents: false,
        includeOperationalKeys: true,
        includeFullDayMap: false,
        includeSessionAnalysis: false,
        includeNarratives: false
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
                includeFullDayMap: false,
                includeSessionAnalysis: false
            });
        } else if (path === '/dashboard/puntos-negros' || fullPath.includes('dashboard?tab=2') || path === '/puntos-negros') {
            // Puntos Negros
            setOptions({
                includeKPIs: true,
                includeCharts: false,
                includeMaps: true,
                includeEvents: true,
                includeTables: true,
                includeAllEvents: false, // Ranking completo
                includeOperationalKeys: false,
                includeFullDayMap: false,
                includeSessionAnalysis: false
            });
        } else if (path === '/dashboard/velocidad' || fullPath.includes('dashboard?tab=3') || path === '/velocidad') {
            // Velocidad
            setOptions({
                includeKPIs: true,
                includeCharts: false,
                includeMaps: true,
                includeEvents: true,
                includeTables: true,
                includeAllEvents: false, // Todos los excesos
                includeOperationalKeys: false,
                includeFullDayMap: false,
                includeSessionAnalysis: false
            });
        } else if (path === '/dashboard/sesiones' || path === '/dashboard/visor-operativo' || fullPath.includes('dashboard?tab=4') || path === '/sesiones' || path === '/formacion/visor' || path === '/formacion/visor-operativo') {
            // Visor Operativo / Sesiones
            setOptions({
                includeKPIs: true,
                includeCharts: true,
                includeMaps: true,
                includeEvents: true,
                includeTables: true,
                includeAllEvents: true,
                includeOperationalKeys: false,
                includeFullDayMap: true,
                includeSessionAnalysis: true,
                includeNarratives: true
            });
        } else if (path === '/formacion/comparador') {
            // Comparador
            setOptions({
                includeKPIs: true,
                includeCharts: false,
                includeMaps: true,
                includeEvents: true,
                includeTables: true,
                includeAllEvents: false,
                includeOperationalKeys: false,
                includeFullDayMap: false,
                includeSessionAnalysis: false
            });
        } else if (path === '/formacion/casos') {
            // Casos de Estudio
            setOptions({
                includeKPIs: true,
                includeCharts: false,
                includeMaps: false,
                includeEvents: false,
                includeTables: true,
                includeAllEvents: true,
                includeOperationalKeys: false,
                includeFullDayMap: false,
                includeSessionAnalysis: false
            });
        } else if (path === '/dashboard/tendencias' || fullPath.includes('dashboard?tab=6')) {
            // Tendencias KPIs
            setOptions({
                includeKPIs: true,
                includeCharts: false,
                includeMaps: false,
                includeEvents: false,
                includeTables: true,
                includeAllEvents: true,
                includeOperationalKeys: false,
                includeFullDayMap: false,
                includeSessionAnalysis: false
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
                includeFullDayMap: false,
                includeSessionAnalysis: false
            });
        }
    }, [location]);

    const handleOptionChange = (option: keyof PDFExportOptions) => {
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

            setExportOptions(options);

            if (!exportPDF) {
                const errorMsg = 'No hay función de exportación registrada';
                logger.error('❌ [MODAL] ' + errorMsg);
                toast.error(`${errorMsg}. Por favor, recarga la página.`);
                return;
            }

            setIsExporting(true);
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

            let userMessage: string;
            if (errorMessage.includes('ruta no tiene puntos GPS') || errorMessage.includes('puntos GPS válidos')) {
                userMessage = 'La ruta no tiene puntos GPS válidos para exportar. Asegúrate de que la sesión tenga datos de ruta.';
            } else if (errorMessage.includes('No hay datos de ruta')) {
                userMessage = 'No hay datos de ruta para exportar. Selecciona una sesión con datos para exportar.';
            } else if (errorMessage.includes('sesión seleccionada') || errorMessage.includes('ruta seleccionada') || errorMessage.includes('No hay datos')) {
                userMessage = 'Selecciona una sesión con datos para exportar. Elige un vehículo y un día con sesiones disponibles.';
            } else {
                userMessage = `Error al exportar PDF: ${errorMessage}`;
            }
            toast.error(userMessage);
        } finally {
            setIsExporting(false);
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
        } else if (path === '/dashboard/sesiones' || path === '/dashboard/visor-operativo' || fullPath.includes('dashboard?tab=4') || path === '/sesiones' || path === '/formacion/visor' || path === '/formacion/visor-operativo') {
            return 'Visor Operativo: Análisis completo del día con mapa día completo y análisis de cada salida.';
        } else if (path === '/formacion/comparador') {
            return 'Comparador Dual: incluye resumen ejecutivo, mapa comparado y tablas de eventos para sesión A y B.';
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
        const isSesiones = path === '/dashboard/sesiones' || path === '/dashboard/visor-operativo' || fullPath.includes('dashboard?tab=4') || path === '/sesiones' || path === '/formacion/visor' || path === '/formacion/visor-operativo';
        const isComparador = path === '/formacion/comparador';
        const isPanelControl = !isEstadosTiempos && !isPuntosNegros && !isVelocidad && !isSesiones && !isComparador;

        return {
            showKPIs: true, // Siempre visible
            showCharts: true, // Siempre visible
            showMaps: !isEstadosTiempos && !isPanelControl, // No en Estados y Tiempos ni Panel de Control
            showEvents: true, // Siempre visible
            showAllEvents: true, // Siempre visible
            showTables: true, // Siempre visible
            showOperationalKeys: isPanelControl || isEstadosTiempos,
            showFullDayMap: isSesiones,
            showSessionAnalysis: isSesiones && !isComparador, // Visor Operativo / Sesiones
            showNarratives: isSesiones // Narrativas del día (visor/sesiones)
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

                    {visibleOptions.showNarratives && (
                        <FormControlLabel
                            control={
                                <Checkbox
                                    checked={options.includeNarratives ?? true}
                                    onChange={() => handleOptionChange('includeNarratives' as keyof PDFExportOptions)}
                                />
                            }
                            label={
                                <Box>
                                    <Typography variant="body2" sx={{ fontWeight: 500 }}>
                                        Incluir Narrativas
                                    </Typography>
                                    <Typography variant="caption" color="text.secondary">
                                        Resumen del día, salidas e intervenciones (expandir Narrativas antes o se cargarán al exportar)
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
                    {isExporting ? 'Generando PDF…' : 'Exportar PDF'}
                </Button>
            </DialogActions>
        </Dialog>
    );
};

export default AdvancedPDFExportModal;

