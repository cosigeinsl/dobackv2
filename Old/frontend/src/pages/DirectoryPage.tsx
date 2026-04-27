import AdminIcon from '@mui/icons-material/AdminPanelSettings';
import AssessmentIcon from '@mui/icons-material/Assessment';
import ReportIcon from '@mui/icons-material/Assignment';
import OperationsIcon from '@mui/icons-material/Build';
import CloudUploadIcon from '@mui/icons-material/CloudUpload';
import CompareIcon from '@mui/icons-material/Compare';
import DashboardIcon from '@mui/icons-material/Dashboard';
import HomeIcon from '@mui/icons-material/Home';
import GeofenceIcon from '@mui/icons-material/LocationOn';
import ProfileIcon from '@mui/icons-material/ManageAccounts';
import TelemetryIcon from '@mui/icons-material/Memory';
import KnowledgeIcon from '@mui/icons-material/MenuBook';
import ObservabilityIcon from '@mui/icons-material/MonitorHeart';
import AlertsIcon from '@mui/icons-material/Notifications';
import AIIcon from '@mui/icons-material/Psychology';
import RouteIcon from '@mui/icons-material/Route';
import FormacionIcon from '@mui/icons-material/School';
import SettingsIcon from '@mui/icons-material/Settings';
import StabilityIcon from '@mui/icons-material/ShowChart';
import SpeedIcon from '@mui/icons-material/Speed';
import TimerIcon from '@mui/icons-material/Timer';
import UploadIcon from '@mui/icons-material/Upload';
import VisorIcon from '@mui/icons-material/Visibility';
import Box from '@mui/material/Box';
import Chip from '@mui/material/Chip';
import Typography from '@mui/material/Typography';
import { useTheme } from '@mui/material/styles';
import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { logger } from '../utils/logger';

// ---------- Tipos ----------
interface DirectoryItem {
    title: string;
    description: string;
    path: string;
    icon: React.ReactElement;
    status: 'active' | 'beta' | 'coming';
}

interface DirectoryCategory {
    title: string;
    color: string;       // color principal de la categoria
    bgColor: string;     // fondo de la cabecera
    items: DirectoryItem[];
}

// ---------- Datos del directorio ----------
const DIRECTORY: DirectoryCategory[] = [
    {
        title: 'Panel de Control',
        color: '#1e3a8a',
        bgColor: '#dbeafe',
        items: [
            {
                title: 'KPIs Ejecutivos',
                description: 'Metricas principales: horas, km, rotativo, incidencias y claves operacionales.',
                path: '/dashboard',
                icon: <DashboardIcon />,
                status: 'active'
            },
            {
                title: 'Estados & Tiempos',
                description: 'Graficos de distribucion temporal y estados operacionales por vehiculo.',
                path: '/dashboard/estados-tiempos',
                icon: <TimerIcon />,
                status: 'active'
            },
            {
                title: 'Puntos Negros',
                description: 'Zonas criticas con alta concentracion de incidencias sobre mapa.',
                path: '/dashboard/puntos-negros',
                icon: <GeofenceIcon />,
                status: 'active'
            },
            {
                title: 'Velocidad',
                description: 'Analisis de velocidades por tramo, excesos y patrones.',
                path: '/dashboard/velocidad',
                icon: <SpeedIcon />,
                status: 'active'
            },
            {
                title: 'Sesiones y Recorridos',
                description: 'Vista simplificada de sesiones de conduccion con metricas clave.',
                path: '/dashboard/sesiones',
                icon: <RouteIcon />,
                status: 'active'
            },
            {
                title: 'Visor Operativo',
                description: 'Reproduccion de recorridos GPS con timeline y eventos en tiempo real.',
                path: '/dashboard/visor-operativo',
                icon: <VisorIcon />,
                status: 'active'
            }
        ]
    },
    {
        title: 'Analisis de Flota',
        color: '#0f766e',
        bgColor: '#ccfbf1',
        items: [
            {
                title: 'Estabilidad',
                description: 'Indice SI, eventos criticos, comparativas y exportacion PDF.',
                path: '/stability',
                icon: <StabilityIcon />,
                status: 'active'
            },
            {
                title: 'Telemetria CAN/GPS',
                description: 'Datos CAN, mapa GPS, alarmas configurables y comparador.',
                path: '/telemetry',
                icon: <TelemetryIcon />,
                status: 'active'
            }
        ]
    },
    {
        title: 'Inteligencia Artificial',
        color: '#7c3aed',
        bgColor: '#ede9fe',
        items: [
            {
                title: 'Copiloto IA',
                description: 'Chat IA, patrones detectados, recomendaciones y reportes automaticos.',
                path: '/ai',
                icon: <AIIcon />,
                status: 'beta'
            }
        ]
    },
    {
        title: 'Geofences',
        color: '#b45309',
        bgColor: '#fef3c7',
        items: [
            {
                title: 'Gestion de Geocercas',
                description: 'CRUD de zonas, eventos entrada/salida y alertas automaticas.',
                path: '/geofences',
                icon: <GeofenceIcon />,
                status: 'active'
            }
        ]
    },
    {
        title: 'Datos y Carga',
        color: '#0369a1',
        bgColor: '#e0f2fe',
        items: [
            {
                title: 'Subir Archivos',
                description: 'Carga manual de archivos Doback (.dat/.csv) con validacion.',
                path: '/upload',
                icon: <CloudUploadIcon />,
                status: 'active'
            },
            {
                title: 'Ingesta Automatica',
                description: 'Monitorizacion de la ingesta automatica FTP y estado de procesado.',
                path: '/ingestion',
                icon: <AssessmentIcon />,
                status: 'active'
            }
        ]
    },
    {
        title: 'Operaciones',
        color: '#dc2626',
        bgColor: '#fee2e2',
        items: [
            {
                title: 'Operaciones',
                description: 'Eventos, calendario de mantenimiento y tareas operativas.',
                path: '/operations',
                icon: <OperationsIcon />,
                status: 'active'
            },
            {
                title: 'Alertas',
                description: 'Reglas configurables, notificaciones y severidad por vehiculo.',
                path: '/alerts',
                icon: <AlertsIcon />,
                status: 'active'
            }
        ]
    },
    {
        title: 'Reportes',
        color: '#4338ca',
        bgColor: '#e0e7ff',
        items: [
            {
                title: 'Reportes',
                description: 'Generacion y descarga de reportes PDF con metricas y graficas.',
                path: '/reports',
                icon: <ReportIcon />,
                status: 'active'
            }
        ]
    },
    {
        title: 'Formacion',
        color: '#9333ea',
        bgColor: '#f3e8ff',
        items: [
            {
                title: 'Visor de Formacion',
                description: 'Reproduccion de sesiones con linea temporal y mapa para formadores.',
                path: '/formacion/visor',
                icon: <FormacionIcon />,
                status: 'active'
            },
            {
                title: 'Casos de Estudio',
                description: 'Biblioteca de casos guardados para analisis y ensenanza.',
                path: '/formacion/casos',
                icon: <KnowledgeIcon />,
                status: 'active'
            },
            {
                title: 'Comparador',
                description: 'Comparacion lado a lado de sesiones de estabilidad.',
                path: '/formacion/comparador',
                icon: <CompareIcon />,
                status: 'active'
            },
            {
                title: 'Subida Manual',
                description: 'Carga de archivos especifica para el modulo de formacion.',
                path: '/formacion/subida-manual',
                icon: <UploadIcon />,
                status: 'active'
            }
        ]
    },
    {
        title: 'Administracion y Sistema',
        color: '#475569',
        bgColor: '#f1f5f9',
        items: [
            {
                title: 'Administracion',
                description: 'Gestion de usuarios, organizaciones y parques.',
                path: '/administration',
                icon: <SettingsIcon />,
                status: 'active'
            },
            {
                title: 'Configuracion Sistema',
                description: 'Parametros globales, variables de entorno y ajustes avanzados.',
                path: '/admin',
                icon: <AdminIcon />,
                status: 'active'
            },
            {
                title: 'Observabilidad',
                description: 'Metricas internas del sistema, latencias y estado de servicios.',
                path: '/observability',
                icon: <ObservabilityIcon />,
                status: 'active'
            },
            {
                title: 'Base de Conocimiento',
                description: 'Documentacion tecnica, guias y referencia del sistema.',
                path: '/knowledge-base',
                icon: <KnowledgeIcon />,
                status: 'active'
            }
        ]
    },
    {
        title: 'Mi Cuenta',
        color: '#64748b',
        bgColor: '#f8fafc',
        items: [
            {
                title: 'Perfil',
                description: 'Datos personales, cambio de contrasena y preferencias.',
                path: '/profile',
                icon: <ProfileIcon />,
                status: 'active'
            }
        ]
    }
];

// ---------- Helpers ----------
const statusConfig: Record<string, { label: string; color: 'success' | 'warning' | 'default' }> = {
    active: { label: 'Activo', color: 'success' },
    beta: { label: 'Beta', color: 'warning' },
    coming: { label: 'Proximamente', color: 'default' }
};

// ---------- Componente ----------
const DirectoryPage: React.FC = () => {
    const _theme = useTheme();
    const navigate = useNavigate();
    const { user } = useAuth();

    const handleNavigate = (path: string) => {
        logger.info('DirectoryPage: Navegando a', { path });
        navigate(path);
    };

    return (
        <Box sx={{
            width: '100%',
            minHeight: '100%',
            backgroundColor: '#f8fafc',
            pb: 4
        }}>
            {/* Cabecera */}
            <Box sx={{
                background: 'linear-gradient(135deg, #1e3a8a 0%, #3b82f6 100%)',
                color: 'white',
                px: { xs: 2, sm: 4 },
                py: 3,
                mb: 3
            }}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, mb: 0.5 }}>
                    <HomeIcon sx={{ fontSize: '1.8rem' }} />
                    <Typography variant="h5" fontWeight={700}>
                        Directorio del Sistema
                    </Typography>
                </Box>
                <Typography variant="body2" sx={{ opacity: 0.85, ml: 0.5 }}>
                    Bienvenido, {user?.name || 'Administrador'}. Aqui tienes un mapa completo de todos los modulos disponibles.
                </Typography>
            </Box>

            {/* Grid de categorias */}
            <Box sx={{ px: { xs: 1.5, sm: 3 }, display: 'flex', flexDirection: 'column', gap: 3 }}>
                {DIRECTORY.map((category) => (
                    <Box
                        key={category.title}
                        sx={{
                            borderRadius: '12px',
                            border: '1px solid #e2e8f0',
                            overflow: 'hidden',
                            backgroundColor: '#ffffff',
                            boxShadow: '0 1px 3px rgba(0,0,0,0.06)'
                        }}
                    >
                        {/* Cabecera de categoria */}
                        <Box sx={{
                            backgroundColor: category.bgColor,
                            borderBottom: `2px solid ${category.color}20`,
                            px: 2.5,
                            py: 1.5,
                            display: 'flex',
                            alignItems: 'center',
                            gap: 1
                        }}>
                            <Box sx={{
                                width: 8,
                                height: 8,
                                borderRadius: '50%',
                                backgroundColor: category.color,
                                flexShrink: 0
                            }} />
                            <Typography
                                variant="subtitle1"
                                fontWeight={700}
                                sx={{ color: category.color, fontSize: '0.9rem', textTransform: 'uppercase', letterSpacing: '0.5px' }}
                            >
                                {category.title}
                            </Typography>
                            <Chip
                                label={`${category.items.length}`}
                                size="small"
                                sx={{
                                    height: 20,
                                    fontSize: '0.7rem',
                                    fontWeight: 700,
                                    backgroundColor: `${category.color}15`,
                                    color: category.color,
                                    border: `1px solid ${category.color}30`
                                }}
                            />
                        </Box>

                        {/* Items de la categoria */}
                        <Box sx={{
                            display: 'grid',
                            gridTemplateColumns: {
                                xs: '1fr',
                                sm: 'repeat(2, 1fr)',
                                md: 'repeat(3, 1fr)',
                                lg: 'repeat(4, 1fr)'
                            },
                            gap: 0
                        }}>
                            {category.items.map((item, _idx) => {
                                const status = statusConfig[item.status];
                                const isDisabled = item.status === 'coming';

                                return (
                                    <Box
                                        key={item.path}
                                        onClick={() => !isDisabled && handleNavigate(item.path)}
                                        sx={{
                                            display: 'flex',
                                            alignItems: 'flex-start',
                                            gap: 1.5,
                                            px: 2.5,
                                            py: 2,
                                            cursor: isDisabled ? 'default' : 'pointer',
                                            opacity: isDisabled ? 0.5 : 1,
                                            borderRight: '1px solid #f1f5f9',
                                            borderBottom: '1px solid #f1f5f9',
                                            transition: 'all 0.15s ease',
                                            '&:hover': isDisabled ? {} : {
                                                backgroundColor: `${category.color}08`,
                                                transform: 'translateY(-1px)',
                                                boxShadow: `0 2px 8px ${category.color}15`
                                            }
                                        }}
                                    >
                                        {/* Icono */}
                                        <Box sx={{
                                            width: 40,
                                            height: 40,
                                            borderRadius: '10px',
                                            backgroundColor: `${category.color}12`,
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'center',
                                            flexShrink: 0,
                                            color: category.color,
                                            '& .MuiSvgIcon-root': { fontSize: '1.3rem' }
                                        }}>
                                            {item.icon}
                                        </Box>

                                        {/* Texto */}
                                        <Box sx={{ flex: 1, minWidth: 0 }}>
                                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, mb: 0.25 }}>
                                                <Typography
                                                    variant="body2"
                                                    fontWeight={700}
                                                    sx={{
                                                        color: '#1e293b',
                                                        fontSize: '0.8rem',
                                                        lineHeight: 1.3
                                                    }}
                                                >
                                                    {item.title}
                                                </Typography>
                                                {item.status !== 'active' && (
                                                    <Chip
                                                        label={status.label}
                                                        color={status.color}
                                                        size="small"
                                                        sx={{
                                                            height: 18,
                                                            fontSize: '0.6rem',
                                                            fontWeight: 600
                                                        }}
                                                    />
                                                )}
                                            </Box>
                                            <Typography
                                                variant="caption"
                                                sx={{
                                                    color: '#64748b',
                                                    fontSize: '0.7rem',
                                                    lineHeight: 1.4,
                                                    display: '-webkit-box',
                                                    WebkitLineClamp: 2,
                                                    WebkitBoxOrient: 'vertical',
                                                    overflow: 'hidden'
                                                }}
                                            >
                                                {item.description}
                                            </Typography>
                                        </Box>
                                    </Box>
                                );
                            })}
                        </Box>
                    </Box>
                ))}
            </Box>
        </Box>
    );
};

export default DirectoryPage;
