/**
 * 📚 CasosEstudioPage - Biblioteca de casos de estudio
 * 
 * Página para gestionar casos de estudio guardados:
 * - Lista de casos con filtros
 * - Tarjetas visuales con preview
 * - Etiquetas (buena práctica, error común, caso crítico)
 * - Guardar/cargar casos
 * 
 * @version 1.0
 * @date 2026-01-12
 */

import AddIcon from '@mui/icons-material/Add';
import CalendarIcon from '@mui/icons-material/CalendarMonth';
import CheckIcon from '@mui/icons-material/CheckCircle';
import DeleteIcon from '@mui/icons-material/Delete';
import VehicleIcon from '@mui/icons-material/DirectionsCar';
import DownloadIcon from '@mui/icons-material/Download';
import EditIcon from '@mui/icons-material/Edit';
import ErrorIcon from '@mui/icons-material/Error';
import MoreIcon from '@mui/icons-material/MoreVert';
import PlayIcon from '@mui/icons-material/PlayArrow';
import SearchIcon from '@mui/icons-material/Search';
import ShareIcon from '@mui/icons-material/Share';
import StarIcon from '@mui/icons-material/Star';
import StarBorderIcon from '@mui/icons-material/StarBorder';
import WarningIcon from '@mui/icons-material/Warning';
import Alert from '@mui/material/Alert';
import Badge from '@mui/material/Badge';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardActions from '@mui/material/CardActions';
import CardContent from '@mui/material/CardContent';
import Chip from '@mui/material/Chip';
import CircularProgress from '@mui/material/CircularProgress';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import Grid from '@mui/material/Grid';
import IconButton from '@mui/material/IconButton';
import InputAdornment from '@mui/material/InputAdornment';
import ListItemIcon from '@mui/material/ListItemIcon';
import ListItemText from '@mui/material/ListItemText';
import Menu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';
import Paper from '@mui/material/Paper';
import Snackbar from '@mui/material/Snackbar';
import TablePagination from '@mui/material/TablePagination';
import TextField from '@mui/material/TextField';
import ToggleButton from '@mui/material/ToggleButton';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { EditCaseStudyModal, type CaseStudyForEdit as _CaseStudyForEdit } from '../../components/formacion/EditCaseStudyModal';
import { useAuth } from '../../contexts/AuthContext';
import { usePDFExportContext } from '../../contexts/PDFExportContext';
import { apiService } from '../../services/api';
import { enhancedPDFExportService, type EnhancedTabExportData, type EnhancedKPIData, type EnhancedTableData, type PDFSection } from '../../services/enhancedPDFExportService';
import { logger } from '../../utils/logger';

interface CaseStudy {
    id: string;
    title: string;
    description?: string;
    vehicleId: string;
    vehicleName?: string;
    sessionId?: string;
    sessionDate?: string;
    type: 'buena-practica' | 'error-comun' | 'caso-critico';
    tags: string[];
    score?: number;
    eventCount: number;
    duration?: number;
    distance?: number;
    avgSpeed?: number;
    maxSpeed?: number;
    isFavorite: boolean;
    correctAnswers?: {
        criticalEvents: string[];
        mainIssues: string[];
    } | null;
    createdBy?: string;
    createdAt: string;
    thumbnailUrl?: string;
}

function caseStudyErrorMessage(err: unknown, fallback: string): string {
    if (err instanceof Error) return err.message;
    if (typeof err === 'object' && err !== null) {
        const r = err as { response?: { data?: { error?: unknown } }; message?: unknown };
        const apiErr = r.response?.data?.error;
        if (typeof apiErr === 'string') return apiErr;
        if (typeof r.message === 'string') return r.message;
    }
    return fallback;
}


// Casos se cargan desde API

const typeConfig = {
    'buena-practica': {
        label: 'Buena Práctica',
        color: '#22c55e',
        icon: <CheckIcon />
    },
    'error-comun': {
        label: 'Error Común',
        color: '#f59e0b',
        icon: <WarningIcon />
    },
    'caso-critico': {
        label: 'Caso Crítico',
        color: '#ef4444',
        icon: <ErrorIcon />
    }
};

export const CasosEstudioPage: React.FC = () => {
    const navigate = useNavigate();
    const { user } = useAuth();
    const isInstructor = user?.role === 'ADMIN';
    const canDeleteCaseStudy = user?.role === 'ADMIN' || user?.role === 'MANAGER';

    const [cases, setCases] = useState<CaseStudy[]>([]);
    const [loading, setLoading] = useState(true);
    const [searchQuery, setSearchQuery] = useState('');
    const [filterType, setFilterType] = useState<string | null>(null);
    const [showOnlyFavorites, setShowOnlyFavorites] = useState(false);
    const [_selectedCase, _setSelectedCase] = useState<CaseStudy | null>(null);
    const [menuAnchor, setMenuAnchor] = useState<null | HTMLElement>(null);
    const [menuCaseId, setMenuCaseId] = useState<string | null>(null);
    const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
    const [caseToDelete, setCaseToDelete] = useState<CaseStudy | null>(null);
    const [deleting, setDeleting] = useState(false);
    const [editModalOpen, setEditModalOpen] = useState(false);
    const [caseToEdit, setCaseToEdit] = useState<CaseStudy | null>(null);
    const [snackbar, setSnackbar] = useState<{ open: boolean; message: string; severity: 'success' | 'error' | 'info' | 'warning' }>({
        open: false,
        message: '',
        severity: 'info'
    });
    const [togglingFavorite, setTogglingFavorite] = useState<string | null>(null);
    const [page, setPage] = useState(0);
    const [rowsPerPage, setRowsPerPage] = useState(12);
    const [selectedTags, setSelectedTags] = useState<string[]>([]);
    const [sortBy, setSortBy] = useState<'date' | 'title' | 'score'>('date');
    const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');
    const [availableTags, setAvailableTags] = useState<string[]>([]);
    const { registerExportFunction, unregisterExportFunction, setIsExporting } = usePDFExportContext();

    // Debounce para búsqueda
    useEffect(() => {
        const timer = setTimeout(() => {
            loadCases();
        }, searchQuery ? 500 : 0); // Esperar 500ms si hay búsqueda, si no cargar inmediatamente

        return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- loadCases stable; filter params sufficient
    }, [filterType, showOnlyFavorites, searchQuery, selectedTags, sortBy, sortOrder]);

    // Extraer tags únicos de los casos
    useEffect(() => {
        const allTags = new Set<string>();
        cases.forEach(c => {
            (c.tags || []).forEach(tag => allTags.add(tag));
        });
        setAvailableTags(Array.from(allTags).sort());
    }, [cases]);

    const loadCases = async () => {
        setLoading(true);
        try {
            const params: Record<string, string> = {};
            if (filterType) params.type = filterType;
            if (showOnlyFavorites) params.isFavorite = 'true';
            // Conectar búsqueda al backend para mejor rendimiento
            if (searchQuery && searchQuery.trim()) {
                params.searchQuery = searchQuery.trim();
            }
            // Filtro por tags
            if (selectedTags.length > 0) {
                params.tags = selectedTags.join(',');
            }

            logger.info('🔍 Cargando casos de estudio...', params);
            const response = await apiService.get('/api/case-studies', { params });

            if (response.success && response.data) {
                const data = response.data as { length?: number; cases?: unknown[] } | unknown[];
                logger.info('✅ Casos cargados:', Array.isArray(data) ? data.length : (data as { cases?: unknown[] }).cases?.length ?? 0);
                // Asegurar que correctAnswers se parsea si viene como string
                const casesData: unknown[] = Array.isArray(data) ? data : ((data as { cases?: unknown[] }).cases ?? []);
                const parsedCases = casesData.map((raw) => {
                    const c = raw as Record<string, unknown>;
                    const correctAnswersParsed: CaseStudy['correctAnswers'] =
                        typeof c.correctAnswers === 'string'
                            ? (() => {
                                try {
                                    return JSON.parse(c.correctAnswers) as CaseStudy['correctAnswers'];
                                } catch {
                                    return null;
                                }
                            })()
                            : (c.correctAnswers as CaseStudy['correctAnswers']);
                    return {
                        ...c,
                        correctAnswers: correctAnswersParsed
                    } as CaseStudy;
                });

                // Ordenar casos
                const sortedCases = [...parsedCases].sort((a, b) => {
                    let comparison = 0;
                    switch (sortBy) {
                        case 'date': {
                            const dateA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
                            const dateB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
                            comparison = dateA - dateB;
                            break;
                        }
                        case 'title':
                            comparison = (a.title || '').localeCompare(b.title || '');
                            break;
                        case 'score':
                            comparison = (a.score || 0) - (b.score || 0);
                            break;
                    }
                    return sortOrder === 'asc' ? comparison : -comparison;
                });

                setCases(sortedCases);
            } else {
                logger.warn('⚠️ No se pudieron cargar casos');
                setCases([]);
            }
        } catch (error) {
            logger.error('❌ Error cargando casos:', error);
            setCases([]);
            setSnackbar({
                open: true,
                message: 'Error al cargar casos de estudio',
                severity: 'error'
            });
        } finally {
            setLoading(false);
        }
    };


    // Filtrar casos (ahora la búsqueda se hace en el backend, pero mantenemos filtros locales)
    const filteredCases = useMemo(() => {
        return cases.filter(c => {
            // Filtro por tipo (si no se aplicó en backend)
            if (filterType && c.type !== filterType) return false;

            // Solo favoritos (si no se aplicó en backend)
            if (showOnlyFavorites && !c.isFavorite) return false;

            // Filtro por tags seleccionados
            if (selectedTags.length > 0) {
                const caseTags = c.tags || [];
                const hasAllTags = selectedTags.every(tag => caseTags.includes(tag));
                if (!hasAllTags) return false;
            }

            return true;
        });
    }, [cases, filterType, showOnlyFavorites, selectedTags]);

    // Paginación
    const paginatedCases = useMemo(() => {
        const startIndex = page * rowsPerPage;
        return filteredCases.slice(startIndex, startIndex + rowsPerPage);
    }, [filteredCases, page, rowsPerPage]);

    // Estadísticas
    const stats = useMemo(() => ({
        total: cases.length,
        buenaPractica: cases.filter(c => c.type === 'buena-practica').length,
        errorComun: cases.filter(c => c.type === 'error-comun').length,
        casoCritico: cases.filter(c => c.type === 'caso-critico').length,
        favorites: cases.filter(c => c.isFavorite).length
    }), [cases]);

    // Registrar función de exportación PDF para GlobalFiltersBar
    const handleExportPDF = useCallback(async () => {
        if (filteredCases.length === 0) {
            logger.warn('Casos de Estudio: no hay casos para exportar PDF');
            return;
        }
        setIsExporting(true);
        try {
            const kpis: EnhancedKPIData[] = [
                { title: 'Total de casos', value: stats.total, description: 'Casos en la biblioteca', icon: '📚', category: 'info' },
                { title: 'Buenas prácticas', value: stats.buenaPractica, description: 'Casos tipo buena práctica', icon: '✅', category: 'success' },
                { title: 'Errores comunes', value: stats.errorComun, description: 'Casos tipo error común', icon: '⚠️', category: 'warning' },
                { title: 'Casos críticos', value: stats.casoCritico, description: 'Casos tipo crítico', icon: '🚨', category: 'danger' },
                { title: 'Favoritos', value: stats.favorites, description: 'Casos marcados como favoritos', icon: '⭐', category: 'info' }
            ];
            const tableRows = filteredCases.slice(0, 50).map((c) => [
                c.title || 'Sin título',
                typeConfig[c.type]?.label || c.type,
                c.vehicleName || c.vehicleId || 'N/A',
                c.sessionDate ? new Date(c.sessionDate).toLocaleDateString('es-ES') : 'N/A',
                c.score !== undefined ? String(c.score) : '—',
                (c.tags || []).slice(0, 3).join(', ') || '—'
            ]);
            const tables: EnhancedTableData[] = [{
                title: 'Listado de casos de estudio',
                headers: ['Título', 'Tipo', 'Vehículo', 'Fecha', 'Puntuación', 'Etiquetas'],
                rows: tableRows,
                footerText: `Mostrando ${Math.min(50, filteredCases.length)} de ${filteredCases.length} casos`,
                columnWidths: [60, 35, 40, 30, 20, 55]
            }];
            const sections: PDFSection[] = [{
                title: 'Resumen ejecutivo',
                type: 'analysis',
                content: `La biblioteca contiene ${stats.total} casos de estudio: ${stats.buenaPractica} buenas prácticas, ${stats.errorComun} errores comunes y ${stats.casoCritico} casos críticos. ${stats.favorites} casos están marcados como favoritos.`
            }];
            const exportData: EnhancedTabExportData = {
                tabName: 'Casos de Estudio',
                tabIndex: 0,
                subtitle: `Generado: ${new Date().toLocaleString('es-ES')}`,
                description: 'Biblioteca de casos de estudio para formación.',
                kpis,
                sections,
                tables,
                filters: { vehicle: undefined, dateRange: undefined }
            };
            await enhancedPDFExportService.generateEnhancedTabPDF(exportData);
            logger.info('PDF de Casos de Estudio generado exitosamente');
        } catch (err) {
            logger.error('Error generando PDF de Casos de Estudio', { error: err });
            throw err;
        } finally {
            setIsExporting(false);
        }
    }, [filteredCases, stats, setIsExporting]);

    useEffect(() => {
        registerExportFunction(handleExportPDF);
        return () => unregisterExportFunction();
    }, [handleExportPDF, registerExportFunction, unregisterExportFunction]);

    // Toggle favorito
    const toggleFavorite = async (id: string) => {
        setTogglingFavorite(id);
        try {
            logger.info('⭐ Toggle favorito:', id);
            const response = await apiService.post(`/api/case-studies/${id}/favorite`, {});

            if (response.success) {
                const data = response.data as { isFavorite?: boolean };
                setCases(cases.map(c =>
                    c.id === id ? { ...c, isFavorite: data.isFavorite ?? false } : c
                ));
                setSnackbar({
                    open: true,
                    message: data.isFavorite ? 'Añadido a favoritos' : 'Eliminado de favoritos',
                    severity: 'success'
                });
            }
        } catch (error: unknown) {
            logger.error('❌ Error toggleando favorito:', error);
            setSnackbar({
                open: true,
                message: caseStudyErrorMessage(error, 'Error al actualizar favorito'),
                severity: 'error'
            });
        } finally {
            setTogglingFavorite(null);
        }
    };

    // Abrir caso en visor
    const openCase = (caseStudy: CaseStudy) => {
        navigate(`/formacion/visor?case=${caseStudy.id}`);
    };

    // Menú contextual
    const handleMenuOpen = (event: React.MouseEvent<HTMLElement>, caseId: string) => {
        setMenuAnchor(event.currentTarget);
        setMenuCaseId(caseId);
    };

    const handleMenuClose = () => {
        setMenuAnchor(null);
        setMenuCaseId(null);
    };

    // Compartir caso
    const handleShare = async () => {
        if (!menuCaseId) return;
        const caseStudy = cases.find(c => c.id === menuCaseId);
        if (!caseStudy) return;

        const url = `${window.location.origin}/formacion/visor?case=${caseStudy.id}`;
        try {
            await navigator.clipboard.writeText(url);
            setSnackbar({
                open: true,
                message: 'Enlace copiado al portapapeles',
                severity: 'success'
            });
        } catch (error) {
            setSnackbar({
                open: true,
                message: 'Error al copiar enlace',
                severity: 'error'
            });
        }
        handleMenuClose();
    };

    // Descargar caso como JSON
    const handleDownload = () => {
        if (!menuCaseId) return;
        const caseStudy = cases.find(c => c.id === menuCaseId);
        if (!caseStudy) return;

        const dataStr = JSON.stringify(caseStudy, null, 2);
        const dataBlob = new Blob([dataStr], { type: 'application/json' });
        const url = URL.createObjectURL(dataBlob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `caso-${caseStudy.title.replace(/[^a-z0-9]/gi, '_').toLowerCase()}.json`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);

        setSnackbar({
            open: true,
            message: 'Caso descargado correctamente',
            severity: 'success'
        });
        handleMenuClose();
    };

    // Editar caso: abrir modal de edición (título, descripción, tipo, puntuación, etiquetas)
    const handleEdit = () => {
        if (!menuCaseId) return;
        const caseStudy = cases.find(c => c.id === menuCaseId);
        if (caseStudy) {
            setCaseToEdit(caseStudy);
            setEditModalOpen(true);
        }
        handleMenuClose();
    };

    // Abrir diálogo de eliminar
    const handleDeleteClick = () => {
        if (menuCaseId) {
            const caseStudy = cases.find(c => c.id === menuCaseId);
            if (caseStudy) {
                setCaseToDelete(caseStudy);
                setDeleteDialogOpen(true);
                handleMenuClose();
            }
        }
    };

    // Confirmar eliminación
    const handleConfirmDelete = async () => {
        if (!caseToDelete) return;

        setDeleting(true);
        try {
            logger.info('🗑️ Eliminando caso de estudio:', caseToDelete.id);
            const response = await apiService.delete(`/api/case-studies/${caseToDelete.id}`);

            if (response.success) {
                logger.info('✅ Caso eliminado exitosamente');
                // Remover del estado local
                setCases(cases.filter(c => c.id !== caseToDelete.id));
                setDeleteDialogOpen(false);
                setCaseToDelete(null);
                setSnackbar({
                    open: true,
                    message: 'Caso de estudio eliminado correctamente',
                    severity: 'success'
                });
            } else {
                throw new Error(response.error || response.message || 'Error eliminando caso');
            }
        } catch (error: unknown) {
            logger.error('❌ Error eliminando caso:', error);
            setSnackbar({
                open: true,
                message: caseStudyErrorMessage(error, 'Error al eliminar el caso de estudio'),
                severity: 'error'
            });
        } finally {
            setDeleting(false);
        }
    };

    // Cancelar eliminación
    const handleCancelDelete = () => {
        setDeleteDialogOpen(false);
        setCaseToDelete(null);
    };


    return (
        <Box sx={{ p: 3, height: '100%', overflow: 'auto', bgcolor: '#f8fafc' }}>
            {/* Header */}
            <Box sx={{ mb: 3, display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <Box>
                    <Typography variant="h5" fontWeight="bold" gutterBottom>
                        Biblioteca de Casos de Estudio
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                        Accede a jornadas guardadas para formación y análisis
                    </Typography>
                </Box>
                {isInstructor && (
                    <Button
                        variant="contained"
                        startIcon={<AddIcon />}
                        onClick={() => navigate('/formacion/visor')}
                        sx={{
                            bgcolor: 'primary.main',
                            '&:hover': { bgcolor: 'primary.dark' }
                        }}
                    >
                        Nuevo Caso
                    </Button>
                )}
            </Box>

            {/* Contenido */}
            <>

                {/* Estadísticas */}
                <Grid container spacing={2} sx={{ mb: 3 }}>
                    <Grid item xs={6} sm={3}>
                        <Paper
                            elevation={0}
                            sx={{
                                p: 2,
                                textAlign: 'center',
                                bgcolor: '#ffffff',
                                border: '1px solid #f1f5f9',
                                boxShadow: '0 1px 3px rgba(0,0,0,0.06)',
                                cursor: 'pointer',
                                transition: 'all 0.2s',
                                '&:hover': {
                                    boxShadow: '0 2px 6px rgba(0,0,0,0.08)',
                                    transform: 'translateY(-1px)'
                                }
                            }}
                            onClick={() => {
                                setFilterType(null);
                                setShowOnlyFavorites(false);
                                setSelectedTags([]);
                                setPage(0);
                            }}
                        >
                            <Typography variant="h4" fontWeight="bold">{stats.total}</Typography>
                            <Typography variant="caption" color="text.secondary">Total casos</Typography>
                        </Paper>
                    </Grid>
                    <Grid item xs={6} sm={3}>
                        <Paper
                            elevation={0}
                            sx={{
                                p: 2,
                                textAlign: 'center',
                                bgcolor: '#22c55e0d',
                                border: '1px solid #bbf7d0',
                                boxShadow: '0 1px 3px rgba(0,0,0,0.06)',
                                cursor: 'pointer',
                                transition: 'all 0.2s',
                                '&:hover': {
                                    boxShadow: '0 2px 6px rgba(0,0,0,0.08)',
                                    transform: 'translateY(-1px)'
                                }
                            }}
                            onClick={() => {
                                setFilterType('buena-practica');
                                setPage(0);
                            }}
                        >
                            <Typography variant="h4" fontWeight="bold" sx={{ color: '#22c55e' }}>
                                {stats.buenaPractica}
                            </Typography>
                            <Typography variant="caption" color="text.secondary">Buenas prácticas</Typography>
                        </Paper>
                    </Grid>
                    <Grid item xs={6} sm={3}>
                        <Paper
                            elevation={0}
                            sx={{
                                p: 2,
                                textAlign: 'center',
                                bgcolor: '#f59e0b0d',
                                border: '1px solid #fde68a',
                                boxShadow: '0 1px 3px rgba(0,0,0,0.06)',
                                cursor: 'pointer',
                                transition: 'all 0.2s',
                                '&:hover': {
                                    boxShadow: '0 2px 6px rgba(0,0,0,0.08)',
                                    transform: 'translateY(-1px)'
                                }
                            }}
                            onClick={() => {
                                setFilterType('error-comun');
                                setPage(0);
                            }}
                        >
                            <Typography variant="h4" fontWeight="bold" sx={{ color: '#f59e0b' }}>
                                {stats.errorComun}
                            </Typography>
                            <Typography variant="caption" color="text.secondary">Errores comunes</Typography>
                        </Paper>
                    </Grid>
                    <Grid item xs={6} sm={3}>
                        <Paper
                            elevation={0}
                            sx={{
                                p: 2,
                                textAlign: 'center',
                                bgcolor: '#ef44440d',
                                border: '1px solid #fecaca',
                                boxShadow: '0 1px 3px rgba(0,0,0,0.06)',
                                cursor: 'pointer',
                                transition: 'all 0.2s',
                                '&:hover': {
                                    boxShadow: '0 2px 6px rgba(0,0,0,0.08)',
                                    transform: 'translateY(-1px)'
                                }
                            }}
                            onClick={() => {
                                setFilterType('caso-critico');
                                setPage(0);
                            }}
                        >
                            <Typography variant="h4" fontWeight="bold" sx={{ color: '#ef4444' }}>
                                {stats.casoCritico}
                            </Typography>
                            <Typography variant="caption" color="text.secondary">Casos críticos</Typography>
                        </Paper>
                    </Grid>
                </Grid>

                {/* Filtros */}
                <Paper elevation={0} sx={{ p: 2, mb: 3, border: '1px solid #f1f5f9', boxShadow: '0 1px 3px rgba(0,0,0,0.06)' }}>
                    <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 2, alignItems: 'center' }}>
                        {/* Búsqueda */}
                        <TextField
                            size="small"
                            placeholder="Buscar casos..."
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            sx={{ minWidth: { xs: '100%', sm: 250 } }}
                            InputProps={{
                                startAdornment: (
                                    <InputAdornment position="start">
                                        {loading ? (
                                            <CircularProgress size={20} />
                                        ) : (
                                            <SearchIcon sx={{ color: 'text.secondary' }} />
                                        )}
                                    </InputAdornment>
                                )
                            }}
                        />

                        {/* Filtro por tipo */}
                        <ToggleButtonGroup
                            value={filterType}
                            exclusive
                            onChange={(_, value) => setFilterType(value)}
                            size="small"
                        >
                            <ToggleButton value="buena-practica" sx={{ color: '#22c55e' }}>
                                <CheckIcon sx={{ mr: 0.5, fontSize: 18 }} />
                                Buenas
                            </ToggleButton>
                            <ToggleButton value="error-comun" sx={{ color: '#f59e0b' }}>
                                <WarningIcon sx={{ mr: 0.5, fontSize: 18 }} />
                                Errores
                            </ToggleButton>
                            <ToggleButton value="caso-critico" sx={{ color: '#ef4444' }}>
                                <ErrorIcon sx={{ mr: 0.5, fontSize: 18 }} />
                                Críticos
                            </ToggleButton>
                        </ToggleButtonGroup>

                        {/* Solo favoritos */}
                        <Tooltip title="Solo favoritos">
                            <IconButton
                                onClick={() => {
                                    setShowOnlyFavorites(!showOnlyFavorites);
                                    setPage(0);
                                }}
                                color={showOnlyFavorites ? 'warning' : 'default'}
                                sx={{ minWidth: 44, minHeight: 44 }}
                            >
                                <Badge badgeContent={stats.favorites} color="warning">
                                    {showOnlyFavorites ? <StarIcon /> : <StarBorderIcon />}
                                </Badge>
                            </IconButton>
                        </Tooltip>

                        {/* Filtro por tags */}
                        {availableTags.length > 0 && (
                            <Box sx={{ display: 'flex', gap: 0.5, flexWrap: 'wrap', alignItems: 'center' }}>
                                <Typography variant="caption" color="text.secondary">Tags:</Typography>
                                {availableTags.slice(0, 5).map(tag => (
                                    <Chip
                                        key={tag}
                                        label={tag}
                                        size="small"
                                        onClick={() => {
                                            setSelectedTags(prev =>
                                                prev.includes(tag)
                                                    ? prev.filter(t => t !== tag)
                                                    : [...prev, tag]
                                            );
                                            setPage(0);
                                        }}
                                        color={selectedTags.includes(tag) ? 'primary' : 'default'}
                                        variant={selectedTags.includes(tag) ? 'filled' : 'outlined'}
                                        sx={{ fontSize: '0.7rem', height: 24 }}
                                    />
                                ))}
                                {availableTags.length > 5 && (
                                    <Chip
                                        label={`+${availableTags.length - 5}`}
                                        size="small"
                                        sx={{ fontSize: '0.7rem', height: 24 }}
                                    />
                                )}
                            </Box>
                        )}

                        {/* Ordenamiento */}
                        <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
                            <Typography variant="caption" color="text.secondary">Ordenar:</Typography>
                            <ToggleButtonGroup
                                value={sortBy}
                                exclusive
                                onChange={(_, value) => value && setSortBy(value)}
                                size="small"
                            >
                                <ToggleButton value="date" size="small">Fecha</ToggleButton>
                                <ToggleButton value="title" size="small">Título</ToggleButton>
                                <ToggleButton value="score" size="small">Puntuación</ToggleButton>
                            </ToggleButtonGroup>
                            <IconButton
                                size="small"
                                onClick={() => {
                                    setSortOrder(prev => prev === 'asc' ? 'desc' : 'asc');
                                    loadCases();
                                }}
                            >
                                {sortOrder === 'asc' ? '↑' : '↓'}
                            </IconButton>
                        </Box>

                        {/* Limpiar filtros */}
                        {(searchQuery || filterType || showOnlyFavorites || selectedTags.length > 0) && (
                            <Button
                                size="small"
                                onClick={() => {
                                    setSearchQuery('');
                                    setFilterType(null);
                                    setShowOnlyFavorites(false);
                                    setSelectedTags([]);
                                    setPage(0);
                                }}
                            >
                                Limpiar filtros
                            </Button>
                        )}

                        {/* Contador de resultados */}
                        <Typography variant="body2" color="text.secondary" sx={{ ml: 'auto' }}>
                            {filteredCases.length} {filteredCases.length === 1 ? 'caso' : 'casos'} encontrado{filteredCases.length === 1 ? '' : 's'}
                        </Typography>
                    </Box>
                </Paper>

                {/* Grid de casos */}
                {loading ? (
                    <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', py: 8, gap: 2 }}>
                        <CircularProgress size={50} />
                        <Typography variant="body1" fontWeight={600} color="text.secondary" sx={{ textAlign: 'center', maxWidth: '100%', whiteSpace: 'normal' }}>
                            Preparando casos de estudio
                        </Typography>
                        <Typography variant="body2" color="text.secondary" sx={{ textAlign: 'center', maxWidth: '100%' }}>
                            Cargando listado y filtros…
                        </Typography>
                    </Box>
                ) : filteredCases.length === 0 ? (
                    <Alert severity="info" sx={{ borderRadius: 2 }}>
                        {cases.length === 0
                            ? 'No hay casos de estudio guardados. Guarda tu primera sesión desde el visor.'
                            : 'No se encontraron casos con los filtros actuales'
                        }
                    </Alert>
                ) : (
                    <>
                        <Grid container spacing={2} data-tour="casos-list">
                            {paginatedCases.map((caseStudy) => {
                                const config = typeConfig[caseStudy.type];
                                return (
                                    <Grid item xs={12} sm={6} md={4} key={caseStudy.id}>
                                        <Card
                                            elevation={0}
                                            sx={{
                                                height: '100%',
                                                display: 'flex',
                                                flexDirection: 'column',
                                                border: '1px solid #f1f5f9',
                                                borderRadius: 0,
                                                boxShadow: '0 1px 3px rgba(0,0,0,0.06)',
                                                '&:hover': {
                                                    borderColor: config.color,
                                                    boxShadow: `0 2px 8px rgba(0,0,0,0.08)`
                                                },
                                                transition: 'border-color 0.2s, box-shadow 0.2s'
                                            }}
                                        >
                                            <CardContent sx={{ flex: 1, p: 2, '&:last-child': { pb: 2 } }}>
                                                {/* Fila: tipo + puntuación + favorito */}
                                                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1.5, flexWrap: 'wrap' }}>
                                                    <Chip
                                                        icon={config.icon}
                                                        label={config.label}
                                                        size="small"
                                                        sx={{
                                                            borderRadius: 0,
                                                            bgcolor: `${config.color}18`,
                                                            color: config.color,
                                                            fontWeight: 600,
                                                            '& .MuiChip-icon': { color: config.color }
                                                        }}
                                                    />
                                                    {caseStudy.score !== undefined && (
                                                        <Chip
                                                            label={`${caseStudy.score} pts`}
                                                            size="small"
                                                            sx={{
                                                                borderRadius: 0,
                                                                bgcolor: config.color,
                                                                color: 'white',
                                                                fontWeight: 600
                                                            }}
                                                        />
                                                    )}
                                                    <IconButton
                                                        size="small"
                                                        onClick={() => toggleFavorite(caseStudy.id)}
                                                        disabled={togglingFavorite === caseStudy.id}
                                                        sx={{
                                                            ml: 'auto',
                                                            width: 44,
                                                            height: 44,
                                                            color: caseStudy.isFavorite ? '#eab308' : '#94a3b8'
                                                        }}
                                                    >
                                                        {togglingFavorite === caseStudy.id ? (
                                                            <CircularProgress size={18} sx={{ color: '#eab308' }} />
                                                        ) : (
                                                            caseStudy.isFavorite ? <StarIcon fontSize="small" /> : <StarBorderIcon fontSize="small" />
                                                        )}
                                                    </IconButton>
                                                </Box>

                                                <Typography variant="subtitle1" fontWeight="bold" gutterBottom sx={{ lineHeight: 1.3 }}>
                                                    {caseStudy.title}
                                                </Typography>

                                                {caseStudy.description && (
                                                    <Typography
                                                        variant="body2"
                                                        color="text.secondary"
                                                        sx={{
                                                            mb: 1.5,
                                                            overflow: 'hidden',
                                                            textOverflow: 'ellipsis',
                                                            display: '-webkit-box',
                                                            WebkitLineClamp: 2,
                                                            WebkitBoxOrient: 'vertical',
                                                            fontSize: '0.8125rem'
                                                        }}
                                                    >
                                                        {caseStudy.description}
                                                    </Typography>
                                                )}

                                                {/* Metadatos: vehículo y fecha */}
                                                <Box sx={{ display: 'flex', gap: 2, color: 'text.secondary', fontSize: '0.75rem', mb: 1.5, flexWrap: 'wrap' }}>
                                                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                                                        <VehicleIcon sx={{ fontSize: 14 }} />
                                                        {caseStudy.vehicleName || caseStudy.vehicleId}
                                                    </Box>
                                                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                                                        <CalendarIcon sx={{ fontSize: 14 }} />
                                                        {caseStudy.sessionDate ? new Date(caseStudy.sessionDate).toLocaleDateString('es-ES') : '—'}
                                                    </Box>
                                                </Box>

                                                {/* Tags */}
                                                <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5 }}>
                                                    {caseStudy.tags.slice(0, 3).map((tag) => (
                                                        <Chip
                                                            key={tag}
                                                            label={tag}
                                                            size="small"
                                                            variant="outlined"
                                                            sx={{ borderRadius: 0, fontSize: '0.65rem', height: 20, borderColor: '#e2e8f0' }}
                                                        />
                                                    ))}
                                                    {caseStudy.tags.length > 3 && (
                                                        <Chip
                                                            label={`+${caseStudy.tags.length - 3}`}
                                                            size="small"
                                                            sx={{ borderRadius: 0, fontSize: '0.65rem', height: 20 }}
                                                        />
                                                    )}
                                                </Box>
                                            </CardContent>

                                            <CardActions sx={{ justifyContent: 'space-between', px: 2, py: 1.5, borderTop: '1px solid #f1f5f9' }}>
                                                <Button
                                                    variant="contained"
                                                    size="small"
                                                    startIcon={<PlayIcon />}
                                                    onClick={() => openCase(caseStudy)}
                                                    sx={{
                                                        borderRadius: 0,
                                                        bgcolor: config.color,
                                                        boxShadow: 'none',
                                                        '&:hover': { bgcolor: config.color, boxShadow: 'none', filter: 'brightness(0.92)' }
                                                    }}
                                                >
                                                    Ver caso
                                                </Button>
                                                <IconButton size="small" onClick={(e) => handleMenuOpen(e, caseStudy.id)} sx={{ width: 44, height: 44 }}>
                                                    <MoreIcon />
                                                </IconButton>
                                            </CardActions>
                                        </Card>
                                    </Grid>
                                );
                            })}
                        </Grid>

                        {/* Paginación */}
                        {filteredCases.length > rowsPerPage && (
                            <Box sx={{ display: 'flex', justifyContent: 'center', mt: 4 }}>
                                <TablePagination
                                    component="div"
                                    count={filteredCases.length}
                                    page={page}
                                    onPageChange={(_, newPage) => setPage(newPage)}
                                    rowsPerPage={rowsPerPage}
                                    onRowsPerPageChange={(e) => {
                                        setRowsPerPage(parseInt(e.target.value, 10));
                                        setPage(0);
                                    }}
                                    rowsPerPageOptions={[6, 12, 24, 48]}
                                    labelRowsPerPage="Casos por página:"
                                />
                            </Box>
                        )}
                    </>
                )}
            </>

            {/* Menú contextual */}
            <Menu
                anchorEl={menuAnchor}
                open={Boolean(menuAnchor)}
                onClose={handleMenuClose}
            >
                <MenuItem onClick={handleEdit}>
                    <ListItemIcon><EditIcon fontSize="small" /></ListItemIcon>
                    <ListItemText>Editar</ListItemText>
                </MenuItem>
                <MenuItem onClick={handleShare}>
                    <ListItemIcon><ShareIcon fontSize="small" /></ListItemIcon>
                    <ListItemText>Compartir</ListItemText>
                </MenuItem>
                <MenuItem onClick={handleDownload}>
                    <ListItemIcon><DownloadIcon fontSize="small" /></ListItemIcon>
                    <ListItemText>Descargar</ListItemText>
                </MenuItem>
                {canDeleteCaseStudy && (
                    <MenuItem onClick={handleDeleteClick} sx={{ color: 'error.main' }}>
                        <ListItemIcon><DeleteIcon fontSize="small" color="error" /></ListItemIcon>
                        <ListItemText>Eliminar</ListItemText>
                    </MenuItem>
                )}
            </Menu>

            {/* Diálogo de confirmación de eliminación */}
            <Dialog
                open={deleteDialogOpen}
                onClose={deleting ? undefined : handleCancelDelete}
                maxWidth="sm"
                fullWidth
            >
                <DialogTitle sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                    <DeleteIcon color="error" />
                    <span>Eliminar Caso de Estudio</span>
                </DialogTitle>
                <DialogContent>
                    <Alert severity="warning" sx={{ mb: 2 }}>
                        <strong>¡Atención!</strong> Esta acción no se puede deshacer.
                    </Alert>
                    {caseToDelete && (
                        <Box>
                            <Typography variant="body1" gutterBottom>
                                ¿Estás seguro de que deseas eliminar el siguiente caso de estudio?
                            </Typography>
                            <Paper sx={{ p: 2, mt: 2, bgcolor: 'background.default', border: '1px solid', borderColor: 'divider' }}>
                                <Typography variant="subtitle1" fontWeight="bold" gutterBottom>
                                    {caseToDelete.title}
                                </Typography>
                                <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', mb: 1 }}>
                                    <Chip
                                        label={typeConfig[caseToDelete.type].label}
                                        size="small"
                                        sx={{
                                            bgcolor: `${typeConfig[caseToDelete.type].color}20`,
                                            color: typeConfig[caseToDelete.type].color
                                        }}
                                    />
                                    {caseToDelete.tags.slice(0, 3).map(tag => (
                                        <Chip key={tag} label={tag} size="small" variant="outlined" />
                                    ))}
                                </Box>
                                <Typography variant="body2" color="text.secondary">
                                    Vehículo: {caseToDelete.vehicleName || caseToDelete.vehicleId}
                                </Typography>
                                <Typography variant="body2" color="text.secondary">
                                    Fecha: {caseToDelete.sessionDate
                                        ? new Date(caseToDelete.sessionDate).toLocaleDateString()
                                        : 'N/A'}
                                </Typography>
                            </Paper>
                        </Box>
                    )}
                </DialogContent>
                <DialogActions sx={{ px: 3, pb: 2 }}>
                    <Button
                        onClick={handleCancelDelete}
                        disabled={deleting}
                        variant="outlined"
                    >
                        Cancelar
                    </Button>
                    <Button
                        onClick={handleConfirmDelete}
                        disabled={deleting}
                        variant="contained"
                        color="error"
                        startIcon={deleting ? <CircularProgress size={20} /> : <DeleteIcon />}
                    >
                        {deleting ? 'Eliminando...' : 'Eliminar'}
                    </Button>
                </DialogActions>
            </Dialog>

            {/* Modal editar caso */}
            <EditCaseStudyModal
                open={editModalOpen}
                onClose={() => {
                    setEditModalOpen(false);
                    setCaseToEdit(null);
                }}
                caseData={caseToEdit ? {
                    id: caseToEdit.id,
                    title: caseToEdit.title,
                    description: caseToEdit.description,
                    type: caseToEdit.type,
                    tags: caseToEdit.tags ?? [],
                    score: caseToEdit.score,
                    vehicleName: caseToEdit.vehicleName,
                    vehicleId: caseToEdit.vehicleId,
                    sessionDate: caseToEdit.sessionDate
                } : null}
                onSuccess={() => {
                    loadCases();
                    setSnackbar({ open: true, message: 'Caso actualizado correctamente', severity: 'success' });
                    setEditModalOpen(false);
                    setCaseToEdit(null);
                }}
            />

            {/* Snackbar para feedback */}
            <Snackbar
                open={snackbar.open}
                autoHideDuration={4000}
                onClose={() => setSnackbar({ ...snackbar, open: false })}
                anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
            >
                <Alert
                    onClose={() => setSnackbar({ ...snackbar, open: false })}
                    severity={snackbar.severity}
                    sx={{ width: '100%' }}
                >
                    {snackbar.message}
                </Alert>
            </Snackbar>
        </Box>
    );
};

export default CasosEstudioPage;
