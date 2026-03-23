/**
 * ConductoresPage - Gestión de Conductores
 *
 * Página completa para:
 * - Listar conductores con filtros
 * - CRUD de conductores
 * - Ver progreso y badges
 * - Estadísticas generales
 *
 * @version 1.0
 * @date 2026-01-13
 */

import CloseIcon from '@mui/icons-material/Close';
import DeleteIcon from '@mui/icons-material/Delete';
import EditIcon from '@mui/icons-material/Edit';
import TrophyIcon from '@mui/icons-material/EmojiEvents';
import FilterIcon from '@mui/icons-material/FilterList';
import PersonAddIcon from '@mui/icons-material/PersonAdd';
import RefreshIcon from '@mui/icons-material/Refresh';
import SaveIcon from '@mui/icons-material/Save';
import SchoolIcon from '@mui/icons-material/School';
import SearchIcon from '@mui/icons-material/Search';
import TrendingUpIcon from '@mui/icons-material/TrendingUp';
import ViewIcon from '@mui/icons-material/Visibility';
import CertificateIcon from '@mui/icons-material/WorkspacePremium';
import Alert from '@mui/material/Alert';
import Avatar from '@mui/material/Avatar';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Chip from '@mui/material/Chip';
import CircularProgress from '@mui/material/CircularProgress';
import Collapse from '@mui/material/Collapse';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import Divider from '@mui/material/Divider';
import FormControl from '@mui/material/FormControl';
import Grid from '@mui/material/Grid';
import IconButton from '@mui/material/IconButton';
import InputAdornment from '@mui/material/InputAdornment';
import InputLabel from '@mui/material/InputLabel';
import MenuItem from '@mui/material/MenuItem';
import Paper from '@mui/material/Paper';
import Select from '@mui/material/Select';
import Snackbar from '@mui/material/Snackbar';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TablePagination from '@mui/material/TablePagination';
import TableRow from '@mui/material/TableRow';
import TextField from '@mui/material/TextField';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import React, { useCallback, useEffect, useState } from 'react';
import { CertificatePDF } from '../../components/formacion';
import { useAuth } from '../../contexts/AuthContext';
import { useAppMode } from '../../contexts/AppModeContext';
import { CreateConductorData, Conductor, ConductorBadge, ConductorProgress, conductoresService, UpdateConductorData } from '../../services/conductores';
import { getDriverDisplayName } from '../../utils/displayNames';
import { logger } from '../../utils/logger';

// Configuración de niveles
const levelConfig = {
    novato: { label: 'Novato', color: '#9e9e9e', icon: '🔰' },
    principiante: { label: 'Principiante', color: '#4caf50', icon: '🌱' },
    intermedio: { label: 'Intermedio', color: '#2196f3', icon: '📊' },
    avanzado: { label: 'Avanzado', color: '#9c27b0', icon: '⭐' },
    experto: { label: 'Experto', color: '#ff9800', icon: '🏆' },
    master: { label: 'Master', color: '#f44336', icon: '👑' }
};

const statusConfig = {
    activo: { label: 'Activo', color: '#22c55e' },
    inactivo: { label: 'Inactivo', color: '#9e9e9e' },
    graduado: { label: 'Graduado', color: '#3b82f6' },
    suspendido: { label: 'Suspendido', color: '#ef4444' }
};

const licenseTypes = ['B', 'C', 'C+E', 'D', 'D+E'];

/** Tarjetas de resumen en cabecera (API /api/conductores/stats) */
interface ConductorStatsCards {
    total?: number;
    activos?: number;
    graduados?: number;
    novatos?: number;
    avanzados?: number;
}

export const ConductoresPage: React.FC = () => {
    const { user } = useAuth();
    const { anonymize } = useAppMode();
    const isAdmin = user?.role === 'ADMIN';

    // Estados principales
    const [conductores, setConductores] = useState<Conductor[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [stats, setStats] = useState<ConductorStatsCards | null>(null);

    // Estados de filtros
    const [searchQuery, setSearchQuery] = useState('');
    const [statusFilter, setStatusFilter] = useState('');
    const [levelFilter, setLevelFilter] = useState('');
    const [showFilters, setShowFilters] = useState(false);

    // Estados de paginación
    const [page, setPage] = useState(0);
    const [rowsPerPage, setRowsPerPage] = useState(10);
    const [total, setTotal] = useState(0);

    // Estados de diálogos
    const [editDialogOpen, setEditDialogOpen] = useState(false);
    const [editingConductor, setEditingConductor] = useState<Conductor | null>(null);
    const [detailDialogOpen, setDetailDialogOpen] = useState(false);
    const [selectedConductor, setSelectedConductor] = useState<Conductor | null>(null);
    const [conductorProgress, setConductorProgress] = useState<ConductorProgress | null>(null);
    const [conductorBadges, setConductorBadges] = useState<ConductorBadge[]>([]);
    const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
    const [conductorToDelete, setConductorToDelete] = useState<Conductor | null>(null);
    const [certificateDialogOpen, setCertificateDialogOpen] = useState(false);
    const [conductorForCertificate, setConductorForCertificate] = useState<Conductor | null>(null);
    const [progressForCertificate, setProgressForCertificate] = useState<ConductorProgress | null>(null);

    // Estados del formulario
    const [formData, setFormData] = useState<CreateConductorData & { status?: string; level?: string }>({
        name: '',
        email: '',
        phone: '',
        dni: '',
        licenseType: '',
        licenseNumber: '',
        notes: ''
    });
    const [saving, setSaving] = useState(false);
    const [deleting, setDeleting] = useState(false);

    // Estado de snackbar
    const [snackbar, setSnackbar] = useState<{ open: boolean; message: string; severity: 'success' | 'error' }>({
        open: false,
        message: '',
        severity: 'success'
    });

    // Cargar conductores
    const loadConductores = useCallback(async () => {
        setLoading(true);
        setError(null);

        try {
            const result = await conductoresService.list({
                status: statusFilter || undefined,
                level: levelFilter || undefined,
                search: searchQuery || undefined,
                limit: rowsPerPage,
                offset: page * rowsPerPage
            });

            setConductores(result.conductores);
            setTotal(result.total);
            logger.info('📋 Conductores cargados:', { count: result.conductores.length, total: result.total });
        } catch (err: unknown) {
            logger.error('❌ Error cargando conductores:', err);
            setError(err instanceof Error ? err.message : 'Error al cargar conductores');
        } finally {
            setLoading(false);
        }
    }, [statusFilter, levelFilter, searchQuery, page, rowsPerPage]);

    // Cargar estadísticas
    const loadStats = useCallback(async () => {
        try {
            const statsData = await conductoresService.getStats();
            setStats(statsData as ConductorStatsCards);
        } catch (err: unknown) {
            logger.warn('⚠️ No se pudieron cargar estadísticas:', err);
        }
    }, []);

    useEffect(() => {
        loadConductores();
        loadStats();
    }, [loadConductores, loadStats]);

    // Handlers del formulario
    const handleNewConductor = () => {
        setEditingConductor(null);
        setFormData({
            name: '',
            email: '',
            phone: '',
            dni: '',
            licenseType: '',
            licenseNumber: '',
            notes: ''
        });
        setEditDialogOpen(true);
    };

    const handleEditConductor = (conductor: Conductor) => {
        setEditingConductor(conductor);
        setFormData({
            name: conductor.name,
            email: conductor.email || '',
            phone: conductor.phone || '',
            dni: conductor.dni || '',
            licenseType: conductor.licenseType || '',
            licenseNumber: conductor.licenseNumber || '',
            notes: conductor.notes || '',
            status: conductor.status,
            level: conductor.level
        });
        setEditDialogOpen(true);
    };

    const handleSaveConductor = async () => {
        if (!formData.name.trim()) {
            setSnackbar({ open: true, message: 'El nombre es obligatorio', severity: 'error' });
            return;
        }

        setSaving(true);
        try {
            if (editingConductor) {
                await conductoresService.update(editingConductor.id, formData as UpdateConductorData);
                setSnackbar({ open: true, message: 'Conductor actualizado correctamente', severity: 'success' });
            } else {
                await conductoresService.create(formData);
                setSnackbar({ open: true, message: 'Conductor creado correctamente', severity: 'success' });
            }
            setEditDialogOpen(false);
            loadConductores();
        } catch (err: unknown) {
            setSnackbar({ open: true, message: err instanceof Error ? err.message : 'Error al guardar', severity: 'error' });
        } finally {
            setSaving(false);
        }
    };

    const handleViewConductor = async (conductor: Conductor) => {
        setSelectedConductor(conductor);
        setDetailDialogOpen(true);

        try {
            const [progress, badges] = await Promise.all([
                conductoresService.getProgress(conductor.id),
                conductoresService.getBadges(conductor.id)
            ]);
            setConductorProgress(progress);
            setConductorBadges(badges);
        } catch (err) {
            logger.warn('⚠️ Error cargando detalles del conductor');
        }
    };

    const handleDeleteClick = (conductor: Conductor) => {
        setConductorToDelete(conductor);
        setDeleteDialogOpen(true);
    };

    const handleConfirmDelete = async () => {
        if (!conductorToDelete) return;

        setDeleting(true);
        try {
            await conductoresService.delete(conductorToDelete.id);
            setSnackbar({ open: true, message: 'Conductor eliminado correctamente', severity: 'success' });
            setDeleteDialogOpen(false);
            setConductorToDelete(null);
            loadConductores();
        } catch (err: unknown) {
            setSnackbar({ open: true, message: err instanceof Error ? err.message : 'Error al eliminar', severity: 'error' });
        } finally {
            setDeleting(false);
        }
    };

    const handleGenerateCertificate = async (conductor: Conductor) => {
        setConductorForCertificate(conductor);

        try {
            const progress = await conductoresService.getProgress(conductor.id);
            setProgressForCertificate(progress);
        } catch (err) {
            setProgressForCertificate(null);
        }

        setCertificateDialogOpen(true);
    };

    // Limpiar filtros
    const clearFilters = () => {
        setSearchQuery('');
        setStatusFilter('');
        setLevelFilter('');
        setPage(0);
    };

    const statCardSx = {
        borderRadius: 2,
        border: '1px solid',
        borderColor: 'rgba(0,0,0,0.06)',
        boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
        transition: 'box-shadow 0.15s ease',
        '&:hover': { boxShadow: '0 2px 8px rgba(0,0,0,0.06)' }
    };

    return (
        <Box sx={{ p: { xs: 2, sm: 3 }, height: '100%', overflow: 'auto', bgcolor: '#f8fafc' }}>
            {/* Header */}
            <Box sx={{ mb: 4, display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 2 }}>
                <Box>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, mb: 0.5 }}>
                        <SchoolIcon sx={{ color: 'primary.main', fontSize: 28 }} />
                        <Typography variant="h5" fontWeight={600} color="text.primary" letterSpacing="-0.02em">
                            Gestión de Conductores
                        </Typography>
                    </Box>
                    <Typography variant="body2" color="text.secondary" sx={{ ml: { xs: 0, sm: 4.5 } }}>
                        {total} conductores registrados en el sistema
                    </Typography>
                </Box>
                <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', flexWrap: 'wrap' }}>
                    <Tooltip title="Refrescar">
                        <span>
                            <IconButton
                                size="small"
                                onClick={loadConductores}
                                disabled={loading}
                                sx={{
                                    bgcolor: 'white',
                                    border: '1px solid',
                                    borderColor: 'rgba(0,0,0,0.08)',
                                    width: 44,
                                    height: 44,
                                    '&:hover': { bgcolor: '#f8fafc' }
                                }}
                            >
                                <RefreshIcon sx={{ fontSize: 18 }} />
                            </IconButton>
                        </span>
                    </Tooltip>
                    <Button
                        variant="outlined"
                        size="small"
                        startIcon={<FilterIcon sx={{ fontSize: 18 }} />}
                        onClick={() => setShowFilters(!showFilters)}
                        sx={{ borderRadius: 2, textTransform: 'none', py: 0.75, px: 1.5 }}
                    >
                        Filtros
                    </Button>
                    <Button
                        variant="contained"
                        size="small"
                        startIcon={<PersonAddIcon sx={{ fontSize: 18 }} />}
                        onClick={handleNewConductor}
                        sx={{ borderRadius: 2, textTransform: 'none', py: 0.75, px: 1.5 }}
                    >
                        Nuevo Conductor
                    </Button>
                </Box>
            </Box>

            {error && (
                <Alert severity="error" sx={{ mb: 2, borderRadius: 2 }} onClose={() => setError(null)}>
                    {error}
                </Alert>
            )}

            {/* Estadísticas */}
            {stats && (
                <Grid container spacing={2} sx={{ mb: 3 }}>
                    <Grid item xs={6} md={2.4}>
                        <Card elevation={0} sx={{ ...statCardSx }}>
                            <CardContent sx={{ textAlign: 'center', py: 2.5, '&:last-child': { pb: 2.5 } }}>
                                <Typography variant="h4" fontWeight={700} color="primary.main" sx={{ letterSpacing: '-0.03em' }}>
                                    {stats.total || 0}
                                </Typography>
                                <Typography variant="caption" color="text.secondary" sx={{ mt: 0.5, display: 'block' }}>Total</Typography>
                            </CardContent>
                        </Card>
                    </Grid>
                    <Grid item xs={6} md={2.4}>
                        <Card elevation={0} sx={{ ...statCardSx, bgcolor: 'rgba(34,197,94,0.05)' }}>
                            <CardContent sx={{ textAlign: 'center', py: 2.5, '&:last-child': { pb: 2.5 } }}>
                                <Typography variant="h4" fontWeight={700} sx={{ color: '#16a34a', letterSpacing: '-0.03em' }}>
                                    {stats.activos || 0}
                                </Typography>
                                <Typography variant="caption" color="text.secondary" sx={{ mt: 0.5, display: 'block' }}>Activos</Typography>
                            </CardContent>
                        </Card>
                    </Grid>
                    <Grid item xs={6} md={2.4}>
                        <Card elevation={0} sx={{ ...statCardSx, bgcolor: 'rgba(59,130,246,0.05)' }}>
                            <CardContent sx={{ textAlign: 'center', py: 2.5, '&:last-child': { pb: 2.5 } }}>
                                <Typography variant="h4" fontWeight={700} sx={{ color: '#2563eb', letterSpacing: '-0.03em' }}>
                                    {stats.graduados || 0}
                                </Typography>
                                <Typography variant="caption" color="text.secondary" sx={{ mt: 0.5, display: 'block' }}>Graduados</Typography>
                            </CardContent>
                        </Card>
                    </Grid>
                    <Grid item xs={6} md={2.4}>
                        <Card elevation={0} sx={{ ...statCardSx, bgcolor: 'rgba(0,0,0,0.02)' }}>
                            <CardContent sx={{ textAlign: 'center', py: 2.5, '&:last-child': { pb: 2.5 } }}>
                                <Typography variant="h4" fontWeight={700} color="text.secondary" sx={{ letterSpacing: '-0.03em' }}>
                                    {stats.novatos || 0}
                                </Typography>
                                <Typography variant="caption" color="text.secondary" sx={{ mt: 0.5, display: 'block' }}>Novatos</Typography>
                            </CardContent>
                        </Card>
                    </Grid>
                    <Grid item xs={6} md={2.4}>
                        <Card elevation={0} sx={{ ...statCardSx, bgcolor: 'rgba(245,158,11,0.05)' }}>
                            <CardContent sx={{ textAlign: 'center', py: 2.5, '&:last-child': { pb: 2.5 } }}>
                                <Typography variant="h4" fontWeight={700} sx={{ color: '#d97706', letterSpacing: '-0.03em' }}>
                                    {stats.avanzados || 0}
                                </Typography>
                                <Typography variant="caption" color="text.secondary" sx={{ mt: 0.5, display: 'block' }}>Avanzados+</Typography>
                            </CardContent>
                        </Card>
                    </Grid>
                </Grid>
            )}

            {/* Filtros */}
            <Collapse in={showFilters}>
                <Paper
                    elevation={0}
                    sx={{
                        p: 2,
                        mb: 2,
                        borderRadius: 2,
                        border: '1px solid',
                        borderColor: 'rgba(0,0,0,0.06)',
                        boxShadow: '0 1px 3px rgba(0,0,0,0.04)'
                    }}
                >
                    <Grid container spacing={2} alignItems="center">
                        <Grid item xs={12} md={4}>
                            <TextField
                                fullWidth
                                size="small"
                                placeholder="Buscar por nombre, email o DNI..."
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                InputProps={{
                                    startAdornment: (
                                        <InputAdornment position="start">
                                            <SearchIcon />
                                        </InputAdornment>
                                    )
                                }}
                            />
                        </Grid>
                        <Grid item xs={6} md={2}>
                            <FormControl fullWidth size="small">
                                <InputLabel>Estado</InputLabel>
                                <Select
                                    value={statusFilter}
                                    label="Estado"
                                    onChange={(e) => setStatusFilter(e.target.value)}
                                >
                                    <MenuItem value="">Todos</MenuItem>
                                    <MenuItem value="activo">Activo</MenuItem>
                                    <MenuItem value="inactivo">Inactivo</MenuItem>
                                    <MenuItem value="graduado">Graduado</MenuItem>
                                    <MenuItem value="suspendido">Suspendido</MenuItem>
                                </Select>
                            </FormControl>
                        </Grid>
                        <Grid item xs={6} md={2}>
                            <FormControl fullWidth size="small">
                                <InputLabel>Nivel</InputLabel>
                                <Select
                                    value={levelFilter}
                                    label="Nivel"
                                    onChange={(e) => setLevelFilter(e.target.value)}
                                >
                                    <MenuItem value="">Todos</MenuItem>
                                    {Object.entries(levelConfig).map(([key, config]) => (
                                        <MenuItem key={key} value={key}>
                                            {config.icon} {config.label}
                                        </MenuItem>
                                    ))}
                                </Select>
                            </FormControl>
                        </Grid>
                        <Grid item xs={12} md={4}>
                            <Box sx={{ display: 'flex', gap: 1 }}>
                                <Button variant="contained" size="small" onClick={loadConductores} disabled={loading} sx={{ py: 0.75 }}>
                                    Aplicar
                                </Button>
                                <Button variant="outlined" size="small" onClick={clearFilters} sx={{ py: 0.75 }}>
                                    Limpiar
                                </Button>
                            </Box>
                        </Grid>
                    </Grid>
                </Paper>
            </Collapse>

            {/* Tabla de conductores */}
            <Paper
                elevation={0}
                sx={{
                    borderRadius: 2,
                    border: '1px solid',
                    borderColor: 'rgba(0,0,0,0.06)',
                    boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
                    overflow: 'hidden'
                }}
                data-tour="conductores-list"
            >
                {/* Tabla — solo md+ */}
                <Box sx={{ display: { xs: 'none', md: 'block' } }}>
                    <TableContainer>
                        <Table size="medium">
                            <TableHead>
                                <TableRow sx={{ bgcolor: '#fafbfc' }}>
                                    <TableCell sx={{ fontWeight: 600, color: 'text.secondary', fontSize: '0.8rem', py: 2 }}>Conductor</TableCell>
                                    <TableCell sx={{ fontWeight: 600, color: 'text.secondary', fontSize: '0.8rem', py: 2 }}>Contacto</TableCell>
                                    <TableCell align="center" sx={{ fontWeight: 600, color: 'text.secondary', fontSize: '0.8rem', py: 2 }}>Nivel</TableCell>
                                    <TableCell align="center" sx={{ fontWeight: 600, color: 'text.secondary', fontSize: '0.8rem', py: 2 }}>Estado</TableCell>
                                    <TableCell align="center" sx={{ fontWeight: 600, color: 'text.secondary', fontSize: '0.8rem', py: 2 }}>Licencia</TableCell>
                                    <TableCell align="right" sx={{ fontWeight: 600, color: 'text.secondary', fontSize: '0.8rem', py: 2 }}>Acciones</TableCell>
                                </TableRow>
                            </TableHead>
                            <TableBody>
                                {loading && conductores.length === 0 ? (
                                    <TableRow>
                                        <TableCell colSpan={6} sx={{ textAlign: 'center', py: 8 }}>
                                            <CircularProgress size={32} sx={{ color: 'primary.main' }} />
                                        </TableCell>
                                    </TableRow>
                                ) : conductores.length === 0 ? (
                                    <TableRow>
                                        <TableCell colSpan={6} sx={{ textAlign: 'center', py: 8 }}>
                                            <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 1 }}>
                                                <SchoolIcon sx={{ fontSize: 48, color: 'action.disabled' }} />
                                                <Typography color="text.secondary" variant="body2">No hay conductores registrados</Typography>
                                                <Typography color="text.secondary" variant="caption">Añade el primer conductor con el botón superior</Typography>
                                            </Box>
                                        </TableCell>
                                    </TableRow>
                                ) : (
                                    conductores.map((conductor, idx) => {
                                        const level = levelConfig[conductor.level];
                                        const status = statusConfig[conductor.status];
                                        const displayName = getDriverDisplayName(conductor, anonymize, idx);
                                        return (
                                            <TableRow key={conductor.id} hover>
                                                <TableCell>
                                                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                                                        <Avatar sx={{ bgcolor: level.color }}>{displayName.charAt(0).toUpperCase()}</Avatar>
                                                        <Box>
                                                            <Typography variant="body2" fontWeight="medium">{displayName}</Typography>
                                                            <Typography variant="caption" color="text.secondary">{conductor.dni || 'Sin DNI'}</Typography>
                                                        </Box>
                                                    </Box>
                                                </TableCell>
                                                <TableCell>
                                                    <Typography variant="body2">{conductor.email || '-'}</Typography>
                                                    <Typography variant="caption" color="text.secondary">{conductor.phone || '-'}</Typography>
                                                </TableCell>
                                                <TableCell align="center">
                                                    <Chip
                                                        label={`${level.icon} ${level.label}`}
                                                        size="small"
                                                        sx={{ bgcolor: `${level.color}18`, color: level.color, fontWeight: 500, border: 'none', fontSize: '0.75rem' }}
                                                    />
                                                </TableCell>
                                                <TableCell align="center">
                                                    <Chip
                                                        label={status.label}
                                                        size="small"
                                                        sx={{ bgcolor: `${status.color}15`, color: status.color, fontWeight: 500, border: 'none', fontSize: '0.75rem' }}
                                                    />
                                                </TableCell>
                                                <TableCell align="center">
                                                    <Typography variant="body2">{conductor.licenseType || '-'}</Typography>
                                                </TableCell>
                                                <TableCell align="right">
                                                    <Tooltip title="Ver detalle">
                                                        <IconButton size="small" sx={{ width: 44, height: 44 }} onClick={() => handleViewConductor(conductor)}>
                                                            <ViewIcon sx={{ fontSize: 18 }} />
                                                        </IconButton>
                                                    </Tooltip>
                                                    {isAdmin && (
                                                        <>
                                                            <Tooltip title="Generar certificado">
                                                                <IconButton size="small" color="warning" sx={{ width: 44, height: 44 }} onClick={() => handleGenerateCertificate(conductor)}>
                                                                    <CertificateIcon sx={{ fontSize: 18 }} />
                                                                </IconButton>
                                                            </Tooltip>
                                                            <Tooltip title="Editar">
                                                                <IconButton size="small" sx={{ width: 44, height: 44 }} onClick={() => handleEditConductor(conductor)}>
                                                                    <EditIcon sx={{ fontSize: 18 }} />
                                                                </IconButton>
                                                            </Tooltip>
                                                            <Tooltip title="Eliminar">
                                                                <IconButton size="small" color="error" sx={{ width: 44, height: 44 }} onClick={() => handleDeleteClick(conductor)}>
                                                                    <DeleteIcon sx={{ fontSize: 18 }} />
                                                                </IconButton>
                                                            </Tooltip>
                                                        </>
                                                    )}
                                                </TableCell>
                                            </TableRow>
                                        );
                                    })
                                )}
                            </TableBody>
                        </Table>
                    </TableContainer>
                    <TablePagination
                        rowsPerPageOptions={[5, 10, 25]}
                        component="div"
                        count={total}
                        rowsPerPage={rowsPerPage}
                        page={page}
                        onPageChange={(_, newPage) => setPage(newPage)}
                        onRowsPerPageChange={(e) => { setRowsPerPage(parseInt(e.target.value, 10)); setPage(0); }}
                        labelRowsPerPage="Filas:"
                        labelDisplayedRows={({ from, to, count }) => `${from}-${to} de ${count}`}
                        sx={{ borderTop: '1px solid', borderColor: 'rgba(0,0,0,0.06)' }}
                    />
                </Box>

                {/* Cards móvil — solo xs/sm */}
                <Box sx={{ display: { xs: 'flex', md: 'none' }, flexDirection: 'column', gap: 0 }}>
                    {loading && conductores.length === 0 ? (
                        <Box sx={{ py: 6, display: 'flex', justifyContent: 'center' }}>
                            <CircularProgress size={32} sx={{ color: 'primary.main' }} />
                        </Box>
                    ) : conductores.length === 0 ? (
                        <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 1, py: 6 }}>
                            <SchoolIcon sx={{ fontSize: 48, color: 'action.disabled' }} />
                            <Typography color="text.secondary" variant="body2">No hay conductores registrados</Typography>
                            <Typography color="text.secondary" variant="caption">Añade el primer conductor con el botón superior</Typography>
                        </Box>
                    ) : (
                        conductores.map((conductor, idx) => {
                            const level = levelConfig[conductor.level];
                            const status = statusConfig[conductor.status];
                            const displayName = getDriverDisplayName(conductor, anonymize, idx);
                            return (
                                <Box
                                    key={conductor.id}
                                    sx={{
                                        px: 2,
                                        py: 2,
                                        borderBottom: idx < conductores.length - 1 ? '1px solid rgba(0,0,0,0.06)' : 'none',
                                    }}
                                >
                                    {/* Fila 1: avatar + nombre + nivel */}
                                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, mb: 1 }}>
                                        <Avatar sx={{ bgcolor: level.color, width: 40, height: 40 }}>
                                            {displayName.charAt(0).toUpperCase()}
                                        </Avatar>
                                        <Box sx={{ flex: 1, minWidth: 0 }}>
                                            <Typography variant="body2" fontWeight={600} noWrap>{displayName}</Typography>
                                            <Typography variant="caption" color="text.secondary">{conductor.dni || 'Sin DNI'}</Typography>
                                        </Box>
                                        <Chip
                                            label={status.label}
                                            size="small"
                                            sx={{ bgcolor: `${status.color}15`, color: status.color, fontWeight: 500, border: 'none', fontSize: '0.7rem', flexShrink: 0 }}
                                        />
                                    </Box>
                                    {/* Fila 2: email + licencia + nivel */}
                                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap', mb: 1.5, pl: 0.5 }}>
                                        {conductor.email && (
                                            <Typography variant="caption" color="text.secondary">{conductor.email}</Typography>
                                        )}
                                        {conductor.licenseType && (
                                            <Chip label={conductor.licenseType} size="small" variant="outlined" sx={{ fontSize: '0.7rem', height: 20 }} />
                                        )}
                                        <Chip
                                            label={`${level.icon} ${level.label}`}
                                            size="small"
                                            sx={{ bgcolor: `${level.color}18`, color: level.color, fontWeight: 500, border: 'none', fontSize: '0.7rem' }}
                                        />
                                    </Box>
                                    {/* Fila 3: botones */}
                                    <Box sx={{ display: 'flex', gap: 0.5, flexWrap: 'wrap' }}>
                                        <Tooltip title="Ver detalle">
                                            <IconButton size="small" sx={{ width: 44, height: 44, bgcolor: 'rgba(0,0,0,0.03)', borderRadius: 1 }} onClick={() => handleViewConductor(conductor)}>
                                                <ViewIcon sx={{ fontSize: 18 }} />
                                            </IconButton>
                                        </Tooltip>
                                        {isAdmin && (
                                            <>
                                                <Tooltip title="Generar certificado">
                                                    <IconButton size="small" color="warning" sx={{ width: 44, height: 44, bgcolor: 'rgba(0,0,0,0.03)', borderRadius: 1 }} onClick={() => handleGenerateCertificate(conductor)}>
                                                        <CertificateIcon sx={{ fontSize: 18 }} />
                                                    </IconButton>
                                                </Tooltip>
                                                <Tooltip title="Editar">
                                                    <IconButton size="small" sx={{ width: 44, height: 44, bgcolor: 'rgba(0,0,0,0.03)', borderRadius: 1 }} onClick={() => handleEditConductor(conductor)}>
                                                        <EditIcon sx={{ fontSize: 18 }} />
                                                    </IconButton>
                                                </Tooltip>
                                                <Tooltip title="Eliminar">
                                                    <IconButton size="small" color="error" sx={{ width: 44, height: 44, bgcolor: 'rgba(0,0,0,0.03)', borderRadius: 1 }} onClick={() => handleDeleteClick(conductor)}>
                                                        <DeleteIcon sx={{ fontSize: 18 }} />
                                                    </IconButton>
                                                </Tooltip>
                                            </>
                                        )}
                                    </Box>
                                </Box>
                            );
                        })
                    )}
                    {/* Paginación móvil */}
                    {conductores.length > 0 && (
                        <TablePagination
                            rowsPerPageOptions={[5, 10, 25]}
                            component="div"
                            count={total}
                            rowsPerPage={rowsPerPage}
                            page={page}
                            onPageChange={(_, newPage) => setPage(newPage)}
                            onRowsPerPageChange={(e) => { setRowsPerPage(parseInt(e.target.value, 10)); setPage(0); }}
                            labelRowsPerPage="Filas:"
                            labelDisplayedRows={({ from, to, count }) => `${from}-${to} de ${count}`}
                            sx={{ borderTop: '1px solid', borderColor: 'rgba(0,0,0,0.06)' }}
                        />
                    )}
                </Box>
            </Paper>

            {/* Diálogo de Crear/Editar */}
            <Dialog
                open={editDialogOpen}
                onClose={() => !saving && setEditDialogOpen(false)}
                maxWidth="sm"
                fullWidth
                PaperProps={{
                    sx: {
                        borderRadius: 2,
                        boxShadow: '0 8px 32px rgba(0,0,0,0.12)',
                        border: '1px solid rgba(0,0,0,0.06)'
                    }
                }}
            >
                <DialogTitle sx={{ display: 'flex', alignItems: 'center', gap: 1.5, py: 2, borderBottom: '1px solid', borderColor: 'rgba(0,0,0,0.06)' }}>
                    {editingConductor ? <EditIcon color="primary" sx={{ fontSize: 24 }} /> : <PersonAddIcon color="primary" sx={{ fontSize: 24 }} />}
                    <Typography variant="h6" fontWeight={600}>{editingConductor ? 'Editar Conductor' : 'Nuevo Conductor'}</Typography>
                </DialogTitle>
                <DialogContent sx={{ py: 3 }}>
                    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                        <TextField
                            label="Nombre completo *"
                            fullWidth
                            value={formData.name}
                            onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                        />
                        <Grid container spacing={2}>
                            <Grid item xs={6}>
                                <TextField
                                    label="Email"
                                    fullWidth
                                    type="email"
                                    value={formData.email}
                                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                                />
                            </Grid>
                            <Grid item xs={6}>
                                <TextField
                                    label="Teléfono"
                                    fullWidth
                                    value={formData.phone}
                                    onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                                />
                            </Grid>
                        </Grid>
                        <TextField
                            label="DNI/NIE"
                            fullWidth
                            value={formData.dni}
                            onChange={(e) => setFormData({ ...formData, dni: e.target.value })}
                        />
                        <Grid container spacing={2}>
                            <Grid item xs={6}>
                                <FormControl fullWidth>
                                    <InputLabel>Tipo de Licencia</InputLabel>
                                    <Select
                                        value={formData.licenseType}
                                        label="Tipo de Licencia"
                                        onChange={(e) => setFormData({ ...formData, licenseType: e.target.value })}
                                    >
                                        <MenuItem value="">Ninguna</MenuItem>
                                        {licenseTypes.map(lt => (
                                            <MenuItem key={lt} value={lt}>{lt}</MenuItem>
                                        ))}
                                    </Select>
                                </FormControl>
                            </Grid>
                            <Grid item xs={6}>
                                <TextField
                                    label="Nº Licencia"
                                    fullWidth
                                    value={formData.licenseNumber}
                                    onChange={(e) => setFormData({ ...formData, licenseNumber: e.target.value })}
                                />
                            </Grid>
                        </Grid>
                        {editingConductor && (
                            <Grid container spacing={2}>
                                <Grid item xs={6}>
                                    <FormControl fullWidth>
                                        <InputLabel>Estado</InputLabel>
                                        <Select
                                            value={formData.status || 'activo'}
                                            label="Estado"
                                            onChange={(e) => setFormData({ ...formData, status: e.target.value })}
                                        >
                                            {Object.entries(statusConfig).map(([key, config]) => (
                                                <MenuItem key={key} value={key}>{config.label}</MenuItem>
                                            ))}
                                        </Select>
                                    </FormControl>
                                </Grid>
                                <Grid item xs={6}>
                                    <FormControl fullWidth>
                                        <InputLabel>Nivel</InputLabel>
                                        <Select
                                            value={formData.level || 'novato'}
                                            label="Nivel"
                                            onChange={(e) => setFormData({ ...formData, level: e.target.value })}
                                        >
                                            {Object.entries(levelConfig).map(([key, config]) => (
                                                <MenuItem key={key} value={key}>{config.icon} {config.label}</MenuItem>
                                            ))}
                                        </Select>
                                    </FormControl>
                                </Grid>
                            </Grid>
                        )}
                        <TextField
                            label="Notas"
                            fullWidth
                            multiline
                            rows={2}
                            value={formData.notes}
                            onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                        />
                    </Box>
                </DialogContent>
                <DialogActions sx={{ px: 3, py: 2, borderTop: '1px solid', borderColor: 'rgba(0,0,0,0.06)' }}>
                    <Button size="small" onClick={() => setEditDialogOpen(false)} disabled={saving}>
                        Cancelar
                    </Button>
                    <Button
                        size="small"
                        onClick={handleSaveConductor}
                        variant="contained"
                        disabled={saving || !formData.name.trim()}
                        startIcon={saving ? <CircularProgress size={18} /> : <SaveIcon sx={{ fontSize: 18 }} />}
                    >
                        {saving ? 'Guardando...' : 'Guardar'}
                    </Button>
                </DialogActions>
            </Dialog>

            {/* Diálogo de Detalle */}
            <Dialog
                open={detailDialogOpen}
                onClose={() => setDetailDialogOpen(false)}
                maxWidth="md"
                fullWidth
                PaperProps={{
                    sx: {
                        borderRadius: 2,
                        boxShadow: '0 8px 32px rgba(0,0,0,0.12)',
                        border: '1px solid rgba(0,0,0,0.06)'
                    }
                }}
            >
                <DialogTitle sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', py: 2, borderBottom: '1px solid', borderColor: 'rgba(0,0,0,0.06)' }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                        {selectedConductor && (
                            <>
                                <Avatar sx={{ bgcolor: levelConfig[selectedConductor.level].color, width: 48, height: 48 }}>
                                    {selectedConductor.name.charAt(0).toUpperCase()}
                                </Avatar>
                                <Box>
                                    <Typography variant="h6">{selectedConductor.name}</Typography>
                                    <Chip
                                        label={`${levelConfig[selectedConductor.level].icon} ${levelConfig[selectedConductor.level].label}`}
                                        size="small"
                                        sx={{ mt: 0.5 }}
                                    />
                                </Box>
                            </>
                        )}
                    </Box>
                    <IconButton size="small" onClick={() => setDetailDialogOpen(false)} sx={{ minWidth: 44, minHeight: 44 }}>
                        <CloseIcon sx={{ fontSize: 20 }} />
                    </IconButton>
                </DialogTitle>
                <DialogContent dividers sx={{ py: 3 }}>
                    {selectedConductor && (
                        <Grid container spacing={3}>
                            {/* Progreso */}
                            <Grid item xs={12} md={6}>
                                <Typography variant="subtitle2" fontWeight="bold" gutterBottom sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                                    <TrendingUpIcon fontSize="small" color="primary" />
                                    Progreso
                                </Typography>
                                <Paper elevation={0} sx={{ p: 2, borderRadius: 1.5, border: '1px solid', borderColor: 'rgba(0,0,0,0.06)' }}>
                                    {conductorProgress ? (
                                        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                                            <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                                                <Typography variant="body2" color="text.secondary">Sesiones</Typography>
                                                <Typography variant="body2" fontWeight="bold">{conductorProgress.totalSessions}</Typography>
                                            </Box>
                                            <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                                                <Typography variant="body2" color="text.secondary">Horas totales</Typography>
                                                <Typography variant="body2" fontWeight="bold">
                                                    {conductorProgress.totalHours ? conductorProgress.totalHours.toFixed(1) : '0.0'} h
                                                </Typography>
                                            </Box>
                                            <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                                                <Typography variant="body2" color="text.secondary">Kilómetros</Typography>
                                                <Typography variant="body2" fontWeight="bold">
                                                    {conductorProgress.totalKm ? conductorProgress.totalKm.toFixed(1) : '0.0'} km
                                                </Typography>
                                            </Box>
                                            <Divider />
                                            <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                                                <Typography variant="body2" color="text.secondary">Puntuación media</Typography>
                                                <Typography variant="body2" fontWeight="bold" color="primary">
                                                    {conductorProgress.averageScore?.toFixed(1) || '-'}
                                                </Typography>
                                            </Box>
                                            <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                                                <Typography variant="body2" color="text.secondary">Aprobadas / No aprobadas</Typography>
                                                <Typography variant="body2">
                                                    <span style={{ color: '#22c55e', fontWeight: 'bold' }}>{conductorProgress.approvedSessions}</span>
                                                    {' / '}
                                                    <span style={{ color: '#ef4444', fontWeight: 'bold' }}>{conductorProgress.failedSessions}</span>
                                                </Typography>
                                            </Box>
                                            <Divider />
                                            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                                <Typography variant="body2" color="text.secondary">Puntos XP</Typography>
                                                <Chip
                                                    icon={<TrophyIcon />}
                                                    label={`${conductorProgress.xpPoints} XP`}
                                                    color="warning"
                                                    size="small"
                                                />
                                            </Box>
                                        </Box>
                                    ) : (
                                        <CircularProgress size={24} />
                                    )}
                                </Paper>
                            </Grid>

                            {/* Badges */}
                            <Grid item xs={12} md={6}>
                                <Typography variant="subtitle2" fontWeight="bold" gutterBottom sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                                    <TrophyIcon fontSize="small" color="warning" />
                                    Logros ({conductorBadges.length})
                                </Typography>
                                <Paper elevation={0} sx={{ p: 2, maxHeight: 300, overflow: 'auto', borderRadius: 1.5, border: '1px solid', borderColor: 'rgba(0,0,0,0.06)' }}>
                                    {conductorBadges.length > 0 ? (
                                        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                                            {conductorBadges.map((badge) => (
                                                <Box
                                                    key={badge.id}
                                                    sx={{
                                                        display: 'flex',
                                                        alignItems: 'center',
                                                        gap: 2,
                                                        p: 1.5,
                                                        bgcolor: '#fafbfc',
                                                        borderRadius: 1.5,
                                                        border: '1px solid',
                                                        borderColor: 'rgba(0,0,0,0.04)'
                                                    }}
                                                >
                                                    <Typography variant="h5">{badge.badgeIcon}</Typography>
                                                    <Box sx={{ flex: 1 }}>
                                                        <Typography variant="body2" fontWeight="medium">
                                                            {badge.badgeName}
                                                        </Typography>
                                                        <Typography variant="caption" color="text.secondary">
                                                            {badge.badgeDescription}
                                                        </Typography>
                                                    </Box>
                                                    <Typography variant="caption" color="text.secondary">
                                                        {new Date(badge.earnedAt).toLocaleDateString()}
                                                    </Typography>
                                                </Box>
                                            ))}
                                        </Box>
                                    ) : (
                                        <Typography variant="body2" color="text.secondary" textAlign="center">
                                            Sin logros aún
                                        </Typography>
                                    )}
                                </Paper>
                            </Grid>

                            {/* Información de contacto */}
                            <Grid item xs={12}>
                                <Typography variant="subtitle2" fontWeight="bold" gutterBottom>
                                    Información de contacto
                                </Typography>
                                <Paper elevation={0} sx={{ p: 2, borderRadius: 1.5, border: '1px solid', borderColor: 'rgba(0,0,0,0.06)' }}>
                                    <Grid container spacing={2}>
                                        <Grid item xs={6} md={3}>
                                            <Typography variant="caption" color="text.secondary">Email</Typography>
                                            <Typography variant="body2">{selectedConductor.email || '-'}</Typography>
                                        </Grid>
                                        <Grid item xs={6} md={3}>
                                            <Typography variant="caption" color="text.secondary">Teléfono</Typography>
                                            <Typography variant="body2">{selectedConductor.phone || '-'}</Typography>
                                        </Grid>
                                        <Grid item xs={6} md={3}>
                                            <Typography variant="caption" color="text.secondary">DNI</Typography>
                                            <Typography variant="body2">{selectedConductor.dni || '-'}</Typography>
                                        </Grid>
                                        <Grid item xs={6} md={3}>
                                            <Typography variant="caption" color="text.secondary">Licencia</Typography>
                                            <Typography variant="body2">
                                                {selectedConductor.licenseType || '-'} {selectedConductor.licenseNumber ? `(${selectedConductor.licenseNumber})` : ''}
                                            </Typography>
                                        </Grid>
                                    </Grid>
                                </Paper>
                            </Grid>
                        </Grid>
                    )}
                </DialogContent>
            </Dialog>

            {/* Diálogo de Eliminar */}
            <Dialog
                open={deleteDialogOpen}
                onClose={() => !deleting && setDeleteDialogOpen(false)}
                PaperProps={{
                    sx: {
                        borderRadius: 2,
                        boxShadow: '0 8px 32px rgba(0,0,0,0.12)',
                        border: '1px solid rgba(0,0,0,0.06)'
                    }
                }}
            >
                <DialogTitle sx={{ display: 'flex', alignItems: 'center', gap: 1.5, py: 2, borderBottom: '1px solid', borderColor: 'rgba(0,0,0,0.06)' }}>
                    <DeleteIcon color="error" sx={{ fontSize: 24 }} />
                    <Typography variant="h6" fontWeight={600}>Eliminar Conductor</Typography>
                </DialogTitle>
                <DialogContent>
                    <Alert severity="warning" sx={{ mb: 2 }}>
                        Esta acción no se puede deshacer.
                    </Alert>
                    {conductorToDelete && (
                        <Typography>
                            ¿Estás seguro de eliminar a <strong>{conductorToDelete.name}</strong>?
                        </Typography>
                    )}
                </DialogContent>
                <DialogActions>
                    <Button size="small" onClick={() => setDeleteDialogOpen(false)} disabled={deleting}>
                        Cancelar
                    </Button>
                    <Button
                        size="small"
                        onClick={handleConfirmDelete}
                        variant="contained"
                        color="error"
                        disabled={deleting}
                        startIcon={deleting ? <CircularProgress size={18} /> : <DeleteIcon sx={{ fontSize: 18 }} />}
                    >
                        {deleting ? 'Eliminando...' : 'Eliminar'}
                    </Button>
                </DialogActions>
            </Dialog>

            {/* Diálogo de Certificado */}
            <CertificatePDF
                open={certificateDialogOpen}
                onClose={() => {
                    setCertificateDialogOpen(false);
                    setConductorForCertificate(null);
                    setProgressForCertificate(null);
                }}
                conductor={conductorForCertificate}
                progress={progressForCertificate}
            />

            {/* Snackbar */}
            <Snackbar
                open={snackbar.open}
                autoHideDuration={4000}
                onClose={() => setSnackbar({ ...snackbar, open: false })}
                anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
            >
                <Alert severity={snackbar.severity} onClose={() => setSnackbar({ ...snackbar, open: false })}>
                    {snackbar.message}
                </Alert>
            </Snackbar>
        </Box>
    );
};

export default ConductoresPage;
