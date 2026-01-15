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

import React, { useState, useMemo, useEffect } from 'react';
import { apiService } from '../../services/api';
import { logger } from '../../utils/logger';
import {
    Box,
    Grid,
    Paper,
    Typography,
    TextField,
    InputAdornment,
    ToggleButton,
    ToggleButtonGroup,
    Chip,
    Button,
    Card,
    CardContent,
    CardActions,
    CircularProgress,
    CardMedia,
    IconButton,
    Dialog,
    DialogTitle,
    DialogContent,
    DialogActions,
    Alert,
    Tooltip,
    Badge,
    Menu,
    MenuItem,
    ListItemIcon,
    ListItemText,
    Tabs,
    Tab,
    Table,
    TableBody,
    TableCell,
    TableContainer,
    TableHead,
    TableRow,
    TablePagination,
    Snackbar
} from '@mui/material';
import {
    Search as SearchIcon,
    FilterList as FilterIcon,
    Star as StarIcon,
    StarBorder as StarBorderIcon,
    PlayArrow as PlayIcon,
    Delete as DeleteIcon,
    Edit as EditIcon,
    Share as ShareIcon,
    Download as DownloadIcon,
    Add as AddIcon,
    DirectionsCar as VehicleIcon,
    CalendarMonth as CalendarIcon,
    Speed as SpeedIcon,
    Warning as WarningIcon,
    CheckCircle as CheckIcon,
    Error as ErrorIcon,
    MoreVert as MoreIcon,
    Close as CloseIcon,
    Assignment as AssignmentIcon
} from '@mui/icons-material';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';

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

    const [cases, setCases] = useState<CaseStudy[]>([]);
    const [loading, setLoading] = useState(true);
    const [searchQuery, setSearchQuery] = useState('');
    const [filterType, setFilterType] = useState<string | null>(null);
    const [showOnlyFavorites, setShowOnlyFavorites] = useState(false);
    const [selectedCase, setSelectedCase] = useState<CaseStudy | null>(null);
    const [menuAnchor, setMenuAnchor] = useState<null | HTMLElement>(null);
    const [menuCaseId, setMenuCaseId] = useState<string | null>(null);
    const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
    const [caseToDelete, setCaseToDelete] = useState<CaseStudy | null>(null);
    const [deleting, setDeleting] = useState(false);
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

    // Debounce para búsqueda
    useEffect(() => {
        const timer = setTimeout(() => {
            loadCases();
        }, searchQuery ? 500 : 0); // Esperar 500ms si hay búsqueda, si no cargar inmediatamente

        return () => clearTimeout(timer);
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
            const params: any = {};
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
                logger.info('✅ Casos cargados:', response.data.length);
                // Asegurar que correctAnswers se parsea si viene como string
                const casesData = Array.isArray(response.data) ? response.data : (response.data.cases || []);
                const parsedCases = casesData.map((c: any) => ({
                    ...c,
                    correctAnswers: typeof c.correctAnswers === 'string' 
                        ? (() => {
                            try {
                                return JSON.parse(c.correctAnswers);
                            } catch {
                                return null;
                            }
                        })()
                        : c.correctAnswers
                }));
                
                // Ordenar casos
                const sortedCases = [...parsedCases].sort((a, b) => {
                    let comparison = 0;
                    switch (sortBy) {
                        case 'date':
                            const dateA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
                            const dateB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
                            comparison = dateA - dateB;
                            break;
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

    // Toggle favorito
    const toggleFavorite = async (id: string) => {
        setTogglingFavorite(id);
        try {
            logger.info('⭐ Toggle favorito:', id);
            const response = await apiService.post(`/api/case-studies/${id}/favorite`, {});
            
            if (response.success) {
                // Actualizar en el estado local
                setCases(cases.map(c => 
                    c.id === id ? { ...c, isFavorite: response.data.isFavorite } : c
                ));
                setSnackbar({
                    open: true,
                    message: response.data.isFavorite ? 'Añadido a favoritos' : 'Eliminado de favoritos',
                    severity: 'success'
                });
            }
        } catch (error: any) {
            logger.error('❌ Error toggleando favorito:', error);
            setSnackbar({
                open: true,
                message: error.message || 'Error al actualizar favorito',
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

    // Editar caso
    const handleEdit = () => {
        if (!menuCaseId) return;
        const caseStudy = cases.find(c => c.id === menuCaseId);
        if (caseStudy && caseStudy.sessionId) {
            navigate(`/formacion/visor?session=${caseStudy.sessionId}&editCase=${caseStudy.id}`);
        } else {
            setSnackbar({
                open: true,
                message: 'Este caso no tiene sesión asociada para editar',
                severity: 'warning'
            });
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
        } catch (error: any) {
            logger.error('❌ Error eliminando caso:', error);
            setSnackbar({
                open: true,
                message: error.response?.data?.error || error.message || 'Error al eliminar el caso de estudio',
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
        <Box sx={{ p: 3, height: '100%', overflow: 'auto', bgcolor: 'background.default' }}>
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
                        elevation={1} 
                        sx={{ 
                            p: 2, 
                            textAlign: 'center', 
                            bgcolor: 'background.paper',
                            cursor: 'pointer',
                            transition: 'all 0.2s',
                            '&:hover': {
                                elevation: 3,
                                transform: 'translateY(-2px)'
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
                        elevation={1} 
                        sx={{ 
                            p: 2, 
                            textAlign: 'center', 
                            bgcolor: '#22c55e15', 
                            border: '1px solid #22c55e',
                            cursor: 'pointer',
                            transition: 'all 0.2s',
                            '&:hover': {
                                elevation: 3,
                                transform: 'translateY(-2px)'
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
                        elevation={1} 
                        sx={{ 
                            p: 2, 
                            textAlign: 'center', 
                            bgcolor: '#f59e0b15', 
                            border: '1px solid #f59e0b',
                            cursor: 'pointer',
                            transition: 'all 0.2s',
                            '&:hover': {
                                elevation: 3,
                                transform: 'translateY(-2px)'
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
                        elevation={1} 
                        sx={{ 
                            p: 2, 
                            textAlign: 'center', 
                            bgcolor: '#ef444415', 
                            border: '1px solid #ef4444',
                            cursor: 'pointer',
                            transition: 'all 0.2s',
                            '&:hover': {
                                elevation: 3,
                                transform: 'translateY(-2px)'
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
            <Paper elevation={1} sx={{ p: 2, mb: 3, border: '1px solid', borderColor: 'divider' }}>
                <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 2, alignItems: 'center' }}>
                    {/* Búsqueda */}
                    <TextField
                        size="small"
                        placeholder="Buscar casos..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        sx={{ minWidth: 250 }}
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
                <Box sx={{ display: 'flex', justifyContent: 'center', py: 8 }}>
                    <CircularProgress size={50} />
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
                <Grid container spacing={2}>
                    {paginatedCases.map((caseStudy) => {
                        const config = typeConfig[caseStudy.type];
                        return (
                            <Grid item xs={12} sm={6} md={4} key={caseStudy.id}>
                                <Card
                                    elevation={1}
                                    sx={{
                                        height: '100%',
                                        display: 'flex',
                                        flexDirection: 'column',
                                        border: '1px solid',
                                        borderColor: 'divider',
                                        '&:hover': {
                                            borderColor: config.color,
                                            boxShadow: `0 4px 20px ${config.color}20`,
                                            elevation: 4
                                        },
                                        transition: 'all 0.2s'
                                    }}
                                >
                                    {/* Preview/thumbnail */}
                                    <Box
                                        sx={{
                                            height: 140,
                                            bgcolor: `${config.color}15`,
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'center',
                                            position: 'relative'
                                        }}
                                    >
                                        {/* Icono de tipo */}
                                        <Box sx={{ color: config.color, opacity: 0.3, fontSize: 80 }}>
                                            {caseStudy.type === 'buena-practica' && <CheckIcon sx={{ fontSize: 80 }} />}
                                            {caseStudy.type === 'error-comun' && <WarningIcon sx={{ fontSize: 80 }} />}
                                            {caseStudy.type === 'caso-critico' && <ErrorIcon sx={{ fontSize: 80 }} />}
                                        </Box>

                                        {/* Badge de puntuación */}
                                                {caseStudy.score !== undefined && (
                                                    <Chip
                                                        label={`${caseStudy.score} pts`}
                                                        size="small"
                                                        sx={{
                                                            position: 'absolute',
                                                            top: 8,
                                                            right: 8,
                                                            bgcolor: config.color,
                                                            color: 'white',
                                                            fontWeight: 'bold'
                                                        }}
                                                    />
                                                )}

                                        {/* Favorito */}
                                        <IconButton
                                            onClick={() => toggleFavorite(caseStudy.id)}
                                            disabled={togglingFavorite === caseStudy.id}
                                            sx={{
                                                position: 'absolute',
                                                top: 4,
                                                left: 4,
                                                color: caseStudy.isFavorite ? '#ffc107' : 'rgba(255,255,255,0.5)'
                                            }}
                                        >
                                            {togglingFavorite === caseStudy.id ? (
                                                <CircularProgress size={20} sx={{ color: '#ffc107' }} />
                                            ) : (
                                                caseStudy.isFavorite ? <StarIcon /> : <StarBorderIcon />
                                            )}
                                        </IconButton>
                                    </Box>

                                    <CardContent sx={{ flex: 1 }}>
                                        <Box sx={{ display: 'flex', gap: 1, mb: 1, flexWrap: 'wrap' }}>
                                            <Chip
                                                icon={config.icon}
                                                label={config.label}
                                                size="small"
                                                sx={{
                                                    bgcolor: `${config.color}20`,
                                                    color: config.color,
                                                    '& .MuiChip-icon': { color: config.color }
                                                }}
                                            />
                                        </Box>

                                        <Typography variant="subtitle1" fontWeight="bold" gutterBottom>
                                            {caseStudy.title}
                                        </Typography>

                                        {caseStudy.description && (
                                            <Typography
                                                variant="body2"
                                                color="text.secondary"
                                                sx={{
                                                    mb: 2,
                                                    overflow: 'hidden',
                                                    textOverflow: 'ellipsis',
                                                    display: '-webkit-box',
                                                    WebkitLineClamp: 2,
                                                    WebkitBoxOrient: 'vertical'
                                                }}
                                            >
                                                {caseStudy.description}
                                            </Typography>
                                        )}

                                        {/* Metadatos */}
                                        <Box sx={{ display: 'flex', gap: 2, color: 'text.secondary', fontSize: '0.75rem' }}>
                                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                                                <VehicleIcon sx={{ fontSize: 14 }} />
                                                {caseStudy.vehicleName || caseStudy.vehicleId}
                                            </Box>
                                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                                                <CalendarIcon sx={{ fontSize: 14 }} />
                                                {caseStudy.sessionDate ? new Date(caseStudy.sessionDate).toLocaleDateString() : 'N/A'}
                                            </Box>
                                        </Box>

                                        {/* Tags */}
                                        <Box sx={{ mt: 1.5, display: 'flex', flexWrap: 'wrap', gap: 0.5 }}>
                                            {caseStudy.tags.slice(0, 3).map((tag) => (
                                                <Chip
                                                    key={tag}
                                                    label={tag}
                                                    size="small"
                                                    variant="outlined"
                                                    sx={{ fontSize: '0.65rem', height: 20 }}
                                                />
                                            ))}
                                            {caseStudy.tags.length > 3 && (
                                                <Chip
                                                    label={`+${caseStudy.tags.length - 3}`}
                                                    size="small"
                                                    sx={{ fontSize: '0.65rem', height: 20 }}
                                                />
                                            )}
                                        </Box>
                                    </CardContent>

                                    <CardActions sx={{ justifyContent: 'space-between', px: 2, pb: 2 }}>
                                        <Box sx={{ display: 'flex', gap: 1 }}>
                                            <Button
                                                variant="contained"
                                                size="small"
                                                startIcon={<PlayIcon />}
                                                onClick={() => openCase(caseStudy)}
                                                sx={{
                                                    bgcolor: config.color,
                                                    '&:hover': { bgcolor: config.color, filter: 'brightness(0.9)' }
                                                }}
                                            >
                                                Ver caso
                                            </Button>
                                        </Box>
                                        <IconButton
                                            size="small"
                                            onClick={(e) => handleMenuOpen(e, caseStudy.id)}
                                        >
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
                <MenuItem onClick={handleMenuClose}>
                    <ListItemIcon><EditIcon fontSize="small" /></ListItemIcon>
                    <ListItemText>Editar</ListItemText>
                </MenuItem>
                <MenuItem onClick={handleMenuClose}>
                    <ListItemIcon><ShareIcon fontSize="small" /></ListItemIcon>
                    <ListItemText>Compartir</ListItemText>
                </MenuItem>
                <MenuItem onClick={handleMenuClose}>
                    <ListItemIcon><DownloadIcon fontSize="small" /></ListItemIcon>
                    <ListItemText>Descargar</ListItemText>
                </MenuItem>
                {isInstructor && (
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
