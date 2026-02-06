import {
    ManageAccounts as AccountIcon,
    AdminPanelSettings as AdminIcon,
    Psychology as AIIcon,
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
    MonitorHeart as ObservabilityIcon,
    Home as HomeIcon,
    DirectionsCar as VehiclesIcon,
    Event as EventIcon,
    Construction as MaintenanceIcon,
    Route as RouteAnalysisIcon,
    Insights as AnalyticsIcon,
    BugReport as DiagnosticsIcon,
    Monitor as SystemStatusIcon,
    ExpandMore as ExpandMoreIcon,
    Menu as MenuIcon
} from '@mui/icons-material';
import {
    AppBar,
    Avatar,
    Box,
    Collapse,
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
    allowedRoles?: UserRole[];
    requiredPermission?: Permission;
}

// ✅ Categoría para menú ADMIN (varias páginas cuelgan de una categoría)
interface NavCategory {
    id: string;
    title: string;
    icon: ReactElement;
    items: NavItem[];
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
    const [categoryMenuAnchor, setCategoryMenuAnchor] = useState<null | HTMLElement>(null);
    const [categoryMenuId, setCategoryMenuId] = useState<string | null>(null);
    const [mainMenuAnchor, setMainMenuAnchor] = useState<null | HTMLElement>(null);
    const [mobileExpanded, setMobileExpanded] = useState<Record<string, boolean>>({});
    const theme = useTheme();

    const handleCategoryMenuOpen = (event: React.MouseEvent<HTMLElement>, categoryId: string) => {
        setCategoryMenuAnchor(event.currentTarget);
        setCategoryMenuId(categoryId);
    };
    const handleCategoryMenuClose = () => {
        setCategoryMenuAnchor(null);
        setCategoryMenuId(null);
    };
    const handleMainMenuOpen = (event: React.MouseEvent<HTMLElement>) => {
        setMainMenuAnchor(event.currentTarget);
    };
    const handleMainMenuClose = () => {
        setMainMenuAnchor(null);
    };
    const toggleMobileCategory = (categoryId: string) => {
        setMobileExpanded(prev => ({ ...prev, [categoryId]: !prev[categoryId] }));
    };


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
            text: 'Inicio',
            path: '/inicio',
            icon: <HomeIcon fontSize="small" />,
            // ✅ Directorio de módulos - SOLO ADMIN
            allowedRoles: [UserRole.ADMIN],
        },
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

    // ✅ Dashboard tabs solo para MANAGERS (ADMIN siempre ve el menú completo)
    const isManager = user?.role === UserRole.MANAGER;
    const isAdmin = user?.role === UserRole.ADMIN;
    const isDemoOrg = (user?.organizationName ?? '').toLowerCase() === 'demo';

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
            text: 'Sesiones',
            path: '/dashboard/sesiones',
            icon: <ReportIcon fontSize="small" />,
            allowedRoles: [UserRole.MANAGER],
        },
        {
            text: 'Visor Operativo',
            path: '/formacion/visor',
            icon: <FormacionIcon fontSize="small" />,
            allowedRoles: [UserRole.MANAGER],
        },
        {
            text: 'Casos de estudio',
            path: '/formacion/casos',
            icon: <FormacionIcon fontSize="small" />,
            allowedRoles: [UserRole.MANAGER],
        },
        {
            text: 'Comparador',
            path: '/formacion/comparador',
            icon: <FormacionIcon fontSize="small" />,
            allowedRoles: [UserRole.MANAGER],
        },
        {
            text: 'Subida manual',
            path: '/formacion/subida-manual',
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

    // ✅ Menú por categorías solo para ADMIN (todas las páginas, incluidas las que faltaban en el menú plano)
    const navCategories: NavCategory[] = useMemo(() => [
        {
            id: 'inicio',
            title: 'Inicio',
            icon: <HomeIcon fontSize="small" />,
            items: [
                { text: 'Directorio', path: '/inicio', icon: <HomeIcon fontSize="small" />, allowedRoles: [UserRole.ADMIN] },
            ]
        },
        {
            id: 'panel',
            title: 'Panel de Control',
            icon: <DashboardIcon fontSize="small" />,
            items: [
                { text: 'KPIs', path: '/dashboard', icon: <DashboardIcon fontSize="small" />, allowedRoles: [UserRole.ADMIN, UserRole.MANAGER, UserRole.OPERATOR, UserRole.VIEWER] },
                { text: 'Estados y Tiempos', path: '/dashboard/estados-tiempos', icon: <AssessmentIcon fontSize="small" />, allowedRoles: [UserRole.ADMIN] },
                { text: 'Puntos Negros', path: '/dashboard/puntos-negros', icon: <GeofenceIcon fontSize="small" />, allowedRoles: [UserRole.ADMIN, UserRole.MANAGER, UserRole.OPERATOR, UserRole.VIEWER] },
                { text: 'Velocidad', path: '/dashboard/velocidad', icon: <StabilityIcon fontSize="small" />, allowedRoles: [UserRole.ADMIN, UserRole.MANAGER, UserRole.OPERATOR, UserRole.VIEWER] },
                { text: 'Sesiones', path: '/dashboard/sesiones', icon: <ReportIcon fontSize="small" />, allowedRoles: [UserRole.ADMIN, UserRole.MANAGER, UserRole.OPERATOR, UserRole.VIEWER] },
                { text: 'Visor Operativo', path: '/dashboard/visor-operativo', icon: <FormacionIcon fontSize="small" />, allowedRoles: [UserRole.ADMIN] },
            ]
        },
        {
            id: 'analisis',
            title: 'Análisis',
            icon: <StabilityIcon fontSize="small" />,
            items: [
                { text: 'Estabilidad', path: '/stability', icon: <StabilityIcon fontSize="small" />, allowedRoles: [UserRole.ADMIN], requiredPermission: Permission.STABILITY_VIEW },
                { text: 'Telemetría', path: '/telemetry', icon: <TelemetryIcon fontSize="small" />, allowedRoles: [UserRole.ADMIN], requiredPermission: Permission.TELEMETRY_VIEW },
                { text: 'Vehículos', path: '/vehicles', icon: <VehiclesIcon fontSize="small" />, allowedRoles: [UserRole.ADMIN] },
            ]
        },
        {
            id: 'ia',
            title: 'Inteligencia Artificial',
            icon: <AIIcon fontSize="small" />,
            items: [
                { text: 'Copiloto IA', path: '/ai', icon: <AIIcon fontSize="small" />, allowedRoles: [UserRole.ADMIN], requiredPermission: Permission.AI_VIEW },
            ]
        },
        {
            id: 'geofences',
            title: 'Geofences',
            icon: <GeofenceIcon fontSize="small" />,
            items: [
                { text: 'Geocercas', path: '/geofences', icon: <GeofenceIcon fontSize="small" />, allowedRoles: [UserRole.ADMIN], requiredPermission: Permission.GEOFENCES_VIEW },
            ]
        },
        {
            id: 'datos',
            title: 'Datos',
            icon: <CloudUploadIcon fontSize="small" />,
            items: [
                { text: 'Subir Archivos', path: '/upload', icon: <CloudUploadIcon fontSize="small" />, allowedRoles: [UserRole.ADMIN], requiredPermission: Permission.SESSIONS_UPLOAD },
                { text: 'Ingesta Automática', path: '/ingestion', icon: <AssessmentIcon fontSize="small" />, allowedRoles: [UserRole.ADMIN, UserRole.MANAGER], requiredPermission: Permission.SESSIONS_UPLOAD },
            ]
        },
        {
            id: 'operaciones',
            title: 'Operaciones',
            icon: <OperationsIcon fontSize="small" />,
            items: [
                { text: 'Operaciones', path: '/operations', icon: <OperationsIcon fontSize="small" />, allowedRoles: [UserRole.ADMIN], requiredPermission: Permission.OPERATIONS_VIEW },
                { text: 'Alertas', path: '/alerts', icon: <BellIcon fontSize="small" />, allowedRoles: [UserRole.ADMIN], requiredPermission: Permission.ALERTS_VIEW },
                { text: 'Mantenimiento', path: '/maintenance', icon: <MaintenanceIcon fontSize="small" />, allowedRoles: [UserRole.ADMIN] },
                { text: 'Eventos', path: '/events', icon: <EventIcon fontSize="small" />, allowedRoles: [UserRole.ADMIN] },
                { text: 'Análisis de rutas', path: '/route-analysis', icon: <RouteAnalysisIcon fontSize="small" />, allowedRoles: [UserRole.ADMIN] },
            ]
        },
        {
            id: 'reportes',
            title: 'Reportes',
            icon: <ReportIcon fontSize="small" />,
            items: [
                { text: 'Reportes', path: '/reports', icon: <ReportIcon fontSize="small" />, allowedRoles: [UserRole.ADMIN], requiredPermission: Permission.REPORTS_VIEW },
                { text: 'Analytics', path: '/analytics', icon: <AnalyticsIcon fontSize="small" />, allowedRoles: [UserRole.ADMIN] },
            ]
        },
        {
            id: 'formacion',
            title: 'Formación',
            icon: <FormacionIcon fontSize="small" />,
            items: [
                { text: 'Visor', path: '/formacion/visor', icon: <FormacionIcon fontSize="small" />, allowedRoles: [UserRole.ADMIN] },
                { text: 'Casos de estudio', path: '/formacion/casos', icon: <KnowledgeIcon fontSize="small" />, allowedRoles: [UserRole.ADMIN] },
                { text: 'Comparador', path: '/formacion/comparador', icon: <FormacionIcon fontSize="small" />, allowedRoles: [UserRole.ADMIN] },
                { text: 'Subida manual', path: '/formacion/subida-manual', icon: <CloudUploadIcon fontSize="small" />, allowedRoles: [UserRole.ADMIN] },
                { text: 'Evaluación', path: '/formacion/evaluacion', icon: <AssessmentIcon fontSize="small" />, allowedRoles: [UserRole.ADMIN] },
                { text: 'Estudiantes', path: '/formacion/estudiantes', icon: <ProfileIcon fontSize="small" />, allowedRoles: [UserRole.ADMIN] },
                { text: 'Visor operativo', path: '/formacion/visor-operativo', icon: <FormacionIcon fontSize="small" />, allowedRoles: [UserRole.ADMIN] },
            ]
        },
        {
            id: 'sistema',
            title: 'Sistema',
            icon: <AdminIcon fontSize="small" />,
            items: [
                { text: 'Administración', path: '/administration', icon: <ManagementIcon fontSize="small" />, allowedRoles: [UserRole.ADMIN] },
                { text: 'Config. Sistema', path: '/admin', icon: <AdminIcon fontSize="small" />, allowedRoles: [UserRole.ADMIN], requiredPermission: Permission.SYSTEM_VIEW_CONFIG },
                { text: 'Observabilidad', path: '/observability', icon: <ObservabilityIcon fontSize="small" />, allowedRoles: [UserRole.ADMIN] },
                { text: 'Base de Conocimiento', path: '/knowledge-base', icon: <KnowledgeIcon fontSize="small" />, allowedRoles: [UserRole.ADMIN], requiredPermission: Permission.KNOWLEDGE_BASE_VIEW },
                { text: 'Diagnósticos', path: '/diagnostics', icon: <DiagnosticsIcon fontSize="small" />, allowedRoles: [UserRole.ADMIN] },
                { text: 'Estado del sistema', path: '/system-status', icon: <SystemStatusIcon fontSize="small" />, allowedRoles: [UserRole.ADMIN] },
            ]
        },
        {
            id: 'cuenta',
            title: 'Mi Cuenta',
            icon: <AccountIcon fontSize="small" />,
            items: [
                { text: 'Perfil', path: '/profile', icon: <AccountIcon fontSize="small" />, allowedRoles: [UserRole.ADMIN, UserRole.MANAGER, UserRole.OPERATOR, UserRole.VIEWER] },
            ]
        },
    ], []);

    // ✅ Filtrar ítems por permisos granulares
    const filteredNavItems = useMemo(() => {
        // MANAGER (o usuario no-ADMIN en org demo): menú limitado de dashboard
        // ADMIN: siempre ve el menú completo con todas las páginas
        const useDashboardMenu = isManager || (isDemoOrg && !isAdmin);
        const itemsToFilter = useDashboardMenu ? dashboardTabs : navItems;

        return itemsToFilter.filter(item => {
            // En menú dashboard: MANAGER o usuario demo no-admin ve todos los ítems
            if (useDashboardMenu) {
                if (item.requiredPermission) {
                    const hasRequiredPermission = hasPermission(item.requiredPermission);
                    if (!hasRequiredPermission) return false;
                }
                return true;
            }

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
    }, [navItems, dashboardTabs, isManager, isAdmin, isDemoOrg, user?.role, hasPermission]);

    // ✅ Filtrar categorías para ADMIN: cada ítem por rol/permiso; quitar categorías sin ítems visibles
    const filteredNavCategories = useMemo(() => {
        if (!isAdmin) return [];
        return navCategories
            .map(cat => ({
                ...cat,
                items: cat.items.filter(item => {
                    if (item.allowedRoles && user?.role && !item.allowedRoles.includes(user.role as UserRole)) return false;
                    if (item.requiredPermission && !hasPermission(item.requiredPermission)) return false;
                    return true;
                })
            }))
            .filter(cat => cat.items.length > 0);
    }, [isAdmin, navCategories, user?.role, hasPermission]);

    // ADMIN con menú categorizado; MANAGER/demo con menú plano
    const useCategorizedMenu = isAdmin && filteredNavCategories.length > 0;

    // Para ADMIN: en barra solo Inicio + Panel + Menú (el resto va dentro del dropdown "Menú")
    const barCategories = useMemo(() => {
        if (!useCategorizedMenu) return [];
        const idsInBar = ['inicio', 'panel'];
        return filteredNavCategories.filter(c => idsInBar.includes(c.id));
    }, [useCategorizedMenu, filteredNavCategories]);
    const menuOnlyCategories = useMemo(() => {
        if (!useCategorizedMenu) return [];
        const idsInBar = ['inicio', 'panel'];
        return filteredNavCategories.filter(c => !idsInBar.includes(c.id));
    }, [useCategorizedMenu, filteredNavCategories]);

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
                {useCategorizedMenu ? (
                    filteredNavCategories.map((cat) => (
                        <React.Fragment key={cat.id}>
                            {cat.items.length === 1 ? (
                                <ListItem disablePadding dense>
                                    <ListItemButton
                                        component={Link}
                                        to={cat.items[0].path}
                                        onClick={onToggle}
                                        sx={{
                                            py: 1,
                                            bgcolor: location.pathname === cat.items[0].path ? 'action.selected' : 'transparent',
                                            '&:hover': { bgcolor: 'action.hover' },
                                            borderLeft: 2,
                                            borderColor: location.pathname === cat.items[0].path ? 'primary.main' : 'transparent',
                                        }}
                                    >
                                        <ListItemIcon sx={{ color: location.pathname === cat.items[0].path ? 'primary.main' : 'text.secondary', minWidth: 36 }}>
                                            {cat.items[0].icon}
                                        </ListItemIcon>
                                        <ListItemText
                                            primary={
                                                <Typography variant="body2" fontWeight={location.pathname === cat.items[0].path ? 'bold' : 'regular'} color={location.pathname === cat.items[0].path ? 'primary.main' : 'text.primary'} fontSize="0.85rem">
                                                    {cat.title}
                                                </Typography>
                                            }
                                        />
                                    </ListItemButton>
                                </ListItem>
                            ) : (
                                <>
                                    <ListItem disablePadding dense>
                                        <ListItemButton
                                            onClick={() => toggleMobileCategory(cat.id)}
                                            sx={{ py: 1, '&:hover': { bgcolor: 'action.hover' } }}
                                        >
                                            <ListItemIcon sx={{ color: 'text.secondary', minWidth: 36 }}>{cat.icon}</ListItemIcon>
                                            <ListItemText primary={<Typography variant="body2" fontSize="0.85rem">{cat.title}</Typography>} />
                                            <ExpandMoreIcon sx={{ transform: mobileExpanded[cat.id] ? 'rotate(180deg)' : undefined, fontSize: '1.2rem' }} />
                                        </ListItemButton>
                                    </ListItem>
                                    <Collapse in={!!mobileExpanded[cat.id]} timeout="auto" unmountOnExit>
                                        <List component="div" disablePadding sx={{ pl: 3 }}>
                                            {cat.items.map((item) => {
                                                const isActive = location.pathname === item.path;
                                                return (
                                                    <ListItem key={item.path} disablePadding dense>
                                                        <ListItemButton
                                                            component={Link}
                                                            to={item.path}
                                                            onClick={onToggle}
                                                            sx={{
                                                                py: 0.75,
                                                                bgcolor: isActive ? 'action.selected' : 'transparent',
                                                                '&:hover': { bgcolor: 'action.hover' },
                                                                borderLeft: 2,
                                                                borderColor: isActive ? 'primary.main' : 'transparent',
                                                            }}
                                                        >
                                                            <ListItemIcon sx={{ color: isActive ? 'primary.main' : 'text.secondary', minWidth: 32 }}>
                                                                {item.icon}
                                                            </ListItemIcon>
                                                            <ListItemText
                                                                primary={
                                                                    <Typography variant="body2" fontWeight={isActive ? 'bold' : 'regular'} color={isActive ? 'primary.main' : 'text.primary'} fontSize="0.8rem">
                                                                        {item.text}
                                                                    </Typography>
                                                                }
                                                            />
                                                        </ListItemButton>
                                                    </ListItem>
                                                );
                                            })}
                                        </List>
                                    </Collapse>
                                </>
                            )}
                        </React.Fragment>
                    ))
                ) : (
                    filteredNavItems.map((item) => {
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
                                            <Typography variant="body2" fontWeight={isActive ? 'bold' : 'regular'} color={isActive ? 'primary.main' : 'text.primary'} fontSize="0.85rem">
                                                {item.text}
                                            </Typography>
                                        }
                                    />
                                </ListItemButton>
                            </ListItem>
                        );
                    })
                )}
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
                {/* Barra reducida para ADMIN: Inicio | Panel | Menú. Resto dentro del dropdown. */}
                <Tabs
                    value={false}
                    aria-label="navigation tabs"
                    sx={{
                        flexGrow: 1,
                        minHeight: 60,
                        width: '100%',
                        display: 'flex',
                        justifyContent: 'center',
                        '& .MuiTabs-flexContainer': { justifyContent: 'center' },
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
                    {useCategorizedMenu ? (
                        <>
                            {/* Solo 3 elementos en barra: Inicio, Panel, Menú */}
                            {barCategories.map((cat) => {
                                const isSingle = cat.items.length === 1;
                                const isActive = isSingle
                                    ? location.pathname === cat.items[0].path
                                    : cat.items.some(i => location.pathname === i.path);
                                const barLabel = cat.id === 'panel' ? 'Panel' : cat.title;
                                return (
                                    <Tab
                                        key={cat.id}
                                        icon={cat.icon}
                                        label={barLabel}
                                        iconPosition="start"
                                        onClick={() => {
                                            if (isSingle && location.pathname !== cat.items[0].path) {
                                                navigate(cat.items[0].path);
                                            }
                                        }}
                                        sx={{
                                            color: isActive ? '#fbbf24' : '#ffffff',
                                            fontWeight: isActive ? 600 : 500,
                                            cursor: 'pointer',
                                            '& .MuiTab-iconWrapper': { color: isActive ? '#fbbf24' : '#ffffff' },
                                        }}
                                    />
                                );
                            })}
                            <Tab
                                icon={<MenuIcon />}
                                label="Menú"
                                iconPosition="start"
                                onClick={handleMainMenuOpen}
                                sx={{
                                    color: Boolean(mainMenuAnchor) ? '#fbbf24' : '#ffffff',
                                    fontWeight: Boolean(mainMenuAnchor) ? 600 : 500,
                                    cursor: 'pointer',
                                    '& .MuiTab-iconWrapper': { color: Boolean(mainMenuAnchor) ? '#fbbf24' : '#ffffff' },
                                }}
                            />
                        </>
                    ) : (
                        filteredNavItems.map((item) => {
                            const itemPath = item.path.split('?')[0];
                            const isActive = location.pathname === itemPath;
                            return (
                                <Tab
                                    key={item.path}
                                    icon={item.icon}
                                    label={item.text}
                                    iconPosition="start"
                                    onClick={() => { if (item.path !== location.pathname) navigate(item.path); }}
                                    sx={{
                                        color: isActive ? '#fbbf24' : '#ffffff',
                                        fontWeight: isActive ? 600 : 500,
                                        cursor: 'pointer',
                                        '& .MuiTab-iconWrapper': { color: isActive ? '#fbbf24' : '#ffffff' },
                                    }}
                                />
                            );
                        })
                    )}
                </Tabs>

                {/* Mega-menú: todas las categorías restantes (Análisis, IA, Geofences, Datos, etc.) */}
                {useCategorizedMenu && menuOnlyCategories.length > 0 && (
                    <Menu
                        anchorEl={mainMenuAnchor}
                        open={Boolean(mainMenuAnchor)}
                        onClose={handleMainMenuClose}
                        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
                        transformOrigin={{ vertical: 'top', horizontal: 'center' }}
                        PaperProps={{
                            sx: {
                                minWidth: 320,
                                maxWidth: 400,
                                maxHeight: 'calc(100vh - 120px)',
                                mt: 1.5,
                                py: 0,
                                overflow: 'hidden',
                                display: 'flex',
                                flexDirection: 'column',
                            }
                        }}
                    >
                        <Box sx={{ overflow: 'auto', py: 1 }}>
                            {menuOnlyCategories.map((cat) => (
                                <Box key={cat.id} sx={{ mb: 0.5 }}>
                                    <Typography
                                        component="div"
                                        variant="caption"
                                        sx={{
                                            px: 2,
                                            py: 0.75,
                                            fontWeight: 700,
                                            color: 'primary.main',
                                            textTransform: 'uppercase',
                                            letterSpacing: '0.5px',
                                            backgroundColor: 'action.hover',
                                        }}
                                    >
                                        {cat.title}
                                    </Typography>
                                    {cat.items.map((item) => {
                                        const itemPath = item.path.split('?')[0];
                                        const isActive = location.pathname === itemPath;
                                        return (
                                            <MenuItem
                                                key={item.path}
                                                onClick={() => { handleMainMenuClose(); navigate(item.path); }}
                                                selected={isActive}
                                                dense
                                                sx={{ py: 0.75, pl: 3 }}
                                            >
                                                <ListItemIcon sx={{ color: isActive ? 'primary.main' : 'text.secondary', minWidth: 36 }}>
                                                    {item.icon}
                                                </ListItemIcon>
                                                <ListItemText
                                                    primary={item.text}
                                                    primaryTypographyProps={{ fontSize: '0.85rem', fontWeight: isActive ? 600 : 400 }}
                                                />
                                            </MenuItem>
                                        );
                                    })}
                                </Box>
                            ))}
                        </Box>
                    </Menu>
                )}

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