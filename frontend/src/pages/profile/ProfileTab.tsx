/**
 * ProfileTab — Pestaña de perfil personal
 * Extraído de Perfil.tsx (tab 0, ~185 líneas)
 */

import AccountIcon from '@mui/icons-material/AccountCircle';
import BusinessIcon from '@mui/icons-material/Business';
import CameraIcon from '@mui/icons-material/CameraAlt';
import EmailIcon from '@mui/icons-material/Email';
import PersonIcon from '@mui/icons-material/Person';
import PhoneIcon from '@mui/icons-material/Phone';
import SaveIcon from '@mui/icons-material/Save';
import Alert from '@mui/material/Alert';
import Avatar from '@mui/material/Avatar';
import Badge from '@mui/material/Badge';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import CardHeader from '@mui/material/CardHeader';
import Chip from '@mui/material/Chip';
import Grid from '@mui/material/Grid';
import IconButton from '@mui/material/IconButton';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import React from 'react';

interface EditData {
    name: string;
    email: string;
    phone: string;
    department: string;
    position: string;
}

interface ProfileTabProps {
    user: { name?: string; email?: string; role?: string; organizationId?: string | null } | null;
    isEditing: boolean;
    isSaving: boolean;
    editData: EditData;
    saveError: string | null;
    saveSuccess: string | null;
    onEditDataChange: (data: Partial<EditData>) => void;
    onSave: () => void;
    onEditToggle: () => void;
    onClearSaveError: () => void;
    onClearSaveSuccess: () => void;
    onAvatarClick: () => void;
    getInitials: (name: string) => string;
}

export const ProfileTab: React.FC<ProfileTabProps> = ({
    user, isEditing, isSaving, editData, saveError, saveSuccess,
    onEditDataChange, onSave, onEditToggle, onClearSaveError, onClearSaveSuccess,
    onAvatarClick, getInitials,
}) => (
    <Grid container spacing={3}>
        <Grid item xs={12} md={4}>
            <Card>
                <CardContent sx={{ textAlign: 'center' }}>
                    <Badge
                        overlap="circular"
                        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
                        badgeContent={
                            <IconButton size="small" onClick={onAvatarClick}
                                sx={{ bgcolor: 'primary.main', color: 'white', '&:hover': { bgcolor: 'primary.dark' } }}
                                title="Cambiar foto de perfil">
                                <CameraIcon fontSize="small" />
                            </IconButton>
                        }>
                        <Avatar sx={{ width: 120, height: 120, margin: '0 auto 16px auto', bgcolor: 'primary.main', fontSize: 48, fontWeight: 'bold' }}>
                            {user?.name ? getInitials(user.name) : <PersonIcon sx={{ fontSize: 60 }} />}
                        </Avatar>
                    </Badge>

                    {isEditing ? (
                        <TextField fullWidth variant="outlined" label="Nombre completo" value={editData.name}
                            onChange={(e) => onEditDataChange({ name: e.target.value })} sx={{ mb: 2 }} />
                    ) : (
                        <Typography variant="h5" gutterBottom>{user?.name}</Typography>
                    )}

                    {isEditing ? (
                        <TextField fullWidth variant="outlined" label="Email" value={editData.email}
                            onChange={(e) => onEditDataChange({ email: e.target.value })} sx={{ mb: 2 }} />
                    ) : (
                        <Typography variant="body2" color="text.secondary" sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                            <EmailIcon fontSize="small" /> {user?.email}
                        </Typography>
                    )}

                    <Box sx={{ mt: 2 }}>
                        <Chip label={user?.role} color="primary" variant="filled" sx={{ mr: 1, mb: 1 }} />
                    </Box>

                    <Typography variant="body2" color="text.secondary" sx={{ mt: 1, display: 'flex', alignItems: 'center', gap: 1 }}>
                        <BusinessIcon fontSize="small" /> Organización: {user?.organizationId || 'Sin asignar'}
                    </Typography>
                </CardContent>
            </Card>
        </Grid>

        <Grid item xs={12} md={8}>
            <Card>
                <CardHeader title="Información Personal" />
                <CardContent>
                    {saveError && <Alert severity="error" sx={{ mb: 2 }} onClose={onClearSaveError}>{saveError}</Alert>}
                    {saveSuccess && <Alert severity="success" sx={{ mb: 2 }} onClose={onClearSaveSuccess}>{saveSuccess}</Alert>}

                    <Grid container spacing={3}>
                        <Grid item xs={12} sm={6}>
                            <TextField fullWidth label="Teléfono" value={editData.phone}
                                onChange={(e) => onEditDataChange({ phone: e.target.value })}
                                disabled={!isEditing} variant={isEditing ? "outlined" : "standard"}
                                InputProps={{ startAdornment: <PhoneIcon sx={{ mr: 1, color: 'action.active' }} /> }} />
                        </Grid>
                        <Grid item xs={12} sm={6}>
                            <TextField fullWidth label="Departamento" value={editData.department}
                                onChange={(e) => onEditDataChange({ department: e.target.value })}
                                disabled={!isEditing} variant={isEditing ? "outlined" : "standard"}
                                InputProps={{ startAdornment: <BusinessIcon sx={{ mr: 1, color: 'action.active' }} /> }} />
                        </Grid>
                        <Grid item xs={12}>
                            <TextField fullWidth label="Cargo/Posición" value={editData.position}
                                onChange={(e) => onEditDataChange({ position: e.target.value })}
                                disabled={!isEditing} variant={isEditing ? "outlined" : "standard"}
                                InputProps={{ startAdornment: <AccountIcon sx={{ mr: 1, color: 'action.active' }} /> }} />
                        </Grid>
                    </Grid>

                    {isEditing && (
                        <Box sx={{ mt: 3, display: 'flex', gap: 2 }}>
                            <Button variant="contained" color="primary" onClick={onSave} disabled={isSaving}
                                startIcon={<SaveIcon />} sx={{ flex: 1 }}>
                                {isSaving ? 'Guardando...' : 'Guardar Cambios'}
                            </Button>
                            <Button variant="outlined" color="secondary" onClick={onEditToggle} sx={{ flex: 1 }}>
                                Cancelar
                            </Button>
                        </Box>
                    )}
                </CardContent>
            </Card>
        </Grid>
    </Grid>
);
