import AdminIcon from '@mui/icons-material/AdminPanelSettings';
import AssessmentIcon from '@mui/icons-material/Assessment';
import ReportIcon from '@mui/icons-material/Assignment';
import DiagnosticsIcon from '@mui/icons-material/BugReport';
import OperationsIcon from '@mui/icons-material/Build';
import CloudUploadIcon from '@mui/icons-material/CloudUpload';
import MaintenanceIcon from '@mui/icons-material/Construction';
import DashboardIcon from '@mui/icons-material/Dashboard';
import VehiclesIcon from '@mui/icons-material/DirectionsCar';
import EmailIcon from '@mui/icons-material/Email';
import EventIcon from '@mui/icons-material/Event';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import HelpOutlineIcon from '@mui/icons-material/HelpOutline';
import HistoryIcon from '@mui/icons-material/History';
import HomeIcon from '@mui/icons-material/Home';
import AnalyticsIcon from '@mui/icons-material/Insights';
import LightbulbIcon from '@mui/icons-material/Lightbulb';
import LogoIcon from '@mui/icons-material/LocalFireDepartment';
import GeofenceIcon from '@mui/icons-material/LocationOn';
import LogoutIcon from '@mui/icons-material/Logout';
import AccountIcon from '@mui/icons-material/ManageAccounts';
import TelemetryIcon from '@mui/icons-material/Memory';
import MenuIcon from '@mui/icons-material/Menu';
import KnowledgeIcon from '@mui/icons-material/MenuBook';
import SystemStatusIcon from '@mui/icons-material/Monitor';
import ObservabilityIcon from '@mui/icons-material/MonitorHeart';
import BellIcon from '@mui/icons-material/Notifications';
import ProfileIcon from '@mui/icons-material/Person';
import AIIcon from '@mui/icons-material/Psychology';
import RouteAnalysisIcon from '@mui/icons-material/Route';
import ScheduleIcon from '@mui/icons-material/Schedule';
import FormacionIcon from '@mui/icons-material/School';
import ManagementIcon from '@mui/icons-material/Settings';
import StabilityIcon from '@mui/icons-material/ShowChart';
import SwapHorizIcon from '@mui/icons-material/SwapHoriz';
import TvIcon from '@mui/icons-material/Tv';
import RefreshIcon from '@mui/icons-material/Refresh';
import AppBar from '@mui/material/AppBar';
import Avatar from '@mui/material/Avatar';
import Badge from '@mui/material/Badge';
import Box from '@mui/material/Box';
import Collapse from '@mui/material/Collapse';
import Drawer from '@mui/material/Drawer';
import IconButton from '@mui/material/IconButton';
import List from '@mui/material/List';
import ListItem from '@mui/material/ListItem';
import ListItemButton from '@mui/material/ListItemButton';
import ListItemIcon from '@mui/material/ListItemIcon';
import ListItemText from '@mui/material/ListItemText';
import Menu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';
import Tab from '@mui/material/Tab';
import Tabs from '@mui/material/Tabs';
import Toolbar from '@mui/material/Toolbar';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import { useTheme } from '@mui/material/styles';
import { useQueryClient } from '@tanstack/react-query';
import React, { ReactElement, useCallback, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAppMode } from '../contexts/AppModeContext';
import { useAuth } from '../contexts/AuthContext';
import { useMaintenanceMode } from '../contexts/MaintenanceModeContext';
import { useTVWallMode } from '../contexts/TVWallModeContext';
import { useNotifications } from '../hooks/useNotifications';
import { usePageTour } from '../hooks/usePageTour';
import { usePermissions } from '../hooks/usePermissions';
import { t } from "../i18n";
import { apiService } from '../services/api';
import { UserRole } from '../types/auth';
import { Permission } from '../types/permissions';
import { hasTVWallForPath } from './onboarding/pageTours';

// ✅ Definición mejorada de ítems de navegación con permisos granulares
interface NavItem {
    text: string;
    path: string;
    icon: ReactElement;
    allowedRoles?: UserRole[];
    requiredPermission?: Permission;
    /** Solo visible para org Formación */
    formacionOnly?: boolean;
}

// ✅ Categoría para menú ADMIN (varias páginas cuelgan de una categoría)
interface NavCategory {
    id: string;
    title: string;
    icon: ReactElement;
    items: NavItem[];
}

/** Rutas ocultas del menú hasta que estén listas (FAKE/PARCIAL). Siguen accesibles por URL. */
const HIDE_MENU_PATHS: string[] = [];

interface NavigationProps {
    isMobile: boolean;
    isOpen: boolean;
    onToggle: () => void;
}

// Componente de Navegación principal
const Navigation: React.FC<NavigationProps> = ({ isMobile, isOpen, onToggle }) => {
    const location = useLocation();
    const navigate = useNavigate();
    const { user, logout, switchRole } = useAuth();
    const { hasPermission } = usePermissions();
    const { hasViewModeModule, viewMode } = useAppMode();
    const { toggleTVWall, isTVWall } = useTVWallMode();
    const { startTour, hasTour } = usePageTour();
    const [userMenuAnchor, setUserMenuAnchor] = useState<null | HTMLElement>(null);
    const [_categoryMenuAnchor, setCategoryMenuAnchor] = useState<null | HTMLElement>(null);
    const [_categoryMenuId, setCategoryMenuId] = useState<string | null>(null);
    const [mainMenuAnchor, setMainMenuAnchor] = useState<null | HTMLElement>(null);
    const [notifMenuAnchor, setNotifMenuAnchor] = useState<null | HTMLElement>(null);
    const [mobileExpanded, setMobileExpanded] = useState<Record<string, boolean>>({});
    const [isSwitchingRole, setIsSwitchingRole] = useState(false);
    const [isTogglingMaintenance, setIsTogglingMaintenance] = useState(false);
    const [isCancellingRequests, setIsCancellingRequests] = useState(false);
    const { enabled: maintenanceEnabled, setEnabled: setMaintenanceEnabled } = useMaintenanceMode();
    const theme = useTheme();
    const queryClient = useQueryClient();
    const { list: notifications, unreadCount, markAsRead, markAllAsRead } = useNotifications(!!user);

    const _handleCategoryMenuOpen = (event: React.MouseEvent<HTMLElement>, categoryId: string) => {
        setCategoryMenuAnchor(event.currentTarget);
        setCategoryMenuId(categoryId);
    };
    const _handleCategoryMenuClose = () => {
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

    const handleCancelAndRefresh = useCallback(async () => {
        if (isCancellingRequests) return;

        setIsCancellingRequests(true);
        try {
            apiService.abortAllPendingRequests('manual-refresh-button');
            await queryClient.cancelQueries();
            queryClient.invalidateQueries({ refetchType: 'none' });
        } finally {
            setTimeout(() => setIsCancellingRequests(false), 500);
        }
    }, [isCancellingRequests, queryClient]);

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

    const canSwitchRole = user?.role === UserRole.ADMIN || (user as { originalRole?: string })?.originalRole === 'ADMIN';
    const isTemporaryManager = canSwitchRole && user?.role !== UserRole.ADMIN;
    const handleSwitchRole = useCallback(async () => {
        if (!canSwitchRole || isSwitchingRole) return;
        const newRole = user?.role === UserRole.ADMIN ? UserRole.MANAGER : UserRole.ADMIN;
        try {
            setIsSwitchingRole(true);
            handleUserMenuClose();
            await switchRole(newRole);
            navigate('/dashboard', { replace: true });
        } finally {
            setIsSwitchingRole(false);
        }
    }, [canSwitchRole, isSwitchingRole, user?.role, switchRole, navigate]);

    const isAdminReal = user?.role === UserRole.ADMIN;
    const handleToggleMaintenance = useCallback(async () => {
        if (!isAdminReal || isTogglingMaintenance) return;
        try {
            setIsTogglingMaintenance(true);
            await setMaintenanceEnabled(!maintenanceEnabled);
            handleUserMenuClose();
        } finally {
            setIsTogglingMaintenance(false);
        }
    }, [isAdminReal, isTogglingMaintenance, maintenanceEnabled, setMaintenanceEnabled]);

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
        },
        {
            text: 'Reportes',
            path: '/reports',
            icon: <ReportIcon fontSize="small" />,
            // ✅ SOLO ADMIN (MANAGERS no tienen acceso)
            allowedRoles: [UserRole.ADMIN],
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
        },
        {
            text: 'Base de Conocimiento',
            path: '/knowledge-base',
            icon: <KnowledgeIcon fontSize="small" />,
            // ✅ SOLO ADMIN
            allowedRoles: [UserRole.ADMIN],
        },
        {
            text: 'Mi Cuenta',
            path: '/profile',
            icon: <AccountIcon fontSize="small" />,
            // ✅ TODOS
            allowedRoles: [UserRole.ADMIN, UserRole.MANAGER, UserRole.OPERATOR, UserRole.VIEWER],
        }
    ], []);

    // ✅ Dashboard tabs: MANAGER (CMadrid) o Demo/Formación (siempre menú simplificado)
    const isManager = user?.role === UserRole.MANAGER;
    const isAdmin = user?.role === UserRole.ADMIN;
    const orgName = (user?.organizationName ?? '').toLowerCase();
    const isDemoOrg = orgName === 'demo';
    const isFormacionOrg = orgName.includes('formación') || orgName.normalize('NFD').replace(/\p{M}/gu, '').includes('formacion');
    const isDemoOrFormacionOrg = isDemoOrg || isFormacionOrg;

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
        { text: 'Estados y Tiempos', path: '/dashboard/estados-tiempos', icon: <AssessmentIcon fontSize="small" />, allowedRoles: [UserRole.MANAGER] },
        { text: 'Visor (Panel)', path: '/dashboard/visor-operativo', icon: <FormacionIcon fontSize="small" />, allowedRoles: [UserRole.MANAGER] },
        { text: 'Tendencias', path: '/dashboard/tendencias', icon: <AnalyticsIcon fontSize="small" />, allowedRoles: [UserRole.MANAGER] },
        {
            text: 'Visor',
            path: '/formacion/visor',
            icon: <FormacionIcon fontSize="small" />,
            allowedRoles: [UserRole.MANAGER],
        },
        {
            text: 'Casos',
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
            text: 'Subida',
            path: '/formacion/subida-manual',
            icon: <FormacionIcon fontSize="small" />,
            allowedRoles: [UserRole.MANAGER],
        },
        {
            text: 'Evaluación',
            path: '/formacion/evaluacion',
            icon: <AssessmentIcon fontSize="small" />,
            allowedRoles: [UserRole.MANAGER],
            formacionOnly: true,
        },
        {
            text: 'Conductores',
            path: '/formacion/conductores',
            icon: <ProfileIcon fontSize="small" />,
            allowedRoles: [UserRole.MANAGER],
            formacionOnly: true,
        },
        // ✅ COMPLETO: módulos adicionales (visibles solo con viewMode COMPLETO)
        { text: 'Estabilidad', path: '/stability', icon: <StabilityIcon fontSize="small" />, allowedRoles: [UserRole.MANAGER] },
        { text: 'Telemetría', path: '/telemetry', icon: <TelemetryIcon fontSize="small" />, allowedRoles: [UserRole.MANAGER] },
        { text: 'Inteligencia Artificial', path: '/ai', icon: <AIIcon fontSize="small" />, allowedRoles: [UserRole.MANAGER] },
        { text: 'Geofences', path: '/geofences', icon: <GeofenceIcon fontSize="small" />, allowedRoles: [UserRole.MANAGER] },
        { text: 'Operaciones', path: '/operations', icon: <OperationsIcon fontSize="small" />, allowedRoles: [UserRole.MANAGER] },
        { text: 'Reportes', path: '/reports', icon: <ReportIcon fontSize="small" />, allowedRoles: [UserRole.MANAGER] },
        { text: 'Subir Archivos', path: '/upload', icon: <CloudUploadIcon fontSize="small" />, allowedRoles: [UserRole.MANAGER] },
        { text: 'Ingesta Automática', path: '/ingestion', icon: <AssessmentIcon fontSize="small" />, allowedRoles: [UserRole.MANAGER] },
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
                { text: 'Visor', path: '/dashboard/visor-operativo', icon: <FormacionIcon fontSize="small" />, allowedRoles: [UserRole.ADMIN] },
                { text: 'Tendencias', path: '/dashboard/tendencias', icon: <AnalyticsIcon fontSize="small" />, allowedRoles: [UserRole.ADMIN, UserRole.MANAGER, UserRole.OPERATOR, UserRole.VIEWER] },
            ]
        },
        {
            id: 'admin-ingestion',
            title: 'Ingesta Automática',
            icon: <CloudUploadIcon fontSize="small" />,
            items: [
                { text: 'Ingesta Automática', path: '/admin/ingestion', icon: <CloudUploadIcon fontSize="small" />, allowedRoles: [UserRole.ADMIN] },
            ]
        },
        {
            id: 'admin-test',
            title: 'Test',
            icon: <DiagnosticsIcon fontSize="small" />,
            items: [
                { text: 'Test', path: '/admin/test', icon: <DiagnosticsIcon fontSize="small" />, allowedRoles: [UserRole.ADMIN] },
            ]
        },
        {
            id: 'admin-ideas',
            title: 'Ideas',
            icon: <LightbulbIcon fontSize="small" />,
            items: [
                { text: 'Ideas', path: '/admin/ideas', icon: <LightbulbIcon fontSize="small" />, allowedRoles: [UserRole.ADMIN] },
            ]
        },
        {
            id: 'admin-forensics',
            title: 'Validador Forense',
            icon: <AssessmentIcon fontSize="small" />,
            items: [
                { text: 'Validador Forense', path: '/admin/forensics', icon: <AssessmentIcon fontSize="small" />, allowedRoles: [UserRole.ADMIN] },
            ]
        },
        {
            id: 'analisis',
            title: 'Análisis',
            icon: <StabilityIcon fontSize="small" />,
            items: [
                { text: 'Estabilidad', path: '/stability', icon: <StabilityIcon fontSize="small" />, allowedRoles: [UserRole.ADMIN], requiredPermission: Permission.STABILITY_VIEW },
                { text: '  → Análisis', path: '/stability/analisis', icon: <AnalyticsIcon fontSize="small" />, allowedRoles: [UserRole.ADMIN], requiredPermission: Permission.STABILITY_VIEW },
                { text: '  → Comparación', path: '/stability/comparacion', icon: <SwapHorizIcon fontSize="small" />, allowedRoles: [UserRole.ADMIN], requiredPermission: Permission.STABILITY_VIEW },
                { text: '  → Mapa GPS', path: '/stability/mapa', icon: <GeofenceIcon fontSize="small" />, allowedRoles: [UserRole.ADMIN], requiredPermission: Permission.STABILITY_VIEW },
                { text: '  → Métricas', path: '/stability/metricas', icon: <AssessmentIcon fontSize="small" />, allowedRoles: [UserRole.ADMIN], requiredPermission: Permission.STABILITY_VIEW },
                { text: '  → Gráficas', path: '/stability/graficas', icon: <AnalyticsIcon fontSize="small" />, allowedRoles: [UserRole.ADMIN], requiredPermission: Permission.STABILITY_VIEW },
                { text: 'Telemetría', path: '/telemetry', icon: <TelemetryIcon fontSize="small" />, allowedRoles: [UserRole.ADMIN], requiredPermission: Permission.TELEMETRY_VIEW },
                { text: '  → Tiempo Real', path: '/telemetry/tiempo-real', icon: <TelemetryIcon fontSize="small" />, allowedRoles: [UserRole.ADMIN], requiredPermission: Permission.TELEMETRY_VIEW },
                { text: '  → Mapa', path: '/telemetry/mapa', icon: <GeofenceIcon fontSize="small" />, allowedRoles: [UserRole.ADMIN], requiredPermission: Permission.TELEMETRY_VIEW },
                { text: '  → Comparador', path: '/telemetry/comparador', icon: <SwapHorizIcon fontSize="small" />, allowedRoles: [UserRole.ADMIN], requiredPermission: Permission.TELEMETRY_VIEW },
                { text: '  → Replay', path: '/telemetry/replay', icon: <AssessmentIcon fontSize="small" />, allowedRoles: [UserRole.ADMIN], requiredPermission: Permission.TELEMETRY_VIEW },
                { text: '  → Métricas', path: '/telemetry/metricas', icon: <AnalyticsIcon fontSize="small" />, allowedRoles: [UserRole.ADMIN], requiredPermission: Permission.TELEMETRY_VIEW },
                { text: 'Vehículos', path: '/vehicles', icon: <VehiclesIcon fontSize="small" />, allowedRoles: [UserRole.ADMIN] },
            ]
        },
        {
            id: 'ia',
            title: 'Inteligencia Artificial',
            icon: <AIIcon fontSize="small" />,
            items: [
                { text: 'Explicaciones', path: '/ai/explicaciones', icon: <AIIcon fontSize="small" />, allowedRoles: [UserRole.ADMIN], requiredPermission: Permission.AI_VIEW },
                { text: 'Chat con IA', path: '/ai/chat', icon: <AIIcon fontSize="small" />, allowedRoles: [UserRole.ADMIN], requiredPermission: Permission.AI_VIEW },
                { text: 'Sugerencias', path: '/ai/sugerencias', icon: <LightbulbIcon fontSize="small" />, allowedRoles: [UserRole.ADMIN], requiredPermission: Permission.AI_VIEW },
                { text: 'Análisis Avanzado', path: '/ai/analisis', icon: <AnalyticsIcon fontSize="small" />, allowedRoles: [UserRole.ADMIN], requiredPermission: Permission.AI_VIEW },
                { text: 'Diagnóstico', path: '/ai/diagnostico', icon: <DiagnosticsIcon fontSize="small" />, allowedRoles: [UserRole.ADMIN], requiredPermission: Permission.AI_VIEW },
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
                { text: 'Operaciones', path: '/operations', icon: <OperationsIcon fontSize="small" />, allowedRoles: [UserRole.ADMIN] },
                { text: '  → Eventos', path: '/operations/eventos', icon: <EventIcon fontSize="small" />, allowedRoles: [UserRole.ADMIN] },
                { text: '  → Alertas', path: '/operations/alertas', icon: <BellIcon fontSize="small" />, allowedRoles: [UserRole.ADMIN] },
                { text: '  → Mantenimiento', path: '/operations/mantenimiento', icon: <MaintenanceIcon fontSize="small" />, allowedRoles: [UserRole.ADMIN] },
                { text: '  → Estado Ingesta', path: '/operations/ingestion', icon: <CloudUploadIcon fontSize="small" />, allowedRoles: [UserRole.ADMIN] },
                { text: 'Control Entregables', path: '/entregables', icon: <ReportIcon fontSize="small" />, allowedRoles: [UserRole.ADMIN] },
                { text: 'Análisis de rutas', path: '/route-analysis', icon: <RouteAnalysisIcon fontSize="small" />, allowedRoles: [UserRole.ADMIN] },
            ]
        },
        {
            id: 'reportes',
            title: 'Reportes',
            icon: <ReportIcon fontSize="small" />,
            items: [
                { text: 'Reportes', path: '/reports', icon: <ReportIcon fontSize="small" />, allowedRoles: [UserRole.ADMIN], requiredPermission: Permission.REPORTS_VIEW },
                { text: '  → Generar', path: '/reports/generar', icon: <ReportIcon fontSize="small" />, allowedRoles: [UserRole.ADMIN], requiredPermission: Permission.REPORTS_VIEW },
                { text: '  → Envío Automático', path: '/reports/automatico', icon: <ScheduleIcon fontSize="small" />, allowedRoles: [UserRole.ADMIN], requiredPermission: Permission.REPORTS_VIEW },
                { text: '  → Plantillas', path: '/reports/plantillas', icon: <ManagementIcon fontSize="small" />, allowedRoles: [UserRole.ADMIN], requiredPermission: Permission.REPORTS_VIEW },
                { text: '  → Historial', path: '/reports/historial', icon: <HistoryIcon fontSize="small" />, allowedRoles: [UserRole.ADMIN], requiredPermission: Permission.REPORTS_VIEW },
                { text: 'Analytics', path: '/analytics', icon: <AnalyticsIcon fontSize="small" />, allowedRoles: [UserRole.ADMIN] },
            ]
        },
        {
            id: 'formacion',
            title: 'Formación',
            icon: <FormacionIcon fontSize="small" />,
            items: [
                { text: 'Visor', path: '/formacion/visor', icon: <FormacionIcon fontSize="small" />, allowedRoles: [UserRole.ADMIN] },
                { text: 'Casos', path: '/formacion/casos', icon: <KnowledgeIcon fontSize="small" />, allowedRoles: [UserRole.ADMIN] },
                { text: 'Comparador', path: '/formacion/comparador', icon: <FormacionIcon fontSize="small" />, allowedRoles: [UserRole.ADMIN] },
                { text: 'Subida', path: '/formacion/subida-manual', icon: <CloudUploadIcon fontSize="small" />, allowedRoles: [UserRole.ADMIN] },
                { text: 'Evaluación', path: '/formacion/evaluacion', icon: <AssessmentIcon fontSize="small" />, allowedRoles: [UserRole.ADMIN] },
                { text: 'Conductores', path: '/formacion/conductores', icon: <ProfileIcon fontSize="small" />, allowedRoles: [UserRole.ADMIN] },
                { text: 'Visor', path: '/formacion/visor-operativo', icon: <FormacionIcon fontSize="small" />, allowedRoles: [UserRole.ADMIN] },
            ]
        },
        {
            id: 'sistema',
            title: 'Sistema',
            icon: <AdminIcon fontSize="small" />,
            items: [
                { text: 'Administración', path: '/administration', icon: <ManagementIcon fontSize="small" />, allowedRoles: [UserRole.ADMIN] },
                { text: 'Config. Sistema', path: '/admin', icon: <AdminIcon fontSize="small" />, allowedRoles: [UserRole.ADMIN] },
                { text: 'Observabilidad', path: '/observability', icon: <ObservabilityIcon fontSize="small" />, allowedRoles: [UserRole.ADMIN] },
                { text: 'Base de Conocimiento', path: '/knowledge-base', icon: <KnowledgeIcon fontSize="small" />, allowedRoles: [UserRole.ADMIN] },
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
        // Demo y Formación: siempre menú simplificado (nunca menú admin)
        // CMadrid MANAGER: menú simplificado; CMadrid ADMIN: menú completo
        const useDashboardMenu = isManager || isDemoOrFormacionOrg;
        const itemsToFilter = useDashboardMenu ? dashboardTabs : navItems;

        const result = itemsToFilter.filter(item => {
            if (HIDE_MENU_PATHS.includes(item.path)) return false;
            // ViewMode: filtrar rutas de dashboard/formación según viewMode de la org
            if (item.path && !hasViewModeModule(item.path)) return false;
            // Formación: visible si formacionHabilitada, org Demo/Formación, O si viewMode permite la ruta (OPERATIVO/EVALUACION)
            if (item.path?.startsWith('/formacion') && !user?.formacionHabilitada && !isDemoOrFormacionOrg && !hasViewModeModule(item.path)) return false;
            // Evaluación, Conductores: solo org Formación, salvo si viewMode EVALUACION los permite
            if (item.formacionOnly && !isFormacionOrg && !hasViewModeModule(item.path)) return false;
            // En menú dashboard: MANAGER o Demo/Formación ve tabs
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
        return result;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- viewMode redundant with user.viewMode; intentional
    }, [navItems, dashboardTabs, isManager, isDemoOrFormacionOrg, isFormacionOrg, user?.role, user?.formacionHabilitada, user?.viewMode, hasPermission, hasViewModeModule, viewMode]);

    // ✅ Filtrar categorías para ADMIN: cada ítem por rol/permiso; quitar categorías sin ítems visibles
    const filteredNavCategories = useMemo(() => {
        if (!isAdmin) return [];
        return navCategories
            .map(cat => ({
                ...cat,
                items: cat.items.filter(item => {
                    if (HIDE_MENU_PATHS.includes(item.path)) return false;
                    if (item.path && !hasViewModeModule(item.path)) return false;
                    if (item.path?.startsWith('/formacion') && !user?.formacionHabilitada && !isDemoOrFormacionOrg && !hasViewModeModule(item.path)) return false;
                    if (item.allowedRoles && user?.role && !item.allowedRoles.includes(user.role as UserRole)) return false;
                    if (item.requiredPermission && !hasPermission(item.requiredPermission)) return false;
                    return true;
                })
            }))
            .filter(cat => cat.items.length > 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- viewMode redundant with user.viewMode; intentional
    }, [isAdmin, navCategories, user?.role, user?.formacionHabilitada, user?.viewMode, isDemoOrFormacionOrg, hasPermission, hasViewModeModule, viewMode]);

    // M3-4: Menú ADMIN — exactamente 6 bloques MVP (Vehículos, Geofences, Usuarios/Org, Ingesta, Diagnóstico, Reportes)
    const adminMenuMvpCategories: NavCategory[] = useMemo(() => [
        {
            id: 'centro-control', title: 'Centro de Control', icon: <DashboardIcon fontSize="small" />, items: [
                { text: 'Mission Control', path: '/admin/mission-control', icon: <DashboardIcon fontSize="small" />, allowedRoles: [UserRole.ADMIN] },
                { text: 'Centro de Mando', path: '/command-center', icon: <DashboardIcon fontSize="small" />, allowedRoles: [UserRole.ADMIN] },
                { text: 'Panel de Control', path: '/dashboard', icon: <DashboardIcon fontSize="small" />, allowedRoles: [UserRole.ADMIN] },
                { text: 'Gestión de Datos', path: '/admin/operations', icon: <TvIcon fontSize="small" />, allowedRoles: [UserRole.ADMIN] },
            ]
        },
        {
            id: 'vehiculos', title: 'Vehículos', icon: <VehiclesIcon fontSize="small" />, items: [
                { text: 'Vehículos', path: '/vehicles', icon: <VehiclesIcon fontSize="small" />, allowedRoles: [UserRole.ADMIN] },
            ]
        },
        {
            id: 'geofences', title: 'Geofences', icon: <GeofenceIcon fontSize="small" />, items: [
                { text: 'Geocercas', path: '/geofences', icon: <GeofenceIcon fontSize="small" />, allowedRoles: [UserRole.ADMIN] },
            ]
        },
        {
            id: 'usuarios-org', title: 'Usuarios/Org', icon: <ManagementIcon fontSize="small" />, items: [
                { text: 'Administración', path: '/administration', icon: <ManagementIcon fontSize="small" />, allowedRoles: [UserRole.ADMIN] },
                { text: 'Config. Sistema', path: '/admin', icon: <AdminIcon fontSize="small" />, allowedRoles: [UserRole.ADMIN] },
            ]
        },
        {
            id: 'ingesta', title: 'Ingesta', icon: <CloudUploadIcon fontSize="small" />, items: [
                { text: 'Subir Archivos', path: '/upload', icon: <CloudUploadIcon fontSize="small" />, allowedRoles: [UserRole.ADMIN] },
                { text: 'Ingesta Automática', path: '/ingestion', icon: <AssessmentIcon fontSize="small" />, allowedRoles: [UserRole.ADMIN, UserRole.MANAGER] },
            ]
        },
        {
            id: 'operaciones', title: 'Operaciones', icon: <OperationsIcon fontSize="small" />, items: [
                { text: 'Operaciones', path: '/operations', icon: <OperationsIcon fontSize="small" />, allowedRoles: [UserRole.ADMIN] },
                { text: 'Alertas', path: '/alerts', icon: <BellIcon fontSize="small" />, allowedRoles: [UserRole.ADMIN] },
                { text: 'Reportes', path: '/reports', icon: <ReportIcon fontSize="small" />, allowedRoles: [UserRole.ADMIN] },
                { text: 'Analytics', path: '/analytics', icon: <AnalyticsIcon fontSize="small" />, allowedRoles: [UserRole.ADMIN] },
            ]
        },
        {
            id: 'diagnostico', title: 'Diagnóstico', icon: <DiagnosticsIcon fontSize="small" />, items: [
                { text: 'Diagnósticos', path: '/diagnostics', icon: <DiagnosticsIcon fontSize="small" />, allowedRoles: [UserRole.ADMIN] },
                { text: 'Observabilidad', path: '/observability', icon: <ObservabilityIcon fontSize="small" />, allowedRoles: [UserRole.ADMIN] },
                { text: 'Estado del sistema', path: '/system-status', icon: <SystemStatusIcon fontSize="small" />, allowedRoles: [UserRole.ADMIN] },
                // T9-03: pipeline monitoring accesible desde el Menú (antes URL-only)
                { text: 'Pipeline Status', path: '/admin/pipeline-status', icon: <DiagnosticsIcon fontSize="small" />, allowedRoles: [UserRole.ADMIN, UserRole.MANAGER] },
                { text: 'Pipeline Audit', path: '/admin/pipeline-audit', icon: <AnalyticsIcon fontSize="small" />, allowedRoles: [UserRole.ADMIN, UserRole.MANAGER] },
                { text: 'Test Checklist', path: '/test-checklist', icon: <DiagnosticsIcon fontSize="small" />, allowedRoles: [UserRole.ADMIN, UserRole.MANAGER] },
            ]
        },
    ], []);

    const filteredAdminMenuMvp = useMemo(() => {
        if (!isAdmin) return [];
        return adminMenuMvpCategories
            .map(cat => ({
                ...cat,
                items: cat.items.filter(item => {
                    if (HIDE_MENU_PATHS.includes(item.path)) return false;
                    if (item.allowedRoles && user?.role && !item.allowedRoles.includes(user.role as UserRole)) return false;
                    if (item.requiredPermission && !hasPermission(item.requiredPermission)) return false;
                    return true;
                })
            }))
            .filter(cat => cat.items.length > 0);
    }, [isAdmin, adminMenuMvpCategories, user?.role, hasPermission]);

    // ✅ Menú ADMIN siempre visible (CMadrid)
    const useCategorizedMenu = isAdmin;

    // Para ADMIN: en barra solo Inicio + Panel + Menú (el resto va dentro del dropdown "Menú")
    const barCategories = useMemo(() => {
        if (!useCategorizedMenu) return [];
        const idsInBar = ['inicio', 'panel', 'admin-ingestion', 'admin-test', 'admin-ideas'];
        return filteredNavCategories.filter(c => idsInBar.includes(c.id));
    }, [useCategorizedMenu, filteredNavCategories]);
    // M3-4: Dropdown "Menú" para ADMIN muestra exactamente las 6 categorías MVP
    const menuOnlyCategories = useMemo(() => {
        if (!useCategorizedMenu) return [];
        if (filteredAdminMenuMvp.length > 0) return filteredAdminMenuMvp;
        const idsInBar = ['inicio', 'panel', 'admin-ingestion', 'admin-test', 'admin-ideas'];
        return filteredNavCategories.filter(c => !idsInBar.includes(c.id));
    }, [useCategorizedMenu, filteredAdminMenuMvp, filteredNavCategories]);

    // Navegación para dispositivos móviles: AppBar con hamburguesa + Drawer
    const mobileNavigation = (
        <>
            {/* AppBar fija con botón hamburguesa (3 rayas) */}
            <AppBar
                position="fixed"
                elevation={0}
                sx={{
                    backgroundColor: '#1e3a8a',
                    height: 60,
                    top: 0,
                    left: 0,
                    right: 0,
                    zIndex: 1100
                }}
            >
                <Toolbar sx={{ minHeight: '60px !important', px: 1.5, gap: 1 }}>
                    <IconButton
                        color="inherit"
                        edge="start"
                        onClick={onToggle}
                        sx={{ minWidth: 44, minHeight: 44 }}
                        aria-label="Abrir menú de navegación"
                    >
                        <MenuIcon />
                    </IconButton>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, flex: 1 }}>
                        <LogoIcon color="inherit" sx={{ fontSize: 24 }} />
                        <Typography variant="h6" component="span" sx={{ fontWeight: 600, fontSize: '1rem' }}>
                            {t('DobackSoft_1')}
                        </Typography>
                    </Box>
                </Toolbar>
            </AppBar>
            <Drawer
                anchor="left"
                open={isOpen}
                onClose={onToggle}
            sx={{
                '& .MuiDrawer-paper': { width: 'min(280px, 85vw)', bgcolor: 'background.paper' },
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
                {canSwitchRole && (
                    <MenuItem
                        onClick={() => { onToggle(); handleSwitchRole(); }}
                        disabled={isSwitchingRole}
                        dense
                    >
                        <ListItemIcon>
                            <SwapHorizIcon fontSize="small" />
                        </ListItemIcon>
                        <ListItemText
                            primary={isSwitchingRole ? 'Cambiando...' : (isTemporaryManager ? 'Volver a ADMIN' : 'Ver como MANAGER')}
                            primaryTypographyProps={{ fontSize: '0.85rem' }}
                        />
                    </MenuItem>
                )}
                {isAdminReal && (
                    <MenuItem
                        onClick={async () => { onToggle(); setIsTogglingMaintenance(true); try { await setMaintenanceEnabled(!maintenanceEnabled); } finally { setIsTogglingMaintenance(false); } }}
                        disabled={isTogglingMaintenance}
                        dense
                    >
                        <ListItemIcon>
                            <MaintenanceIcon fontSize="small" />
                        </ListItemIcon>
                        <ListItemText
                            primary={isTogglingMaintenance ? 'Actualizando...' : (maintenanceEnabled ? 'Desactivar modo mantenimiento' : 'Activar modo mantenimiento')}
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
            </Box>
        </Drawer>
        </>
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
                            {/* Elementos en barra: Inicio, Panel, Ingesta, Test, Ideas, Menú */}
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
                                    color: mainMenuAnchor ? '#fbbf24' : '#ffffff',
                                    fontWeight: mainMenuAnchor ? 600 : 500,
                                    cursor: 'pointer',
                                    '& .MuiTab-iconWrapper': { color: mainMenuAnchor ? '#fbbf24' : '#ffffff' },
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
                        open={!!mainMenuAnchor}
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

                {/* Tour — solo en modo EVALUACION */}
                {viewMode === 'EVALUACION' && hasTour && (
                    <Tooltip title="Tour guiado">
                        <IconButton
                            onClick={() => startTour()}
                            size="small"
                            sx={{ ml: 1 }}
                            aria-label="Iniciar tour"
                        >
                            <HelpOutlineIcon sx={{ color: '#ffffff' }} fontSize="small" />
                        </IconButton>
                    </Tooltip>
                )}

                {/* M5-2: Centro de notificaciones — badge y lista */}
                <Tooltip title="Notificaciones">
                    <IconButton
                        onClick={(e) => setNotifMenuAnchor(e.currentTarget)}
                        size="small"
                        sx={{ ml: 1 }}
                        aria-label={`Notificaciones${unreadCount > 0 ? `, ${unreadCount} sin leer` : ''}`}
                    >
                        <Badge badgeContent={unreadCount} color="error">
                            <BellIcon sx={{ color: '#ffffff' }} fontSize="small" />
                        </Badge>
                    </IconButton>
                </Tooltip>

                <Tooltip title={isCancellingRequests ? 'Cancelando carga…' : 'Refrescar (cancelar carga actual)'}>
                    <span>
                        <IconButton
                            onClick={handleCancelAndRefresh}
                            size="small"
                            sx={{ ml: 0.5 }}
                            aria-label="Refrescar"
                            disabled={isCancellingRequests}
                        >
                            <RefreshIcon sx={{ color: isCancellingRequests ? '#94a3b8' : '#ffffff' }} fontSize="small" />
                        </IconButton>
                    </span>
                </Tooltip>

                {viewMode === 'EVALUACION' && hasTVWallForPath(location.pathname) && (
                    <Tooltip title={isTVWall ? 'Salir TV Wall' : 'Modo TV Wall'}>
                        <IconButton
                            onClick={() => toggleTVWall(isTVWall ? undefined : location.pathname)}
                            size="small"
                            sx={{ ml: 0.5 }}
                            aria-label={isTVWall ? 'Salir TV Wall' : 'Modo TV Wall'}
                        >
                            <TvIcon sx={{ color: isTVWall ? '#fbbf24' : '#ffffff' }} fontSize="small" />
                        </IconButton>
                    </Tooltip>
                )}

                <Menu
                    anchorEl={notifMenuAnchor}
                    open={!!notifMenuAnchor}
                    onClose={() => setNotifMenuAnchor(null)}
                    anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
                    transformOrigin={{ vertical: 'top', horizontal: 'right' }}
                    PaperProps={{ sx: { minWidth: 320, maxHeight: 360 } }}
                >
                    {notifications.length === 0 && (
                        <MenuItem disabled>
                            <ListItemText primary="Sin notificaciones" primaryTypographyProps={{ fontSize: '0.85rem' }} />
                        </MenuItem>
                    )}
                    {notifications.slice(0, 20).map((n) => (
                        <MenuItem
                            key={n.id}
                            dense
                            onClick={() => { markAsRead(n.id); }}
                            sx={{ opacity: n.status === 'READ' ? 0.8 : 1 }}
                        >
                            <ListItemText
                                primary={n.message}
                                secondary={n.createdAt ? new Date(n.createdAt).toLocaleString() : ''}
                                primaryTypographyProps={{ fontSize: '0.85rem' }}
                                secondaryTypographyProps={{ fontSize: '0.75rem' }}
                            />
                        </MenuItem>
                    ))}
                    {notifications.length > 0 && (
                        <>
                            {unreadCount > 0 && (
                                <MenuItem
                                    dense
                                    onClick={() => markAllAsRead()}
                                    sx={{ borderTop: 1, borderColor: 'divider', justifyContent: 'center' }}
                                >
                                    <ListItemText primary="Marcar todas como leídas" primaryTypographyProps={{ fontSize: '0.85rem' }} />
                                </MenuItem>
                            )}
                            <MenuItem
                                dense
                                onClick={() => { setNotifMenuAnchor(null); navigate('/notificaciones'); }}
                                sx={{ justifyContent: 'center' }}
                            >
                                <ListItemText primary="Ver historial" primaryTypographyProps={{ fontSize: '0.85rem' }} />
                            </MenuItem>
                        </>
                    )}
                    {notifications.length === 0 && (
                        <MenuItem
                            dense
                            onClick={() => { setNotifMenuAnchor(null); navigate('/notificaciones'); }}
                            sx={{ justifyContent: 'center' }}
                        >
                            <ListItemText primary="Ver historial" primaryTypographyProps={{ fontSize: '0.85rem' }} />
                        </MenuItem>
                    )}
                </Menu>

                {/* Perfil de usuario */}
                <Tooltip title={user?.name || 'Usuario'}>
                    <IconButton
                        onClick={handleUserMenuOpen}
                        size="small"
                        sx={{ ml: 1 }}
                        aria-controls={userMenuAnchor ? 'user-menu' : undefined}
                        aria-haspopup="true"
                        aria-expanded={userMenuAnchor ? 'true' : undefined}
                    >
                        <Avatar sx={{ width: 30, height: 30, bgcolor: theme.palette.primary.main }}>
                            {user?.name?.charAt(0) || 'U'}
                        </Avatar>
                    </IconButton>
                </Tooltip>

                <Menu
                    id="user-menu"
                    anchorEl={userMenuAnchor}
                    open={!!userMenuAnchor}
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
                    {/* Cambio de rol temporal - Solo ADMIN (o volver a ADMIN si está en rol temporal) */}
                    {canSwitchRole && (
                        <MenuItem onClick={handleSwitchRole} disabled={isSwitchingRole} dense>
                            <ListItemIcon>
                                <SwapHorizIcon fontSize="small" />
                            </ListItemIcon>
                            <ListItemText
                                primary={isSwitchingRole ? 'Cambiando...' : (isTemporaryManager ? 'Volver a ADMIN' : 'Ver como MANAGER')}
                                primaryTypographyProps={{ fontSize: '0.85rem' }}
                            />
                        </MenuItem>
                    )}
                    {/* Modo mantenimiento - Solo ADMIN real */}
                    {isAdminReal && (
                        <MenuItem onClick={handleToggleMaintenance} disabled={isTogglingMaintenance} dense>
                            <ListItemIcon>
                                <MaintenanceIcon fontSize="small" />
                            </ListItemIcon>
                            <ListItemText
                                primary={isTogglingMaintenance ? 'Actualizando...' : (maintenanceEnabled ? 'Desactivar modo mantenimiento' : 'Activar modo mantenimiento')}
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