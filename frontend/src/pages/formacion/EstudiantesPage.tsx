/**
 * EstudiantesPage - Gestión de Estudiantes/Conductores
 * 
 * Página completa para:
 * - Listar estudiantes con filtros
 * - CRUD de estudiantes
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
import { CreateStudentData, Student, StudentBadge, StudentProgress, studentsService, UpdateStudentData } from '../../services/students';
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

export const EstudiantesPage: React.FC = () => {
    const { user } = useAuth();
    const isAdmin = user?.role === 'ADMIN';

    // Estados principales
    const [students, setStudents] = useState<Student[]>([]);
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
    const [editingStudent, setEditingStudent] = useState<Student | null>(null);
    const [detailDialogOpen, setDetailDialogOpen] = useState(false);
    const [selectedStudent, setSelectedStudent] = useState<Student | null>(null);
    const [studentProgress, setStudentProgress] = useState<StudentProgress | null>(null);
    const [studentBadges, setStudentBadges] = useState<StudentBadge[]>([]);
    const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
    const [studentToDelete, setStudentToDelete] = useState<Student | null>(null);
    const [certificateDialogOpen, setCertificateDialogOpen] = useState(false);
    const [studentForCertificate, setStudentForCertificate] = useState<Student | null>(null);
    const [progressForCertificate, setProgressForCertificate] = useState<StudentProgress | null>(null);

    // Estados del formulario
    const [formData, setFormData] = useState<CreateStudentData & { status?: string; level?: string }>({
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

    // Cargar estudiantes
    const loadStudents = useCallback(async () => {
        setLoading(true);
        setError(null);

        try {
            const result = await studentsService.list({
                status: statusFilter || undefined,
                level: levelFilter || undefined,
                search: searchQuery || undefined,
                limit: rowsPerPage,
                offset: page * rowsPerPage
            });

            setStudents(result.students);
            setTotal(result.total);
            logger.info('📋 Estudiantes cargados:', { count: result.students.length, total: result.total });
        } catch (err: any) {
            logger.error('❌ Error cargando estudiantes:', err);
            setError(err.message || 'Error al cargar estudiantes');
        } finally {
            setLoading(false);
        }
    }, [statusFilter, levelFilter, searchQuery, page, rowsPerPage]);

    // Cargar estadísticas
    const loadStats = useCallback(async () => {
        try {
            const statsData = await studentsService.getStats();
            setStats(statsData);
        } catch (err: any) {
            logger.warn('⚠️ No se pudieron cargar estadísticas:', err);
        }
    }, []);

    useEffect(() => {
        loadStudents();
        loadStats();
    }, [loadStudents, loadStats]);

    // Handlers del formulario
    const handleNewStudent = () => {
        setEditingStudent(null);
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

    const handleEditStudent = (student: Student) => {
        setEditingStudent(student);
        setFormData({
            name: student.name,
            email: student.email || '',
            phone: student.phone || '',
            dni: student.dni || '',
            licenseType: student.licenseType || '',
            licenseNumber: student.licenseNumber || '',
            notes: student.notes || '',
            status: student.status,
            level: student.level
        });
        setEditDialogOpen(true);
    };

    const handleSaveStudent = async () => {
        if (!formData.name.trim()) {
            setSnackbar({ open: true, message: 'El nombre es obligatorio', severity: 'error' });
            return;
        }

        setSaving(true);
        try {
            if (editingStudent) {
                // Actualizar
                await studentsService.update(editingStudent.id, formData as UpdateStudentData);
                setSnackbar({ open: true, message: 'Estudiante actualizado correctamente', severity: 'success' });
            } else {
                // Crear
                await studentsService.create(formData);
                setSnackbar({ open: true, message: 'Estudiante creado correctamente', severity: 'success' });
            }
            setEditDialogOpen(false);
            loadStudents();
        } catch (err: any) {
            setSnackbar({ open: true, message: err.message || 'Error al guardar', severity: 'error' });
        } finally {
            setSaving(false);
        }
    };

    // Ver detalle del estudiante
    const handleViewStudent = async (student: Student) => {
        setSelectedStudent(student);
        setDetailDialogOpen(true);

        try {
            const [progress, badges] = await Promise.all([
                studentsService.getProgress(student.id),
                studentsService.getBadges(student.id)
            ]);
            setStudentProgress(progress);
            setStudentBadges(badges);
        } catch (err) {
            logger.warn('⚠️ Error cargando detalles del estudiante');
        }
    };

    // Eliminar estudiante
    const handleDeleteClick = (student: Student) => {
        setStudentToDelete(student);
        setDeleteDialogOpen(true);
    };

    const handleConfirmDelete = async () => {
        if (!studentToDelete) return;

        setDeleting(true);
        try {
            await studentsService.delete(studentToDelete.id);
            setSnackbar({ open: true, message: 'Estudiante eliminado correctamente', severity: 'success' });
            setDeleteDialogOpen(false);
            setStudentToDelete(null);
            loadStudents();
        } catch (err: any) {
            setSnackbar({ open: true, message: err.message || 'Error al eliminar', severity: 'error' });
        } finally {
            setDeleting(false);
        }
    };

    // Generar certificado
    const handleGenerateCertificate = async (student: Student) => {
        setStudentForCertificate(student);

        try {
            const progress = await studentsService.getProgress(student.id);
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
                        Gestión de Estudiantes
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                        {total} estudiantes registrados en el sistema
                    </Typography>
                </Box>
                <Box sx={{ display: 'flex', gap: 1 }}>
                    <Tooltip title="Refrescar">
                        <IconButton onClick={loadStudents} disabled={loading}>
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
                            onClick={handleNewStudent}
                        >
                            Nuevo Estudiante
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
                                <Button variant="contained" onClick={loadStudents} disabled={loading}>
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

            {/* Tabla de estudiantes */}
            <Paper elevation={1} sx={{ border: '1px solid', borderColor: 'divider' }}>
                <TableContainer>
                    <Table>
                        <TableHead>
                            <TableRow sx={{ bgcolor: 'background.default' }}>
                                <TableCell>Estudiante</TableCell>
                                <TableCell>Contacto</TableCell>
                                <TableCell align="center">Nivel</TableCell>
                                <TableCell align="center">Estado</TableCell>
                                <TableCell align="center">Licencia</TableCell>
                                <TableCell align="right">Acciones</TableCell>
                            </TableRow>
                        </TableHead>
                        <TableBody>
                            {loading && students.length === 0 ? (
                                <TableRow>
                                    <TableCell colSpan={6} sx={{ textAlign: 'center', py: 4 }}>
                                        <CircularProgress />
                                    </TableCell>
                                </TableRow>
                            ) : students.length === 0 ? (
                                <TableRow>
                                    <TableCell colSpan={6} sx={{ textAlign: 'center', py: 4 }}>
                                        <Typography color="text.secondary">
                                            No hay estudiantes registrados
                                        </Typography>
                                    </TableCell>
                                </TableRow>
                            ) : (
                                students.map((student) => {
                                    const level = levelConfig[student.level];
                                    const status = statusConfig[student.status];
                                    return (
                                        <TableRow key={student.id} hover>
                                            <TableCell>
                                                <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                                                    <Avatar sx={{ bgcolor: level.color }}>
                                                        {student.name.charAt(0).toUpperCase()}
                                                    </Avatar>
                                                    <Box>
                                                        <Typography variant="body2" fontWeight="medium">
                                                            {student.name}
                                                        </Typography>
                                                        <Typography variant="caption" color="text.secondary">
                                                            {student.dni || 'Sin DNI'}
                                                        </Typography>
                                                    </Box>
                                                </Box>
                                            </TableCell>
                                            <TableCell>
                                                <Typography variant="body2">{student.email || '-'}</Typography>
                                                <Typography variant="caption" color="text.secondary">
                                                    {student.phone || '-'}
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
                                                    {student.licenseType || '-'}
                                                </Typography>
                                            </TableCell>
                                            <TableCell align="right">
                                                <Tooltip title="Ver detalle">
                                                    <IconButton size="small" onClick={() => handleViewStudent(student)}>
                                                        <ViewIcon />
                                                    </IconButton>
                                                </Tooltip>
                                                {isAdmin && (
                                                    <>
                                                        <Tooltip title="Generar certificado">
                                                            <IconButton
                                                                size="small"
                                                                color="warning"
                                                                onClick={() => handleGenerateCertificate(student)}
                                                            >
                                                                <CertificateIcon />
                                                            </IconButton>
                                                        </Tooltip>
                                                        <Tooltip title="Editar">
                                                            <IconButton size="small" onClick={() => handleEditStudent(student)}>
                                                                <EditIcon />
                                                            </IconButton>
                                                        </Tooltip>
                                                        <Tooltip title="Eliminar">
                                                            <IconButton size="small" color="error" onClick={() => handleDeleteClick(student)}>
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
                    {editingStudent ? <EditIcon color="primary" /> : <PersonAddIcon color="primary" />}
                    {editingStudent ? 'Editar Estudiante' : 'Nuevo Estudiante'}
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
                        {editingStudent && (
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
                        onClick={handleSaveStudent}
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
                        {selectedStudent && (
                            <>
                                <Avatar sx={{ bgcolor: levelConfig[selectedStudent.level].color, width: 48, height: 48 }}>
                                    {selectedStudent.name.charAt(0).toUpperCase()}
                                </Avatar>
                                <Box>
                                    <Typography variant="h6">{selectedStudent.name}</Typography>
                                    <Chip
                                        label={`${levelConfig[selectedStudent.level].icon} ${levelConfig[selectedStudent.level].label}`}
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
                    {selectedStudent && (
                        <Grid container spacing={3}>
                            {/* Progreso */}
                            <Grid item xs={12} md={6}>
                                <Typography variant="subtitle2" fontWeight="bold" gutterBottom sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                                    <TrendingUpIcon fontSize="small" color="primary" />
                                    Progreso
                                </Typography>
                                <Paper elevation={1} sx={{ p: 2 }}>
                                    {studentProgress ? (
                                        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                                            <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                                                <Typography variant="body2" color="text.secondary">Sesiones</Typography>
                                                <Typography variant="body2" fontWeight="bold">{studentProgress.totalSessions}</Typography>
                                            </Box>
                                            <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                                                <Typography variant="body2" color="text.secondary">Horas totales</Typography>
                                                <Typography variant="body2" fontWeight="bold">
                                                    {studentProgress.totalHours ? studentProgress.totalHours.toFixed(1) : '0.0'} h
                                                </Typography>
                                            </Box>
                                            <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                                                <Typography variant="body2" color="text.secondary">Kilómetros</Typography>
                                                <Typography variant="body2" fontWeight="bold">
                                                    {studentProgress.totalKm ? studentProgress.totalKm.toFixed(1) : '0.0'} km
                                                </Typography>
                                            </Box>
                                            <Divider />
                                            <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                                                <Typography variant="body2" color="text.secondary">Puntuación media</Typography>
                                                <Typography variant="body2" fontWeight="bold" color="primary">
                                                    {studentProgress.averageScore?.toFixed(1) || '-'}
                                                </Typography>
                                            </Box>
                                            <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                                                <Typography variant="body2" color="text.secondary">Aprobadas / No aprobadas</Typography>
                                                <Typography variant="body2">
                                                    <span style={{ color: '#22c55e', fontWeight: 'bold' }}>{studentProgress.approvedSessions}</span>
                                                    {' / '}
                                                    <span style={{ color: '#ef4444', fontWeight: 'bold' }}>{studentProgress.failedSessions}</span>
                                                </Typography>
                                            </Box>
                                            <Divider />
                                            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                                <Typography variant="body2" color="text.secondary">Puntos XP</Typography>
                                                <Chip
                                                    icon={<TrophyIcon />}
                                                    label={`${studentProgress.xpPoints} XP`}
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
                                    Logros ({studentBadges.length})
                                </Typography>
                                <Paper elevation={1} sx={{ p: 2, maxHeight: 300, overflow: 'auto' }}>
                                    {studentBadges.length > 0 ? (
                                        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                                            {studentBadges.map((badge) => (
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
                                            <Typography variant="body2">{selectedStudent.email || '-'}</Typography>
                                        </Grid>
                                        <Grid item xs={6} md={3}>
                                            <Typography variant="caption" color="text.secondary">Teléfono</Typography>
                                            <Typography variant="body2">{selectedStudent.phone || '-'}</Typography>
                                        </Grid>
                                        <Grid item xs={6} md={3}>
                                            <Typography variant="caption" color="text.secondary">DNI</Typography>
                                            <Typography variant="body2">{selectedStudent.dni || '-'}</Typography>
                                        </Grid>
                                        <Grid item xs={6} md={3}>
                                            <Typography variant="caption" color="text.secondary">Licencia</Typography>
                                            <Typography variant="body2">
                                                {selectedStudent.licenseType || '-'} {selectedStudent.licenseNumber ? `(${selectedStudent.licenseNumber})` : ''}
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
                    Eliminar Estudiante
                </DialogTitle>
                <DialogContent>
                    <Alert severity="warning" sx={{ mb: 2 }}>
                        Esta acción no se puede deshacer.
                    </Alert>
                    {studentToDelete && (
                        <Typography>
                            ¿Estás seguro de eliminar a <strong>{studentToDelete.name}</strong>?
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
                    setStudentForCertificate(null);
                    setProgressForCertificate(null);
                }}
                student={studentForCertificate}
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

export default EstudiantesPage;
