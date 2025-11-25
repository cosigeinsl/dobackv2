import {
    Edit as EditIcon,
    ExitToApp as LogoutIcon,
    Person as PersonIcon,
    Save as SaveIcon,
    Lock as LockIcon
} from '@mui/icons-material';
import {
    Avatar,
    Box,
    Button,
    Card,
    CardContent,
    Grid,
    IconButton,
    TextField,
    Typography,
    Alert,
    Collapse
} from '@mui/material';
import { useState } from 'react';
import { SwapHoriz as SwitchRoleIcon } from '@mui/icons-material';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { UserRole } from '../types/auth';
import { t } from "../i18n";
import { logger } from '../utils/logger';
import { authService } from '../services/auth';

const Perfil = () => {
    const { user, logout, switchRole } = useAuth();
    const navigate = useNavigate();
    const [isEditing, setIsEditing] = useState(false);
    const [isSwitchingRole, setIsSwitchingRole] = useState(false);
    const [showChangePassword, setShowChangePassword] = useState(false);
    const [isChangingPassword, setIsChangingPassword] = useState(false);
    const [passwordError, setPasswordError] = useState<string | null>(null);
    const [passwordSuccess, setPasswordSuccess] = useState<string | null>(null);
    const [editData, setEditData] = useState({
        name: user?.name || '',
        email: user?.email || '',
        phone: user?.phone || '',
        department: user?.department || '',
        position: user?.position || ''
    });
    const [passwordData, setPasswordData] = useState({
        currentPassword: '',
        newPassword: '',
        confirmPassword: ''
    });

    const handleLogout = async () => {
        try {
            await logout();
            navigate('/login');
        } catch (error) {
            logger.error('Error al cerrar sesión:', error);
        }
    };

    const handleEditToggle = () => {
        if (isEditing) {
            setEditData({
                name: user?.name || '',
                email: user?.email || '',
                phone: user?.phone || '',
                department: user?.department || '',
                position: user?.position || ''
            });
        }
        setIsEditing(!isEditing);
    };

    const handleSave = async () => {
        try {
            logger.info('Guardando cambios del perfil:', editData);
            setIsEditing(false);
            alert('Perfil actualizado correctamente');
        } catch (error) {
            logger.error('Error al actualizar perfil:', error);
            alert('Error al actualizar el perfil');
        }
    };

    const handleInputChange = (field: string, value: string) => {
        setEditData(prev => ({
            ...prev,
            [field]: value
        }));
    };

    const handleSwitchRole = async () => {
        if (!user?.role || user.role !== 'ADMIN') return;

        const newRole = user.role === 'ADMIN' ? 'MANAGER' : 'ADMIN';

        try {
            setIsSwitchingRole(true);
            logger.info('Cambiando rol temporalmente', { fromRole: user.role, toRole: newRole });

            await switchRole(newRole);

            alert(`Rol cambiado temporalmente a ${newRole}. El cambio será efectivo inmediatamente.`);
            // Recargar la página para que se apliquen los cambios de permisos
            window.location.reload();

        } catch (error) {
            logger.error('Error cambiando rol', error);
            alert('Error al cambiar el rol. Inténtalo de nuevo.');
        } finally {
            setIsSwitchingRole(false);
        }
    };

    const handlePasswordChange = (field: string, value: string) => {
        setPasswordData(prev => ({
            ...prev,
            [field]: value
        }));
        // Limpiar errores al escribir
        if (passwordError) setPasswordError(null);
        if (passwordSuccess) setPasswordSuccess(null);
    };

    const handleChangePassword = async () => {
        // Validaciones
        if (!passwordData.currentPassword || !passwordData.newPassword || !passwordData.confirmPassword) {
            setPasswordError('Todos los campos son obligatorios');
            return;
        }

        if (passwordData.newPassword.length < 6) {
            setPasswordError('La nueva contraseña debe tener al menos 6 caracteres');
            return;
        }

        if (passwordData.newPassword !== passwordData.confirmPassword) {
            setPasswordError('Las contraseñas no coinciden');
            return;
        }

        if (passwordData.currentPassword === passwordData.newPassword) {
            setPasswordError('La nueva contraseña debe ser diferente a la actual');
            return;
        }

        try {
            setIsChangingPassword(true);
            setPasswordError(null);
            setPasswordSuccess(null);

            await authService.changePassword(passwordData.currentPassword, passwordData.newPassword);

            setPasswordSuccess('Contraseña cambiada correctamente');
            setPasswordData({
                currentPassword: '',
                newPassword: '',
                confirmPassword: ''
            });

            // Ocultar el formulario después de 2 segundos
            setTimeout(() => {
                setShowChangePassword(false);
                setPasswordSuccess(null);
            }, 2000);

        } catch (error: any) {
            logger.error('Error cambiando contraseña', error);
            const errorMessage = error?.message || 'Error al cambiar la contraseña. Verifica que la contraseña actual sea correcta.';
            setPasswordError(errorMessage);
        } finally {
            setIsChangingPassword(false);
        }
    };

    return (
        <Box sx={{ minHeight: '100%', overflowX: 'hidden', overflowY: 'auto', p: 2 }}>
            <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 3 }}>
                <Typography variant="h4" gutterBottom>
                    {t('mi_perfil')}
                </Typography>
                <IconButton
                    color="primary"
                    onClick={handleEditToggle}
                    title={isEditing ? "Cancelar edición" : "Editar perfil"}
                >
                    <EditIcon />
                </IconButton>
            </Box>

            <Grid container spacing={3}>
                {/* Información básica */}
                <Grid item xs={12} md={4}>
                    <Card>
                        <CardContent sx={{ textAlign: 'center' }}>
                            <Avatar
                                sx={{
                                    width: 100,
                                    height: 100,
                                    margin: '0 auto 16px auto',
                                    bgcolor: 'primary.main'
                                }}
                            >
                                <PersonIcon sx={{ fontSize: 60 }} />
                            </Avatar>

                            {isEditing ? (
                                <TextField
                                    fullWidth
                                    variant="outlined"
                                    value={editData.name}
                                    onChange={(e) => handleInputChange('name', e.target.value)}
                                    sx={{ mb: 2 }}
                                />
                            ) : (
                                <Typography variant="h5" gutterBottom>
                                    {user?.name}
                                </Typography>
                            )}

                            {isEditing ? (
                                <TextField
                                    fullWidth
                                    variant="outlined"
                                    value={editData.email}
                                    onChange={(e) => handleInputChange('email', e.target.value)}
                                    sx={{ mb: 2 }}
                                />
                            ) : (
                                <Typography variant="body2" color="text.secondary" gutterBottom>
                                    {user?.email}
                                </Typography>
                            )}

                            <Box sx={{ mt: 1 }}>
                                <Typography
                                    variant="body2"
                                    sx={{
                                        bgcolor: 'primary.main',
                                        color: 'white',
                                        py: 0.5,
                                        px: 2,
                                        borderRadius: 1,
                                        display: 'inline-block',
                                        mr: 1
                                    }}
                                >
                                    {user?.role}
                                </Typography>
                                {user?.tempRole && (
                                    <Typography
                                        variant="caption"
                                        sx={{
                                            bgcolor: 'warning.main',
                                            color: 'white',
                                            py: 0.25,
                                            px: 1,
                                            borderRadius: 0.5,
                                            display: 'inline-block',
                                            fontSize: '0.7rem'
                                        }}
                                    >
                                        TEMPORAL
                                    </Typography>
                                )}
                            </Box>
                        </CardContent>
                    </Card>
                </Grid>

                {/* Información adicional editable */}
                <Grid item xs={12} md={8}>
                    <Card>
                        <CardContent>
                            <Typography variant="h6" gutterBottom>
                                Información Adicional
                            </Typography>

                            <Grid container spacing={2}>
                                <Grid item xs={12} sm={6}>
                                    <TextField
                                        fullWidth
                                        label="Teléfono"
                                        value={editData.phone}
                                        onChange={(e) => handleInputChange('phone', e.target.value)}
                                        disabled={!isEditing}
                                        variant={isEditing ? "outlined" : "standard"}
                                    />
                                </Grid>

                                <Grid item xs={12} sm={6}>
                                    <TextField
                                        fullWidth
                                        label="Departamento"
                                        value={editData.department}
                                        onChange={(e) => handleInputChange('department', e.target.value)}
                                        disabled={!isEditing}
                                        variant={isEditing ? "outlined" : "standard"}
                                    />
                                </Grid>

                                <Grid item xs={12}>
                                    <TextField
                                        fullWidth
                                        label="Cargo/Posición"
                                        value={editData.position}
                                        onChange={(e) => handleInputChange('position', e.target.value)}
                                        disabled={!isEditing}
                                        variant={isEditing ? "outlined" : "standard"}
                                    />
                                </Grid>
                            </Grid>
                        </CardContent>
                    </Card>
                </Grid>

                {/* Cambio de contraseña */}
                <Grid item xs={12}>
                    <Card>
                        <CardContent>
                            <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 2 }}>
                                <Typography variant="h6" gutterBottom>
                                    Cambiar Contraseña
                                </Typography>
                                <Button
                                    variant="outlined"
                                    size="small"
                                    onClick={() => {
                                        setShowChangePassword(!showChangePassword);
                                        setPasswordError(null);
                                        setPasswordSuccess(null);
                                        setPasswordData({
                                            currentPassword: '',
                                            newPassword: '',
                                            confirmPassword: ''
                                        });
                                    }}
                                    startIcon={<LockIcon />}
                                >
                                    {showChangePassword ? 'Ocultar' : 'Cambiar Contraseña'}
                                </Button>
                            </Box>

                            <Collapse in={showChangePassword}>
                                <Box sx={{ mt: 2 }}>
                                    {passwordError && (
                                        <Alert severity="error" sx={{ mb: 2 }} onClose={() => setPasswordError(null)}>
                                            {passwordError}
                                        </Alert>
                                    )}
                                    {passwordSuccess && (
                                        <Alert severity="success" sx={{ mb: 2 }} onClose={() => setPasswordSuccess(null)}>
                                            {passwordSuccess}
                                        </Alert>
                                    )}

                                    <Grid container spacing={2}>
                                        <Grid item xs={12}>
                                            <TextField
                                                fullWidth
                                                type="password"
                                                label="Contraseña Actual"
                                                value={passwordData.currentPassword}
                                                onChange={(e) => handlePasswordChange('currentPassword', e.target.value)}
                                                variant="outlined"
                                                disabled={isChangingPassword}
                                            />
                                        </Grid>
                                        <Grid item xs={12} sm={6}>
                                            <TextField
                                                fullWidth
                                                type="password"
                                                label="Nueva Contraseña"
                                                value={passwordData.newPassword}
                                                onChange={(e) => handlePasswordChange('newPassword', e.target.value)}
                                                variant="outlined"
                                                disabled={isChangingPassword}
                                                helperText="Mínimo 6 caracteres"
                                            />
                                        </Grid>
                                        <Grid item xs={12} sm={6}>
                                            <TextField
                                                fullWidth
                                                type="password"
                                                label="Confirmar Nueva Contraseña"
                                                value={passwordData.confirmPassword}
                                                onChange={(e) => handlePasswordChange('confirmPassword', e.target.value)}
                                                variant="outlined"
                                                disabled={isChangingPassword}
                                            />
                                        </Grid>
                                        <Grid item xs={12}>
                                            <Button
                                                fullWidth
                                                variant="contained"
                                                color="primary"
                                                onClick={handleChangePassword}
                                                disabled={isChangingPassword}
                                                startIcon={<LockIcon />}
                                            >
                                                {isChangingPassword ? 'Cambiando...' : 'Cambiar Contraseña'}
                                            </Button>
                                        </Grid>
                                    </Grid>
                                </Box>
                            </Collapse>
                        </CardContent>
                    </Card>
                </Grid>

                {/* Acciones */}
                <Grid item xs={12}>
                    <Card>
                        <CardContent>
                            <Typography variant="h6" gutterBottom>
                                {t('acciones_5')}
                            </Typography>

                            <Grid container spacing={2}>
                                {isEditing ? (
                                    <>
                                        <Grid item xs={12} sm={4}>
                                            <Button
                                                fullWidth
                                                variant="contained"
                                                color="primary"
                                                onClick={handleSave}
                                                startIcon={<SaveIcon />}
                                            >
                                                Guardar Cambios
                                            </Button>
                                        </Grid>
                                        <Grid item xs={12} sm={4}>
                                            <Button
                                                fullWidth
                                                variant="outlined"
                                                color="secondary"
                                                onClick={handleEditToggle}
                                            >
                                                Cancelar
                                            </Button>
                                        </Grid>
                                    </>
                                ) : (
                                    <Grid item xs={12} sm={6}>
                                        <Button
                                            fullWidth
                                            variant="outlined"
                                            color="primary"
                                            onClick={handleEditToggle}
                                            startIcon={<EditIcon />}
                                        >
                                            {t('editar_perfil')}
                                        </Button>
                                    </Grid>
                                )}

                                {/* Botón de cambio de rol (solo para admins) */}
                                {user?.role === 'ADMIN' && (
                                    <Grid item xs={12} sm={isEditing ? 4 : 4}>
                                        <Button
                                            fullWidth
                                            variant="outlined"
                                            color="secondary"
                                            onClick={handleSwitchRole}
                                            disabled={isSwitchingRole}
                                            startIcon={<SwitchRoleIcon />}
                                        >
                                            {isSwitchingRole
                                                ? 'Cambiando...'
                                                : `Cambiar a ${user.role === 'ADMIN' ? 'MANAGER' : 'ADMIN'}`
                                            }
                                        </Button>
                                    </Grid>
                                )}

                                <Grid item xs={12} sm={user?.role === 'ADMIN' ? (isEditing ? 4 : 4) : (isEditing ? 4 : 6)}>
                                    <Button
                                        fullWidth
                                        variant="outlined"
                                        color="error"
                                        onClick={handleLogout}
                                        startIcon={<LogoutIcon />}
                                    >
                                        {t('cerrar_sesion_4')}
                                    </Button>
                                </Grid>
                            </Grid>
                        </CardContent>
                    </Card>
                </Grid>
            </Grid>
        </Box>
    );
};

export default Perfil; 