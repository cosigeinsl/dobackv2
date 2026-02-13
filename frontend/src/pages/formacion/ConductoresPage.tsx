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

export const ConductoresPage: React.FC = () => {
    const { user } = useAuth();
    const { anonymize } = useAppMode();
    const isAdmin = user?.role === 'ADMIN';

    // Estados principales
    const [conductores, setConductores] = useState<Conductor[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [stats, setStats] = useState<any>(null);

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
        } catch (err: any) {
            logger.error('❌ Error cargando conductores:', err);
            setError(err.message || 'Error al cargar conductores');
        } finally {
            setLoading(false);
        }
    }, [statusFilter, levelFilter, searchQuery, page, rowsPerPage]);

    // Cargar estadísticas
    const loadStats = useCallback(async () => {
        try {
            const statsData = await conductoresService.getStats();
            setStats(statsData);
        } catch (err: any) {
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
        } catch (err: any) {
            setSnackbar({ open: true, message: err.message || 'Error al guardar', severity: 'error' });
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
        } catch (err: any) {
            setSnackbar({ open: true, message: err.message || 'Error al eliminar', severity: 'error' });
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

    return (
        <Box sx={{ p: 3, height: '100%', overflow: 'auto', bgcolor: 'background.default' }}>
            {/* Header */}
            <Box sx={{ mb: 3, display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <Box>
                    <Typography variant="h5" fontWeight="bold" gutterBottom sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                        <SchoolIcon color="primary" />
                        Gestión de Conductores
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                        {total} conductores registrados en el sistema
                    </Typography>
                </Box>
                <Box sx={{ display: 'flex', gap: 1 }}>
                    <Tooltip title="Refrescar">
                        <IconButton onClick={loadConductores} disabled={loading}>
                            <RefreshIcon />
                        </IconButton>
                    </Tooltip>
                    <Button
                        variant="outlined"
                        startIcon={<FilterIcon />}
                        onClick={() => setShowFilters(!showFilters)}
                    >
                        Filtros
                    </Button>
                    {isAdmin && (
                        <Button
                            variant="contained"
                            startIcon={<PersonAddIcon />}
                            onClick={handleNewConductor}
                        >
                            Nuevo Conductor
                        </Button>
                    )}
                </Box>
            </Box>

            {error && (
                <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError(null)}>
                    {error}
                </Alert>
            )}

            {/* Estadísticas */}
            {stats && (
                <Grid container spacing={2} sx={{ mb: 3 }}>
                    <Grid item xs={6} md={2.4}>
                        <Card elevation={1}>
                            <CardContent sx={{ textAlign: 'center', py: 2 }}>
                                <Typography variant="h4" fontWeight="bold" color="primary">
                                    {stats.total || 0}
                                </Typography>
                                <Typography variant="caption" color="text.secondary">Total</Typography>
                            </CardContent>
                        </Card>
                    </Grid>
                    <Grid item xs={6} md={2.4}>
                        <Card elevation={1} sx={{ bgcolor: '#22c55e15' }}>
                            <CardContent sx={{ textAlign: 'center', py: 2 }}>
                                <Typography variant="h4" fontWeight="bold" sx={{ color: '#22c55e' }}>
                                    {stats.activos || 0}
                                </Typography>
                                <Typography variant="caption" color="text.secondary">Activos</Typography>
                            </CardContent>
                        </Card>
                    </Grid>
                    <Grid item xs={6} md={2.4}>
                        <Card elevation={1} sx={{ bgcolor: '#3b82f615' }}>
                            <CardContent sx={{ textAlign: 'center', py: 2 }}>
                                <Typography variant="h4" fontWeight="bold" sx={{ color: '#3b82f6' }}>
                                    {stats.graduados || 0}
                                </Typography>
                                <Typography variant="caption" color="text.secondary">Graduados</Typography>
                            </CardContent>
                        </Card>
                    </Grid>
                    <Grid item xs={6} md={2.4}>
                        <Card elevation={1} sx={{ bgcolor: '#9e9e9e15' }}>
                            <CardContent sx={{ textAlign: 'center', py: 2 }}>
                                <Typography variant="h4" fontWeight="bold" color="text.secondary">
                                    {stats.novatos || 0}
                                </Typography>
                                <Typography variant="caption" color="text.secondary">Novatos</Typography>
                            </CardContent>
                        </Card>
                    </Grid>
                    <Grid item xs={6} md={2.4}>
                        <Card elevation={1} sx={{ bgcolor: '#ff980015' }}>
                            <CardContent sx={{ textAlign: 'center', py: 2 }}>
                                <Typography variant="h4" fontWeight="bold" sx={{ color: '#ff9800' }}>
                                    {stats.avanzados || 0}
                                </Typography>
                                <Typography variant="caption" color="text.secondary">Avanzados+</Typography>
                            </CardContent>
                        </Card>
                    </Grid>
                </Grid>
            )}

            {/* Filtros */}
            <Collapse in={showFilters}>
                <Paper elevation={1} sx={{ p: 2, mb: 2, border: '1px solid', borderColor: 'divider' }}>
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
                                <Button variant="contained" onClick={loadConductores} disabled={loading}>
                                    Aplicar
                                </Button>
                                <Button variant="outlined" onClick={clearFilters}>
                                    Limpiar
                                </Button>
                            </Box>
                        </Grid>
                    </Grid>
                </Paper>
            </Collapse>

            {/* Tabla de conductores */}
            <Paper elevation={1} sx={{ border: '1px solid', borderColor: 'divider' }}>
                <TableContainer>
                    <Table>
                        <TableHead>
                            <TableRow sx={{ bgcolor: 'background.default' }}>
                                <TableCell>Conductor</TableCell>
                                <TableCell>Contacto</TableCell>
                                <TableCell align="center">Nivel</TableCell>
                                <TableCell align="center">Estado</TableCell>
                                <TableCell align="center">Licencia</TableCell>
                                <TableCell align="right">Acciones</TableCell>
                            </TableRow>
                        </TableHead>
                        <TableBody>
                            {loading && conductores.length === 0 ? (
                                <TableRow>
                                    <TableCell colSpan={6} sx={{ textAlign: 'center', py: 4 }}>
                                        <CircularProgress />
                                    </TableCell>
                                </TableRow>
                            ) : conductores.length === 0 ? (
                                <TableRow>
                                    <TableCell colSpan={6} sx={{ textAlign: 'center', py: 4 }}>
                                        <Typography color="text.secondary">
                                            No hay conductores registrados
                                        </Typography>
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
                                                    <Avatar sx={{ bgcolor: level.color }}>
                                                        {displayName.charAt(0).toUpperCase()}
                                                    </Avatar>
                                                    <Box>
                                                        <Typography variant="body2" fontWeight="medium">
                                                            {displayName}
                                                        </Typography>
                                                        <Typography variant="caption" color="text.secondary">
                                                            {conductor.dni || 'Sin DNI'}
                                                        </Typography>
                                                    </Box>
                                                </Box>
                                            </TableCell>
                                            <TableCell>
                                                <Typography variant="body2">{conductor.email || '-'}</Typography>
                                                <Typography variant="caption" color="text.secondary">
                                                    {conductor.phone || '-'}
                                                </Typography>
                                            </TableCell>
                                            <TableCell align="center">
                                                <Chip
                                                    label={`${level.icon} ${level.label}`}
                                                    size="small"
                                                    sx={{
                                                        bgcolor: `${level.color}20`,
                                                        color: level.color,
                                                        fontWeight: 'medium'
                                                    }}
                                                />
                                            </TableCell>
                                            <TableCell align="center">
                                                <Chip
                                                    label={status.label}
                                                    size="small"
                                                    sx={{
                                                        bgcolor: `${status.color}15`,
                                                        color: status.color
                                                    }}
                                                />
                                            </TableCell>
                                            <TableCell align="center">
                                                <Typography variant="body2">
                                                    {conductor.licenseType || '-'}
                                                </Typography>
                                            </TableCell>
                                            <TableCell align="right">
                                                <Tooltip title="Ver detalle">
                                                    <IconButton size="small" onClick={() => handleViewConductor(conductor)}>
                                                        <ViewIcon />
                                                    </IconButton>
                                                </Tooltip>
                                                {isAdmin && (
                                                    <>
                                                        <Tooltip title="Generar certificado">
                                                            <IconButton
                                                                size="small"
                                                                color="warning"
                                                                onClick={() => handleGenerateCertificate(conductor)}
                                                            >
                                                                <CertificateIcon />
                                                            </IconButton>
                                                        </Tooltip>
                                                        <Tooltip title="Editar">
                                                            <IconButton size="small" onClick={() => handleEditConductor(conductor)}>
                                                                <EditIcon />
                                                            </IconButton>
                                                        </Tooltip>
                                                        <Tooltip title="Eliminar">
                                                            <IconButton size="small" color="error" onClick={() => handleDeleteClick(conductor)}>
                                                                <DeleteIcon />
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
                    onRowsPerPageChange={(e) => {
                        setRowsPerPage(parseInt(e.target.value, 10));
                        setPage(0);
                    }}
                    labelRowsPerPage="Filas:"
                    labelDisplayedRows={({ from, to, count }) => `${from}-${to} de ${count}`}
                />
            </Paper>

            {/* Diálogo de Crear/Editar */}
            <Dialog open={editDialogOpen} onClose={() => !saving && setEditDialogOpen(false)} maxWidth="sm" fullWidth>
                <DialogTitle sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                    {editingConductor ? <EditIcon color="primary" /> : <PersonAddIcon color="primary" />}
                    {editingConductor ? 'Editar Conductor' : 'Nuevo Conductor'}
                </DialogTitle>
                <DialogContent>
                    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, mt: 1 }}>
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
                <DialogActions sx={{ px: 3, pb: 2 }}>
                    <Button onClick={() => setEditDialogOpen(false)} disabled={saving}>
                        Cancelar
                    </Button>
                    <Button
                        onClick={handleSaveConductor}
                        variant="contained"
                        disabled={saving || !formData.name.trim()}
                        startIcon={saving ? <CircularProgress size={20} /> : <SaveIcon />}
                    >
                        {saving ? 'Guardando...' : 'Guardar'}
                    </Button>
                </DialogActions>
            </Dialog>

            {/* Diálogo de Detalle */}
            <Dialog open={detailDialogOpen} onClose={() => setDetailDialogOpen(false)} maxWidth="md" fullWidth>
                <DialogTitle sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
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
                    <IconButton onClick={() => setDetailDialogOpen(false)}>
                        <CloseIcon />
                    </IconButton>
                </DialogTitle>
                <DialogContent dividers>
                    {selectedConductor && (
                        <Grid container spacing={3}>
                            {/* Progreso */}
                            <Grid item xs={12} md={6}>
                                <Typography variant="subtitle2" fontWeight="bold" gutterBottom sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                                    <TrendingUpIcon fontSize="small" color="primary" />
                                    Progreso
                                </Typography>
                                <Paper elevation={1} sx={{ p: 2 }}>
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
                                <Paper elevation={1} sx={{ p: 2, maxHeight: 300, overflow: 'auto' }}>
                                    {conductorBadges.length > 0 ? (
                                        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                                            {conductorBadges.map((badge) => (
                                                <Box
                                                    key={badge.id}
                                                    sx={{
                                                        display: 'flex',
                                                        alignItems: 'center',
                                                        gap: 2,
                                                        p: 1,
                                                        bgcolor: 'background.default',
                                                        borderRadius: 1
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
                                <Paper elevation={1} sx={{ p: 2 }}>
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
            <Dialog open={deleteDialogOpen} onClose={() => !deleting && setDeleteDialogOpen(false)}>
                <DialogTitle sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                    <DeleteIcon color="error" />
                    Eliminar Conductor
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
                    <Button onClick={() => setDeleteDialogOpen(false)} disabled={deleting}>
                        Cancelar
                    </Button>
                    <Button
                        onClick={handleConfirmDelete}
                        variant="contained"
                        color="error"
                        disabled={deleting}
                        startIcon={deleting ? <CircularProgress size={20} /> : <DeleteIcon />}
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
