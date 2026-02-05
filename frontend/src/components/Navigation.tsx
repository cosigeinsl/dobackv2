import {
    ManageAccounts as AccountIcon,
    AdminPanelSettings as AdminIcon,
    Psychology as AIIcon,
    AutoAwesome as AutoIngestionIcon,
    Notifications as BellIcon,
    CloudUpload as CloudUploadIcon,
    Dashboard as DashboardIcon,
    LocationOn as GeofenceIcon,
    MenuBook as KnowledgeIcon,
    LocalFireDepartment as LogoIcon,
    Logout as LogoutIcon,
    Settings as ManagementIcon,
    Build as OperationsIcon,
    Person as ProfileIcon,
    Assignment as ReportIcon,
    School as FormacionIcon,
    ShowChart as StabilityIcon,
    Memory as TelemetryIcon,
    Assessment as AssessmentIcon,
    History as HistoryIcon,
    Email as EmailIcon,
    MonitorHeart as ObservabilityIcon
} from '@mui/icons-material';
import {
    AppBar,
    Avatar,
    Box,
    Drawer,
    IconButton,
    List,
    ListItem,
    ListItemButton,
    ListItemIcon,
    ListItemText,
    Menu,
    MenuItem,
    Tab,
    Tabs,
    Toolbar,
    Tooltip,
    Typography,
    useTheme
} from '@mui/material';
import React, { ReactElement, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { usePermissions } from '../hooks/usePermissions';
import { t } from "../i18n";
import { UserRole } from '../types/auth';
import { Permission } from '../types/permissions';

// ✅ Definición mejorada de ítems de navegación con permisos granulares
interface NavItem {
    text: string;
    path: string;
    icon: ReactElement;
    allowedRoles?: UserRole[];  // ⭐ Roles permitidos (si no se especifica, todos)
    requiredPermission?: Permission;  // ⭐ Permiso específico requerido
}

interface NavigationProps {
    isMobile: boolean;
    isOpen: boolean;
    onToggle: () => void;
}

// Componente de Navegación principal
const Navigation: React.FC<NavigationProps> = ({ isMobile, isOpen, onToggle }) => {
    const location = useLocation();
    const navigate = useNavigate();
    const { user, logout } = useAuth();
    const { hasPermission } = usePermissions();
    const [userMenuAnchor, setUserMenuAnchor] = useState<null | HTMLElement>(null);
    const theme = useTheme();


    // Manejo del menú de usuario
    const handleUserMenuOpen = (event: React.MouseEvent<HTMLElement>) => {
        setUserMenuAnchor(event.currentTarget);
    };

    const handleUserMenuClose = () => {
        setUserMenuAnchor(null);
    };

    const handleLogout = () => {
        handleUserMenuClose();
        logout();
        navigate('/login');
    };

    // ✅ Array mejorado con permisos granulares - Estructura V3 DobackSoft
    const navItems: NavItem[] = useMemo(() => [
        {
            text: 'Panel de Control',
            path: '/dashboard',
            icon: <DashboardIcon fontSize="small" />,
            // ✅ TODOS pueden acceder al dashboard (pero verán contenido diferente)
            allowedRoles: [UserRole.ADMIN, UserRole.MANAGER, UserRole.OPERATOR, UserRole.VIEWER],
        },
        {
            text: 'Estabilidad',
            path: '/stability',
            icon: <StabilityIcon fontSize="small" />,
            // ✅ SOLO ADMIN
            allowedRoles: [UserRole.ADMIN],
            requiredPermission: Permission.STABILITY_VIEW,
        },
        {
            text: 'Telemetría',
            path: '/telemetry',
            icon: <TelemetryIcon fontSize="small" />,
            // ✅ SOLO ADMIN
            allowedRoles: [UserRole.ADMIN],
            requiredPermission: Permission.TELEMETRY_VIEW,
        },
        {
            text: 'Inteligencia Artificial',
            path: '/ai',
            icon: <AIIcon fontSize="small" />,
            // ✅ SOLO ADMIN
            allowedRoles: [UserRole.ADMIN],
            requiredPermission: Permission.AI_VIEW,
        },
        {
            text: 'Geofences',
            path: '/geofences',
            icon: <GeofenceIcon fontSize="small" />,
            // ✅ SOLO ADMIN
            allowedRoles: [UserRole.ADMIN],
            requiredPermission: Permission.GEOFENCES_VIEW,
        },
        {
            text: 'Subir Archivos',
            path: '/upload',
            icon: <CloudUploadIcon fontSize="small" />,
            // ✅ SOLO ADMIN
            allowedRoles: [UserRole.ADMIN],
            requiredPermission: Permission.SESSIONS_UPLOAD,
        },
        {
            text: 'Ingesta Automática',
            path: '/ingestion',
            icon: <AssessmentIcon fontSize="small" />,
            // ✅ ADMIN Y MANAGER
            allowedRoles: [UserRole.ADMIN, UserRole.MANAGER],
            requiredPermission: Permission.SESSIONS_UPLOAD,
        },
        {
            text: 'Operaciones',
            path: '/operations',
            icon: <OperationsIcon fontSize="small" />,
            // ✅ SOLO ADMIN (MANAGERS no tienen acceso)
            allowedRoles: [UserRole.ADMIN],
            requiredPermission: Permission.OPERATIONS_VIEW,
        },
        {
            text: 'Reportes',
            path: '/reports',
            icon: <ReportIcon fontSize="small" />,
            // ✅ SOLO ADMIN (MANAGERS no tienen acceso)
            allowedRoles: [UserRole.ADMIN],
            requiredPermission: Permission.REPORTS_VIEW,
        },
        {
            text: 'Alertas',
            path: '/alerts',
            icon: <BellIcon fontSize="small" />,
            // ✅ SOLO ADMIN (MANAGERS no tienen acceso)
            allowedRoles: [UserRole.ADMIN],
            requiredPermission: Permission.ALERTS_VIEW,
        },
        {
            text: 'Observabilidad',
            path: '/observability',
            icon: <ObservabilityIcon fontSize="small" />,
            // ✅ SOLO ADMIN - Sistema de observabilidad interno
            allowedRoles: [UserRole.ADMIN],
        },
        {
            text: 'Administración',
            path: '/administration',
            icon: <ManagementIcon fontSize="small" />,
            // ✅ SOLO ADMIN (MANAGERS no tienen acceso)
            allowedRoles: [UserRole.ADMIN],
        },
        {
            text: 'Configuración Sistema',
            path: '/admin',
            icon: <AdminIcon fontSize="small" />,
            // ✅ SOLO ADMIN
            allowedRoles: [UserRole.ADMIN],
            requiredPermission: Permission.SYSTEM_VIEW_CONFIG,
        },
        {
            text: 'Base de Conocimiento',
            path: '/knowledge-base',
            icon: <KnowledgeIcon fontSize="small" />,
            // ✅ SOLO ADMIN
            allowedRoles: [UserRole.ADMIN],
            requiredPermission: Permission.KNOWLEDGE_BASE_VIEW,
        },
        {
            text: 'Mi Cuenta',
            path: '/profile',
            icon: <AccountIcon fontSize="small" />,
            // ✅ TODOS
            allowedRoles: [UserRole.ADMIN, UserRole.MANAGER, UserRole.OPERATOR, UserRole.VIEWER],
        }
    ], []);

    // ✅ NUEVO: Dashboard tabs para MANAGERS (menú superior = pestañas del dashboard)
    const isManager = user?.role === UserRole.MANAGER;

    const dashboardTabs: NavItem[] = useMemo(() => [
        {
            text: 'Panel de Control',
            path: '/dashboard',
            icon: <DashboardIcon fontSize="small" />,
            allowedRoles: [UserRole.MANAGER],
        },
        {
            text: 'Puntos Negros',
            path: '/dashboard/puntos-negros',
            icon: <GeofenceIcon fontSize="small" />,
            allowedRoles: [UserRole.MANAGER],
        },
        {
            text: 'Velocidad',
            path: '/dashboard/velocidad',
            icon: <TelemetryIcon fontSize="small" />,
            allowedRoles: [UserRole.MANAGER],
        },
        {
            text: 'Visor Operativo',
            path: '/dashboard/sesiones',
            icon: <ReportIcon fontSize="small" />,
            allowedRoles: [UserRole.MANAGER],
        },
        {
            text: 'Formación',
            path: '/formacion/visor',
            icon: <FormacionIcon fontSize="small" />,
            allowedRoles: [UserRole.MANAGER],
        },
        // ✅ OCULTADO TEMPORALMENTE: Informe Diario Operativo
        // {
        //     text: 'Informe Diario Operativo',
        //     path: '/dashboard/informe-diario',
        //     icon: <AssessmentIcon fontSize="small" />,
        //     allowedRoles: [UserRole.MANAGER],
        //     requiredPermission: Permission.SESSIONS_VIEW,
        // },
    ], []);

    // ✅ Filtrar ítems por permisos granulares
    const filteredNavItems = useMemo(() => {
        // Si es MANAGER, usar dashboardTabs en lugar de navItems
        const itemsToFilter = isManager ? dashboardTabs : navItems;

        return itemsToFilter.filter(item => {
            // Verificar roles permitidos
            if (item.allowedRoles && user?.role) {
                const hasRequiredRole = item.allowedRoles.includes(user.role as UserRole);
                if (!hasRequiredRole) {
                    return false;
                }
            }

            // Verificar permiso específico si está definido
            if (item.requiredPermission) {
                const hasRequiredPermission = hasPermission(item.requiredPermission);
                if (!hasRequiredPermission) {
                    return false;
                }
            }

            return true;
        });
    }, [navItems, dashboardTabs, isManager, user?.role, hasPermission]);

    // Navegación para dispositivos móviles (drawer)
    const mobileNavigation = (
        <Drawer
            anchor="left"
            open={isOpen}
            onClose={onToggle}
            sx={{
                '& .MuiDrawer-paper': { width: 260, bgcolor: 'background.paper' },
            }}
        >
            <Box sx={{ p: 1.5, display: 'flex', alignItems: 'center' }}>
                <LogoIcon color="primary" sx={{ mr: 1, fontSize: '1.2rem' }} />
                <Typography variant="subtitle1" color="primary" fontWeight="bold">{t('DobackSoft_1')}</Typography>
            </Box>

            <List sx={{ px: 0.5 }}>
                {filteredNavItems.map((item) => {
                    const isActive = location.pathname === item.path;
                    return (
                        <ListItem key={item.path} disablePadding dense>
                            <ListItemButton
                                component={Link}
                                to={item.path}
                                onClick={onToggle}
                                sx={{
                                    py: 1,
                                    bgcolor: isActive ? 'action.selected' : 'transparent',
                                    '&:hover': { bgcolor: 'action.hover' },
                                    borderLeft: 2,
                                    borderColor: isActive ? 'primary.main' : 'transparent',
                                }}
                            >
                                <ListItemIcon sx={{ color: isActive ? 'primary.main' : 'text.secondary', minWidth: 36 }}>
                                    {item.icon}
                                </ListItemIcon>
                                <ListItemText
                                    primary={
                                        <Typography
                                            variant="body2"
                                            fontWeight={isActive ? 'bold' : 'regular'}
                                            color={isActive ? 'primary.main' : 'text.primary'}
                                            fontSize="0.85rem"
                                        >
                                            {item.text}
                                        </Typography>
                                    }
                                />
                            </ListItemButton>
                        </ListItem>
                    );
                })}
            </List>

            <Box sx={{ p: .5, mt: 'auto' }}>
                <MenuItem component={Link} to="/profile" onClick={handleUserMenuClose} dense>
                    <ListItemIcon>
                        <ProfileIcon fontSize="small" />
                    </ListItemIcon>
                    <ListItemText
                        primary="Mi Perfil"
                        primaryTypographyProps={{ fontSize: '0.85rem' }}
                    />
                </MenuItem>
                {/* Reportes Automatizados - Solo ADMIN (redirige a /reports; managers sin acceso) */}
                {!isManager && (
                    <MenuItem component={Link} to="/automated-reports" onClick={handleUserMenuClose} dense>
                        <ListItemIcon>
                            <EmailIcon fontSize="small" />
                        </ListItemIcon>
                        <ListItemText
                            primary="Reportes Automatizados"
                            primaryTypographyProps={{ fontSize: '0.85rem' }}
                        />
                    </MenuItem>
                )}
                <MenuItem component={Link} to="/ingestion" onClick={handleUserMenuClose} dense>
                    <ListItemIcon>
                        <HistoryIcon fontSize="small" />
                    </ListItemIcon>
                    <ListItemText
                        primary="Estado de Ingesta"
                        primaryTypographyProps={{ fontSize: '0.85rem' }}
                    />
                </MenuItem>
                <MenuItem onClick={handleLogout} dense>
                    <ListItemIcon>
                        <LogoutIcon fontSize="small" />
                    </ListItemIcon>
                    <ListItemText
                        primary="Cerrar Sesión"
                        primaryTypographyProps={{ fontSize: '0.85rem' }}
                    />
                </MenuItem>
            </Box>
        </Drawer>
    );

    // Navegación para escritorio
    const desktopNavigation = (
        <AppBar position="fixed" color="default" elevation={0} sx={{
            backgroundColor: '#1e3a8a',
            borderBottom: 1,
            borderColor: 'divider',
            height: 60,
            width: '100%',
            margin: 0,
            padding: 0,
            top: '0 !important',
            left: 0,
            right: 0,
            zIndex: 1000
        }}>
            <Toolbar variant="dense" sx={{
                height: '100%',
                minHeight: '60px !important',
                width: '100%',
                paddingX: 0,
                paddingY: 0,
                margin: 0,
                display: 'flex',
                flexDirection: 'row',
                alignItems: 'center'
            }}>
                {/* Tabs de navegación horizontal */}
                <Tabs
                    value={false}
                    aria-label="navigation tabs"
                    sx={{
                        flexGrow: 1,
                        minHeight: 60,
                        width: '100%',
                        display: 'flex',
                        justifyContent: 'center',
                        '& .MuiTabs-flexContainer': {
                            justifyContent: 'center',
                        },
                        '& .MuiTab-root': {
                            minWidth: 'auto',
                            px: { xs: 1, md: 2 },
                            minHeight: 60,
                            textTransform: 'none',
                            fontWeight: 500,
                            fontSize: '0.9rem',
                        }
                    }}
                    variant="scrollable"
                    scrollButtons="auto"
                >
                    {filteredNavItems.map((item) => {
                        const itemPath = item.path.split('?')[0];
                        const isActive = location.pathname === itemPath;
                        return (
                            <Tab
                                key={item.path}
                                icon={item.icon}
                                label={item.text}
                                iconPosition="start"
                                onClick={() => {
                                    if (item.path !== location.pathname) {
                                        navigate(item.path);
                                    }
                                }}
                                sx={{
                                    color: isActive
                                        ? '#fbbf24'
                                        : '#ffffff',
                                    fontWeight: isActive ? 600 : 500,
                                    cursor: 'pointer',
                                    '&.Mui-selected': {
                                        color: '#fbbf24',
                                    },
                                    '& .MuiTab-iconWrapper': {
                                        color: isActive ? '#fbbf24' : '#ffffff',
                                    },
                                }}
                            />
                        );
                    })}
                </Tabs>

                {/* Perfil de usuario */}
                <Tooltip title={user?.name || 'Usuario'}>
                    <IconButton
                        onClick={handleUserMenuOpen}
                        size="small"
                        sx={{ ml: 1 }}
                        aria-controls={Boolean(userMenuAnchor) ? 'user-menu' : undefined}
                        aria-haspopup="true"
                        aria-expanded={Boolean(userMenuAnchor) ? 'true' : undefined}
                    >
                        <Avatar sx={{ width: 30, height: 30, bgcolor: theme.palette.primary.main }}>
                            {user?.name?.charAt(0) || 'U'}
                        </Avatar>
                    </IconButton>
                </Tooltip>

                <Menu
                    id="user-menu"
                    anchorEl={userMenuAnchor}
                    open={Boolean(userMenuAnchor)}
                    onClose={handleUserMenuClose}
                transformOrigin={{ horizontal: 'right', vertical: 'top' }}
                anchorOrigin={{ horizontal: 'right', vertical: 'bottom' }}
                >
                    <MenuItem onClick={() => { handleUserMenuClose(); navigate('/profile'); }} dense>
                        <ListItemIcon>
                            <ProfileIcon fontSize="small" />
                        </ListItemIcon>
                        <ListItemText
                            primary="Mi Perfil"
                            primaryTypographyProps={{ fontSize: '0.85rem' }}
                        />
                    </MenuItem>
                    <MenuItem onClick={() => { handleUserMenuClose(); navigate('/ingestion'); }} dense>
                        <ListItemIcon>
                            <HistoryIcon fontSize="small" />
                        </ListItemIcon>
                        <ListItemText
                            primary="Estado de Ingesta"
                            primaryTypographyProps={{ fontSize: '0.85rem' }}
                        />
                    </MenuItem>
                    {/* Reportes Automatizados - Solo ADMIN (redirige a /reports; managers sin acceso) */}
                    {!isManager && (
                        <MenuItem component={Link} to="/automated-reports" onClick={handleUserMenuClose} dense>
                            <ListItemIcon>
                                <EmailIcon fontSize="small" />
                            </ListItemIcon>
                            <ListItemText
                                primary="Reportes Automatizados"
                                primaryTypographyProps={{ fontSize: '0.85rem' }}
                            />
                        </MenuItem>
                    )}
                    <MenuItem onClick={handleLogout} dense>
                        <ListItemIcon>
                            <LogoutIcon fontSize="small" />
                        </ListItemIcon>
                        <ListItemText
                            primary="Cerrar Sesión"
                            primaryTypographyProps={{ fontSize: '0.85rem' }}
                        />
                    </MenuItem>
                </Menu>
            </Toolbar>
        </AppBar>
    );

    return (
        <>
            {isMobile ? mobileNavigation : desktopNavigation}
        </>
    );
};

export default Navigation; 