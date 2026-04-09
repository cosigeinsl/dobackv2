import AddIcon from '@mui/icons-material/Add';
import AssessmentIcon from '@mui/icons-material/Assessment';
import ReportIcon from '@mui/icons-material/Assignment';
import DownloadIcon from '@mui/icons-material/Download';
import HistoryIcon from '@mui/icons-material/History';
import MapIcon from '@mui/icons-material/Map';
import ScheduleIcon from '@mui/icons-material/Schedule';
import ScienceIcon from '@mui/icons-material/Science';
import SettingsIcon from '@mui/icons-material/Settings';
import SpeedIcon from '@mui/icons-material/Speed';
import ViewIcon from '@mui/icons-material/Visibility';
import AlertIcon from '@mui/icons-material/Warning';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Checkbox from '@mui/material/Checkbox';
import Chip from '@mui/material/Chip';
import CircularProgress from '@mui/material/CircularProgress';
import Container from '@mui/material/Container';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import FormControl from '@mui/material/FormControl';
import FormControlLabel from '@mui/material/FormControlLabel';
import FormGroup from '@mui/material/FormGroup';
import Grid from '@mui/material/Grid';
import IconButton from '@mui/material/IconButton';
import InputLabel from '@mui/material/InputLabel';
import List from '@mui/material/List';
import ListItem from '@mui/material/ListItem';
import ListItemText from '@mui/material/ListItemText';
import MenuItem from '@mui/material/MenuItem';
import Paper from '@mui/material/Paper';
import Select from '@mui/material/Select';
import Stack from '@mui/material/Stack';
import Tab from '@mui/material/Tab';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import Tabs from '@mui/material/Tabs';
import TextField from '@mui/material/TextField';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import { isAxiosError } from 'axios';
import React, { memo, useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { API_CONFIG, REPORTS_ENDPOINTS } from '../config/api';
import { useGlobalFilters } from '../hooks/useGlobalFilters';
import { useResponsive } from '../hooks/useResponsive';
import { api, apiService } from '../services/api';
import { logger } from '../utils/logger';

// Rutas amigables por tab
const REPORTS_TAB_ROUTES: Record<number, string> = {
    0: '/reports/generar',
    1: '/reports/automatico',
    2: '/reports/plantillas',
    3: '/reports/historial',
};
const REPORTS_PATH_TO_TAB: Record<string, number> = {
    '/reports': 0,
    '/reports/generar': 0,
    '/reports/automatico': 1,
    '/reports/plantillas': 2,
    '/reports/historial': 3,
};

// Interfaces combinadas
interface TabPanelProps {
    children?: React.ReactNode;
    index: number;
    value: number;
}

interface ReportTemplate {
    id: string;
    name: string;
    description: string;
    icon: React.ReactNode;
    category: 'emergency' | 'operational' | 'maintenance' | 'compliance';
    estimatedTime: string;
    parameters: ReportParameter[];
}

interface ReportParameter {
    name: string;
    type: 'date' | 'vehicle' | 'boolean' | 'select';
    label: string;
    required: boolean;
    options?: string[];
    defaultValue?: string | boolean;
}

/** Valores del formulario de parámetros al generar un reporte manual */
type ReportParamFormValue = string | boolean;

interface GeneratedReport {
    id: string;
    name: string;
    type: string;
    status: 'PENDING' | 'READY' | 'FAILED';
    createdAt: string;
    expiresAt: string;
    sizeBytes: number;
    downloadUrl?: string;
    parameters: Record<string, unknown>;
    isAutomated?: boolean;
}

/** Fila devuelta por GET /api/reports (campos opcionales según backend) */
interface BackendReportRow {
    id: string;
    title?: string;
    type?: string;
    status?: string;
    created_at?: string | Date;
    expires_at?: string | Date | null;
    file_size?: number;
    file_path?: string;
    parameters?: Record<string, unknown>;
    params?: Record<string, unknown>;
    isAutomated?: boolean;
}

function coerceApiDateString(value: unknown): string {
    if (value === null || value === undefined) return '';
    if (typeof value === 'string') return value;
    if (value instanceof Date) return value.toISOString();
    if (typeof value === 'object' && value !== null && 'toISOString' in value) {
        const fn = (value as { toISOString?: () => string }).toISOString;
        if (typeof fn === 'function') {
            try {
                return fn.call(value);
            } catch {
                return '';
            }
        }
    }
    return '';
}

interface AutomatedTemplate {
    id: string;
    name: string;
    description: string;
    reportTemplates: string[]; // IDs de reportes a incluir
    frequency: 'daily' | 'weekly' | 'monthly';
    recipients: string[];
    enabled: boolean;
    lastSent?: string;
    nextScheduled?: string;
}

function TabPanel(props: TabPanelProps) {
    const { children, value, index, ...other } = props;
    return (
        <div
            role="tabpanel"
            hidden={value !== index}
            id={`reports-tabpanel-${index}`}
            aria-labelledby={`reports-tab-${index}`}
            {...other}
        >
            {value === index && (
                <Box sx={{ p: 3 }}>
                    {children}
                </Box>
            )}
        </div>
    );
}

const ReportesUnificadosPage: React.FC = () => {
    const { isMobileOrTablet: isMobile } = useResponsive();
    const location = useLocation();
    const navigate = useNavigate();
    const pathTab = REPORTS_PATH_TO_TAB[location.pathname] ?? 0;
    const [activeTab, setActiveTab] = useState(pathTab);

    // Estados para reportes manuales
    const [reports, setReports] = useState<GeneratedReport[]>([]);
    const [selectedTemplate, setSelectedTemplate] = useState<ReportTemplate | null>(null);
    const [reportParams, setReportParams] = useState<Record<string, ReportParamFormValue>>({});
    const [generatingReport, setGeneratingReport] = useState(false);
    const [showGenerateDialog, setShowGenerateDialog] = useState(false);

    // Estados para reportes automáticos
    const [automatedTemplates, setAutomatedTemplates] = useState<AutomatedTemplate[]>([]);
    const [showAutoTemplateDialog, setShowAutoTemplateDialog] = useState(false);
    const [selectedAutoTemplate, setSelectedAutoTemplate] = useState<AutomatedTemplate | null>(null);
    const [newTemplateForm, setNewTemplateForm] = useState({
        name: '',
        description: '',
        frequency: 'weekly' as 'weekly' | 'monthly',
        recipients: '',
        selectedReports: [] as string[]
    });

    // Estados para configuración automática
    const [enabled, setEnabled] = useState(false);
    const [frequency, setFrequency] = useState<'weekly' | 'monthly'>('weekly');
    const [recipients, setRecipients] = useState<string>('');
    const [saving, setSaving] = useState(false);
    const [alert, setAlert] = useState<{
        type: 'success' | 'error' | 'info';
        message: string;
    } | null>(null);

    // Estados comunes
    const [loading, setLoading] = useState(true);

    // Reporte organizacional: vehículos e incidencias
    const { vehicles: _rawOrgVehicles = [] } = useGlobalFilters();
    const orgVehicles = _rawOrgVehicles as Array<{ id: string; name?: string; identifier?: string }>;
    const [showOrgIncidentsDialog, setShowOrgIncidentsDialog] = useState(false);
    const [orgIncidentsFrom, setOrgIncidentsFrom] = useState('2025-10-01');
    const [orgIncidentsTo, setOrgIncidentsTo] = useState('2026-03-01');
    const [orgIncidentsSeverity, setOrgIncidentsSeverity] = useState<'all' | 'moderada_grave' | 'grave'>('all');
    const [orgIncidentsVehicleIds, setOrgIncidentsVehicleIds] = useState<string[]>([]);
    const [orgIncidentsLoading, setOrgIncidentsLoading] = useState(false);
    const [orgIncidentsResult, setOrgIncidentsResult] = useState<{ vehiclesCount?: number } | null>(null);
    const [orgIncidentsError, setOrgIncidentsError] = useState<string | null>(null);
    const [orgIncidentsPreview, setOrgIncidentsPreview] = useState<{ vehicles: number; severityFilter: string } | null>(null);
    const [orgIncidentsDetailStability, setOrgIncidentsDetailStability] = useState(false);
    const [orgIncidentsDetailSpeed, setOrgIncidentsDetailSpeed] = useState(false);
    const [orgIncidentsMonthly, setOrgIncidentsMonthly] = useState(false);
    const [showLabDialog, setShowLabDialog] = useState(false);
    const [labReport, setLabReport] = useState<{ from: string; to: string; vehicles: Array<{ vehicleName: string; speedingLab: Array<Record<string, unknown>> }> } | null>(null);
    const [labLoading, setLabLoading] = useState(false);
    const [labError, setLabError] = useState<string | null>(null);

    // Plantillas de reportes (igual que UnifiedReports)
    const reportTemplates: ReportTemplate[] = [
        // Estados & Tiempos
        {
            id: 'estados-tiempos-kpis',
            name: 'Reporte de Estados & Tiempos - Panel de Control',
            description: 'Análisis completo de KPIs de disponibilidad, tiempos de operación, eficiencia y rendimiento general',
            icon: <AssessmentIcon />,
            category: 'operational',
            estimatedTime: '2-3 minutos',
            parameters: [
                { name: 'startDate', type: 'date', label: 'Fecha Inicio', required: true },
                { name: 'endDate', type: 'date', label: 'Fecha Fin', required: true },
                { name: 'includeAvailability', type: 'boolean', label: 'Incluir Métricas de Disponibilidad', required: false, defaultValue: true },
                { name: 'includePerformance', type: 'boolean', label: 'Incluir Análisis de Rendimiento', required: false, defaultValue: true },
                { name: 'includeCosts', type: 'boolean', label: 'Incluir Análisis de Costes', required: false, defaultValue: true }
            ]
        },
        // Puntos Negros
        {
            id: 'puntos-negros-eventos',
            name: 'Reporte de Puntos Negros y Eventos Críticos',
            description: 'Identificación y análisis de zonas problemáticas, eventos críticos y patrones de riesgo',
            icon: <AlertIcon />,
            category: 'emergency',
            estimatedTime: '3-4 minutos',
            parameters: [
                { name: 'startDate', type: 'date', label: 'Fecha Inicio', required: true },
                { name: 'endDate', type: 'date', label: 'Fecha Fin', required: true },
                { name: 'severityLevel', type: 'select', label: 'Nivel de Severidad', required: false, options: ['Todos', 'Leve', 'Grave', 'Crítico'] },
                { name: 'includeMap', type: 'boolean', label: 'Incluir Mapa de Eventos', required: false, defaultValue: true },
                { name: 'includeRecommendations', type: 'boolean', label: 'Incluir Recomendaciones IA', required: false, defaultValue: true }
            ]
        },
        // Velocidad
        {
            id: 'analisis-velocidad',
            name: 'Análisis Avanzado de Velocidad',
            description: 'Estudio detallado de patrones de velocidad, aceleración y comportamiento de conducción',
            icon: <SpeedIcon />,
            category: 'operational',
            estimatedTime: '3-4 minutos',
            parameters: [
                { name: 'startDate', type: 'date', label: 'Fecha Inicio', required: true },
                { name: 'endDate', type: 'date', label: 'Fecha Fin', required: true },
                { name: 'vehicleId', type: 'select', label: 'Vehículo', required: false, options: ['Todos', 'DOBACK027', 'DOBACK015', 'DOBACK042'] },
                { name: 'includeViolations', type: 'boolean', label: 'Incluir Análisis de Excesos', required: false, defaultValue: true }
            ]
        },
        // Visor Operativo
        {
            id: 'sesiones-recorridos',
            name: 'Reporte de Visor Operativo',
            description: 'Análisis completo de sesiones de trabajo, rutas utilizadas y eficiencia de desplazamientos',
            icon: <MapIcon />,
            category: 'operational',
            estimatedTime: '3-4 minutos',
            parameters: [
                { name: 'startDate', type: 'date', label: 'Fecha Inicio', required: true },
                { name: 'endDate', type: 'date', label: 'Fecha Fin', required: true },
                { name: 'vehicleId', type: 'select', label: 'Vehículo', required: false, options: ['Todos', 'DOBACK027', 'DOBACK015', 'DOBACK042'] },
                { name: 'includeRoutes', type: 'boolean', label: 'Incluir Mapa de Rutas', required: false, defaultValue: true },
                { name: 'includeDistance', type: 'boolean', label: 'Incluir Análisis de Distancias', required: false, defaultValue: true }
            ]
        },
        // Reporte organizacional: vehículos e incidencias (estabilidad + velocidad)
        {
            id: 'org-vehicles-incidents',
            name: 'Reporte organizacional: vehículos e incidencias',
            description: 'Todos los vehículos de la organización con conteo de incidencias de estabilidad por tipo y duración acumulada de excesos de velocidad por tipo de vía',
            icon: <AssessmentIcon />,
            category: 'compliance',
            estimatedTime: 'Según volumen',
            parameters: [
                { name: 'from', type: 'date', label: 'Desde (YYYY-MM-DD)', required: true },
                { name: 'to', type: 'date', label: 'Hasta (YYYY-MM-DD)', required: true }
            ]
        }
    ];

    const mapBackendReportToGenerated = (r: BackendReportRow): GeneratedReport => {
        const created = coerceApiDateString(r.created_at);
        const exp = r.expires_at ? coerceApiDateString(r.expires_at) : '';
        const s = (r.status || '').toLowerCase();
        const status: 'PENDING' | 'READY' | 'FAILED' = s === 'ready' ? 'READY' : s === 'failed' ? 'FAILED' : 'PENDING';
        return {
            id: r.id,
            name: r.title || `Reporte ${r.id}`,
            type: r.type || 'dashboard',
            status,
            createdAt: created,
            expiresAt: exp,
            sizeBytes: r.file_size ?? 0,
            downloadUrl: r.file_path ? `/api/reports/download/${r.id}` : undefined,
            parameters: r.parameters ?? r.params ?? {},
            isAutomated: r.isAutomated
        };
    };

    // Cargar datos iniciales
    useEffect(() => {
        loadInitialData();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- mount-only init
    }, []);

    const loadInitialData = async () => {
        try {
            await loadConfig();
            await loadReports();
            await loadAutoTemplates();
        } catch (error) {
            logger.error('Error cargando datos iniciales', error);
        } finally {
            setLoading(false);
        }
    };

    const loadReports = async () => {
        try {
            const res = await apiService.get<BackendReportRow[]>('/api/reports');
            const list = Array.isArray(res.data) ? res.data : [];
            setReports(list.map(mapBackendReportToGenerated));
        } catch (error) {
            logger.error('Error cargando reportes', error);
            setReports([]);
        }
    };

    const loadAutoTemplates = async () => {
        try {
            const response = await apiService.get<AutomatedTemplate[]>('/api/automated-reports/templates');
            const list = Array.isArray(response.data) ? response.data : [];
            setAutomatedTemplates(list);
        } catch (error) {
            logger.error('Error cargando plantillas automáticas', error);
            setAutomatedTemplates([]);
        }
    };

    const loadConfig = async () => {
        try {
            const response = await apiService.get('/api/automated-reports/config');
            if (response.data) {
                const configData = response.data as { automatedReportsEnabled?: boolean; automatedReportsFrequency?: string; automatedReportsRecipients?: string[] };
                setEnabled(configData.automatedReportsEnabled || false);
                setFrequency((configData.automatedReportsFrequency || 'weekly') as 'weekly' | 'monthly');
                setRecipients(configData.automatedReportsRecipients?.join(', ') || '');
            }
        } catch (error) {
            logger.error('Error cargando configuración automática', error);
        }
    };

    useEffect(() => {
        setActiveTab(pathTab);
    }, [pathTab]);

    const handleTabChange = (_event: React.SyntheticEvent, newValue: number) => {
        setActiveTab(newValue);
        const route = REPORTS_TAB_ROUTES[newValue] ?? '/reports';
        navigate(route, { replace: true });
    };

    const handleGenerateReport = (template: ReportTemplate) => {
        if (template.id === 'org-vehicles-incidents') {
            setOrgIncidentsFrom('2025-10-01');
            setOrgIncidentsTo('2026-03-01');
            setOrgIncidentsSeverity('all');
            setOrgIncidentsVehicleIds([]);
            setOrgIncidentsResult(null);
            setOrgIncidentsError(null);
            setOrgIncidentsPreview(null);
            setOrgIncidentsDetailStability(false);
            setOrgIncidentsDetailSpeed(false);
            setOrgIncidentsMonthly(false);
            setShowOrgIncidentsDialog(true);
            return;
        }
        setSelectedTemplate(template);
        setReportParams({});
        setShowGenerateDialog(true);
    };

    const handleOrgIncidentsGenerate = async (withRecalculation = false) => {
        setOrgIncidentsLoading(true);
        setOrgIncidentsError(null);
        setOrgIncidentsResult(null);
        try {
            const body: {
                from: string;
                to: string;
                vehicleIds?: string[];
                skipRecalculation?: boolean;
                severity?: string;
                includeStabilityDetails?: boolean;
                includeSpeedDetails?: boolean;
                generateMonthly?: boolean;
            } = {
                from: orgIncidentsFrom,
                to: orgIncidentsTo,
                skipRecalculation: !withRecalculation,
                includeStabilityDetails: orgIncidentsDetailStability,
                includeSpeedDetails: orgIncidentsDetailSpeed,
                generateMonthly: orgIncidentsMonthly,
            };
            if (orgIncidentsVehicleIds.length > 0) {
                body.vehicleIds = orgIncidentsVehicleIds;
            }
            if (orgIncidentsSeverity !== 'all') {
                body.severity = orgIncidentsSeverity;
            }
            const response = await api.post(
                '/api/reports/org-vehicles-incidents-pdf',
                body,
                { responseType: 'blob', timeout: API_CONFIG.TIMEOUTS.REPORT_PDF }
            );
            const blob = response.data as Blob;
            const contentType = response.headers['content-type'] || '';
            const isZip = response.status === 200 && contentType.includes('application/zip');
            const isPdf = response.status === 200 && (contentType.includes('application/pdf') || (blob.size > 100 && blob.type !== 'application/json' && !isZip));
            if (isZip && blob && blob.size > 0) {
                const zipBlob = blob.type === 'application/zip' ? blob : new Blob([blob], { type: 'application/zip' });
                const url = URL.createObjectURL(zipBlob);
                const a = document.createElement('a');
                a.href = url;
                a.download = `reportes-${orgIncidentsFrom}-${orgIncidentsTo}.zip`;
                a.click();
                URL.revokeObjectURL(url);
                setOrgIncidentsResult({ vehiclesCount: 0 });
            } else if (isPdf && blob && blob.size > 0) {
                const suffix = withRecalculation ? '-recalculo-velocidad' : '';
                const fileName = `reporte-vehiculos-incidencias-${orgIncidentsFrom}-${orgIncidentsTo}${suffix}.pdf`;
                const pdfBlob = blob.type === 'application/pdf' ? blob : new Blob([blob], { type: 'application/pdf' });
                const url = URL.createObjectURL(pdfBlob);
                const a = document.createElement('a');
                a.href = url;
                a.download = fileName;
                a.click();
                URL.revokeObjectURL(url);
                setOrgIncidentsResult({ vehiclesCount: 0 });
            } else {
                const text = await blob.text();
                let msg = 'No se recibió un PDF válido';
                try {
                    const parsed = text ? JSON.parse(text) : null;
                    if (parsed?.error) msg = parsed.error;
                } catch {
                    if (text?.startsWith('{')) msg = text.substring(0, 200);
                }
                setOrgIncidentsError(msg);
            }
        } catch (err: unknown) {
            logger.error('Error generando PDF reporte org-vehicles-incidents', err);
            let msg = err instanceof Error ? err.message : 'Error al generar el PDF';
            if (isAxiosError(err)) {
                const data = err.response?.data;
                if (data instanceof Blob) {
                    try {
                        const text = await data.text();
                        const parsed = text ? JSON.parse(text) as { error?: string } | null : null;
                        if (parsed?.error) msg = parsed.error;
                    } catch {
                        if (data.type?.includes('json')) msg = 'Error de autorización o del servidor';
                    }
                } else if (data && typeof data === 'object' && 'error' in data && typeof (data as { error: unknown }).error === 'string') {
                    msg = (data as { error: string }).error;
                }
            }
            setOrgIncidentsError(msg);
        } finally {
            setOrgIncidentsLoading(false);
        }
    };

    const handleOrgIncidentsPreview = async () => {
        setOrgIncidentsError(null);
        setOrgIncidentsPreview(null);
        try {
            const url = REPORTS_ENDPOINTS.ORG_VEHICLES_INCIDENTS(orgIncidentsFrom, orgIncidentsTo, orgIncidentsSeverity);
            const res = await api.get(url);
            const data = res.data as { vehicles?: Array<unknown>; severityFilter?: string };
            setOrgIncidentsPreview({
                vehicles: Array.isArray(data?.vehicles) ? data.vehicles.length : 0,
                severityFilter: data?.severityFilter ?? orgIncidentsSeverity,
            });
        } catch (err: unknown) {
            logger.error('Error cargando vista previa org-vehicles-incidents', err);
            setOrgIncidentsError((err as { message?: string })?.message ?? 'Error al cargar vista previa');
        }
    };

    const handleOpenLab = async () => {
        setLabLoading(true);
        setLabReport(null);
        setLabError(null);
        try {
            const url = REPORTS_ENDPOINTS.ORG_VEHICLES_INCIDENTS_LAB(orgIncidentsFrom, orgIncidentsTo, true);
            const res = await api.get(url);
            setLabReport(res.data as { from: string; to: string; vehicles: Array<{ vehicleName: string; speedingLab: Array<Record<string, unknown>> }> });
            setShowLabDialog(true);
        } catch (err: unknown) {
            logger.error('Error cargando reporte lab', err);
            setLabError((err as { message?: string })?.message ?? 'Error al cargar laboratorio de métodos');
        } finally {
            setLabLoading(false);
        }
    };

    const handleGenerateConfirm = async () => {
        if (!selectedTemplate) return;

        setGeneratingReport(true);
        try {
            // Simular generación de reporte
            await new Promise(resolve => setTimeout(resolve, 3000));

            // Agregar reporte a la lista
            const newReport: GeneratedReport = {
                id: Date.now().toString(),
                name: `${selectedTemplate.name} - ${new Date().toLocaleDateString()}`,
                type: selectedTemplate.id,
                status: 'READY',
                createdAt: new Date().toISOString(),
                expiresAt: new Date(Date.now() + 180 * 24 * 60 * 60 * 1000).toISOString(), // 180 días
                sizeBytes: Math.floor(Math.random() * 2000000) + 500000,
                parameters: reportParams
            };

            setReports(prev => [newReport, ...prev]);
            setShowGenerateDialog(false);

            logger.info('Reporte generado exitosamente', { reportId: newReport.id });
        } catch (error) {
            logger.error('Error generando reporte:', error);
        } finally {
            setGeneratingReport(false);
        }
    };

    const handleSaveAutoConfig = async () => {
        setSaving(true);
        setAlert(null);

        try {
            const emailList = recipients.split(',').map(email => email.trim()).filter(email => email);
            const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

            for (const email of emailList) {
                if (!emailRegex.test(email)) {
                    throw new Error(`Email inválido: ${email}`);
                }
            }

            if (enabled && emailList.length === 0) {
                throw new Error('Debe especificar al menos un destinatario');
            }

            const configData = {
                enabled,
                frequency,
                recipients: emailList
            };

            await apiService.put('/api/automated-reports/config', configData);

            setAlert({
                type: 'success',
                message: 'Configuración automática guardada exitosamente'
            });

        } catch (error: unknown) {
            logger.error('Error guardando configuración automática', error);
            setAlert({
                type: 'error',
                message: error instanceof Error ? error.message : 'Error al guardar la configuración automática'
            });
        } finally {
            setSaving(false);
        }
    };

    const handleCreateAutoTemplate = () => {
        setSelectedAutoTemplate(null);
        setShowAutoTemplateDialog(true);
    };

    const handleSaveAutoTemplate = async () => {
        try {
            const templateData = {
                name: newTemplateForm.name,
                description: newTemplateForm.description,
                reportTemplates: newTemplateForm.selectedReports,
                frequency: newTemplateForm.frequency,
                recipients: newTemplateForm.recipients.split(',').map(email => email.trim()).filter(email => email),
                enabled: true
            };

            const response = await apiService.post('/api/automated-reports/templates', templateData);

            if (response.data) {
                setAutomatedTemplates(prev => [...prev, response.data as AutomatedTemplate]);
                setShowAutoTemplateDialog(false);
                setNewTemplateForm({
                    name: '',
                    description: '',
                    frequency: 'weekly',
                    recipients: '',
                    selectedReports: []
                });
                setAlert({
                    type: 'success',
                    message: 'Plantilla automática creada exitosamente'
                });
            }
        } catch (error: unknown) {
            logger.error('Error creando plantilla automática', error);
            setAlert({
                type: 'error',
                message: error instanceof Error ? error.message : 'Error al crear la plantilla automática'
            });
        }
    };

    const getStatusChip = (status: GeneratedReport['status']) => {
        const statusConfig = {
            PENDING: { color: 'warning' as const, label: 'Generando...' },
            READY: { color: 'success' as const, label: 'Listo' },
            FAILED: { color: 'error' as const, label: 'Error' }
        };

        const config = statusConfig[status];
        return <Chip size="small" color={config.color} label={config.label} />;
    };

    const getCategoryColor = (category: string) => {
        switch (category) {
            case 'emergency': return 'error';
            case 'operational': return 'primary';
            case 'maintenance': return 'warning';
            case 'compliance': return 'info';
            default: return 'secondary';
        }
    };

    const formatFileSize = (bytes: number): string => {
        if (bytes === 0) return '0 Bytes';
        const k = 1024;
        const sizes = ['Bytes', 'KB', 'MB', 'GB'];
        const i = Math.floor(Math.log(bytes) / Math.log(k));
        return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
    };

    const formatDate = (dateString: string): string => {
        return new Date(dateString).toLocaleString('es-ES', {
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
            hour: '2-digit',
            minute: '2-digit'
        });
    };

    if (loading) {
        return (
            <Container maxWidth="xl" sx={{ py: 4 }}>
                <Box display="flex" justifyContent="center" alignItems="center" minHeight="400px">
                    <CircularProgress />
                </Box>
            </Container>
        );
    }

    return (
        <Container maxWidth="xl" sx={{ py: { xs: 2, sm: 4 } }}>
            {/* Header */}
            <Box sx={{ mb: { xs: 1, sm: 1 } }}>
                <Typography variant={isMobile ? "h5" : "h4"} component="h1" sx={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap' }}>
                    <ReportIcon sx={{ mr: { xs: 1, sm: 2 }, fontSize: { xs: 20, sm: 24 } }} />
                    Centro Unificado de Reportes
                </Typography>
                <Typography variant="body2" color="text.secondary">
                    Sistema completo de reportes manuales y automáticos
                </Typography>
            </Box>

            {alert && (
                <Alert severity={alert.type} sx={{ mb: 3 }}>
                    {alert.message}
                </Alert>
            )}

            <Paper elevation={2}>
                <Box sx={{ borderBottom: 1, borderColor: 'divider' }}>
                    <Tabs
                        value={activeTab}
                        onChange={handleTabChange}
                        aria-label="reportes unificados tabs"
                        variant={isMobile ? "scrollable" : "standard"}
                        scrollButtons={isMobile ? "auto" : false}
                    >
                        <Tab
                            icon={<AddIcon />}
                            label="Generar Reportes"
                            iconPosition="start"
                        />
                        <Tab
                            icon={<ScheduleIcon />}
                            label="Envío Automático"
                            iconPosition="start"
                        />
                        <Tab
                            icon={<SettingsIcon />}
                            label="Mis Plantillas"
                            iconPosition="start"
                        />
                        <Tab
                            icon={<HistoryIcon />}
                            label="Historial"
                            iconPosition="start"
                        />
                    </Tabs>
                </Box>

                {/* Pestaña: Generar Reportes */}
                <TabPanel value={activeTab} index={0}>
                    <Alert severity="success" sx={{ mb: 3 }}>
                        <Typography variant="h6" component="div" gutterBottom>
                            📊 Generación Manual de Reportes
                        </Typography>
                        <Typography variant="body2" sx={{ mb: 2 }}>
                            Crea reportes personalizados basados en las 4 pestañas principales del dashboard ejecutivo.
                            Cada reporte se genera en PDF con datos actualizados y análisis detallados.
                        </Typography>
                        <Typography variant="body2" sx={{ fontWeight: 'bold' }}>
                            • <strong>Estados & Tiempos:</strong> KPIs de disponibilidad, rendimiento y costes<br />
                            • <strong>Puntos Negros:</strong> Eventos críticos y zonas de riesgo con IA<br />
                            • <strong>Velocidad:</strong> Análisis de conducción y telemetría avanzada<br />
                            • <strong>Visor Operativo:</strong> Rutas, eficiencia y optimización GPS
                        </Typography>
                    </Alert>

                    <Grid container spacing={3}>
                        {reportTemplates.map((template) => (
                            <Grid item xs={12} md={6} lg={4} key={template.id}>
                                <Card
                                    sx={{
                                        height: '100%',
                                        cursor: 'pointer',
                                        transition: 'transform 0.2s',
                                        '&:hover': { transform: 'translateY(-4px)' }
                                    }}
                                    onClick={() => handleGenerateReport(template)}
                                >
                                    <CardContent>
                                        <Stack direction="row" alignItems="center" spacing={2} sx={{ mb: 2 }}>
                                            <Box sx={{ color: `${getCategoryColor(template.category)}.main` }}>
                                                {template.icon}
                                            </Box>
                                            <Chip
                                                label={template.category.toUpperCase()}
                                                size="small"
                                                color={getCategoryColor(template.category)}
                                            />
                                        </Stack>

                                        <Typography variant="h6" gutterBottom>
                                            {template.name}
                                        </Typography>

                                        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                                            {template.description}
                                        </Typography>

                                        <Stack direction="row" justifyContent="space-between" alignItems="center" flexWrap="wrap" gap={1}>
                                            <Typography variant="caption" color="text.secondary">
                                                Tiempo estimado: {template.estimatedTime}
                                            </Typography>
                                            <Stack direction="row" spacing={1}>
                                                {template.id === 'org-vehicles-incidents' && (
                                                    <Tooltip title="Laboratorio: comparar métodos de duración (A–F)">
                                                        <Button
                                                            size="small"
                                                            variant="outlined"
                                                            startIcon={labLoading ? <CircularProgress size={16} /> : <ScienceIcon />}
                                                            onClick={async (e) => {
                                                                e.stopPropagation();
                                                                setOrgIncidentsFrom('2025-10-01');
                                                                setOrgIncidentsTo('2026-03-01');
                                                                setLabLoading(true);
                                                                setLabReport(null);
                                                                setLabError(null);
                                                                try {
                                                                    const url = REPORTS_ENDPOINTS.ORG_VEHICLES_INCIDENTS_LAB('2025-10-01', '2026-03-01', true);
                                                                    const res = await api.get(url);
                                                                    setLabReport(res.data as { from: string; to: string; vehicles: Array<{ vehicleName: string; speedingLab: Array<Record<string, unknown>> }> });
                                                                    setShowLabDialog(true);
                                                                } catch (err: unknown) {
                                                                    logger.error('Error cargando reporte lab', err);
                                                                    setLabError((err as { message?: string })?.message ?? 'Error al cargar laboratorio');
                                                                } finally {
                                                                    setLabLoading(false);
                                                                }
                                                            }}
                                                            disabled={labLoading}
                                                        >
                                                            Lab
                                                        </Button>
                                                    </Tooltip>
                                                )}
                                                <Button
                                                    size="small"
                                                    variant="contained"
                                                    color={getCategoryColor(template.category)}
                                                >
                                                    Generar
                                                </Button>
                                            </Stack>
                                        </Stack>
                                    </CardContent>
                                </Card>
                            </Grid>
                        ))}
                    </Grid>
                </TabPanel>

                {/* Pestaña: Envío Automático */}
                <TabPanel value={activeTab} index={1}>
                    <Typography variant="h6" gutterBottom sx={{ display: 'flex', alignItems: 'center' }}>
                        <ScheduleIcon sx={{ mr: 1 }} />
                        Configuración de Envío Automático
                    </Typography>

                    <Alert severity="warning" sx={{ mb: 3 }}>
                        <Typography variant="body2" sx={{ mb: 1 }}>
                            <strong>⚠️ Configuración Simplificada:</strong> Actualmente envía reportes con la configuración actual del sistema.
                            En futuras versiones podrás seleccionar qué reportes incluir específicamente.
                        </Typography>
                        <Typography variant="body2">
                            Una vez activado, el sistema enviará automáticamente reportes semanales/mensuales
                            a los emails configurados sin intervención manual requerida.
                        </Typography>
                    </Alert>

                    <Box sx={{ maxWidth: 600 }}>
                        <Box sx={{ display: 'flex', alignItems: 'center', mb: 2 }}>
                            <Typography variant="body1" sx={{ flex: 1 }}>
                                Habilitar reportes automatizados
                            </Typography>
                            <Checkbox
                                checked={enabled}
                                onChange={(e) => setEnabled(e.target.checked)}
                            />
                        </Box>

                        {enabled && (
                            <>
                                <FormControl fullWidth sx={{ mb: 2 }}>
                                    <InputLabel>Frecuencia</InputLabel>
                                    <Select
                                        value={frequency}
                                        onChange={(e) => setFrequency(e.target.value as 'weekly' | 'monthly')}
                                        label="Frecuencia"
                                    >
                                        <MenuItem value="weekly">Semanal (Lunes 9:00 AM)</MenuItem>
                                        <MenuItem value="monthly">Mensual (1ro del mes 9:00 AM)</MenuItem>
                                    </Select>
                                </FormControl>

                                <TextField
                                    fullWidth
                                    label="Destinatarios (separados por coma)"
                                    value={recipients}
                                    onChange={(e) => setRecipients(e.target.value)}
                                    placeholder="ejemplo@email.com, otro@email.com"
                                    helperText="Los reportes se enviarán a estos emails"
                                    sx={{ mb: 2 }}
                                />

                                <Button
                                    variant="contained"
                                    onClick={handleSaveAutoConfig}
                                    disabled={saving}
                                    fullWidth
                                >
                                    {saving ? 'Guardando...' : 'Guardar Configuración Automática'}
                                </Button>
                            </>
                        )}
                    </Box>
                </TabPanel>

                {/* Pestaña: Mis Plantillas */}
                <TabPanel value={activeTab} index={2}>
                    <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 3 }}>
                        <Box>
                            <Typography variant="h6">
                                Mis Plantillas Personalizadas
                            </Typography>
                            <Typography variant="body2" color="text.secondary">
                                Crea combinaciones personalizadas de reportes que se envíen automáticamente
                            </Typography>
                        </Box>
                        <Button
                            variant="contained"
                            startIcon={<AddIcon />}
                            onClick={handleCreateAutoTemplate}
                        >
                            Nueva Plantilla
                        </Button>
                    </Stack>

                    <Grid container spacing={3}>
                        {automatedTemplates.map((template) => (
                            <Grid item xs={12} md={6} key={template.id}>
                                <Card>
                                    <CardContent>
                                        <Stack direction="row" justifyContent="space-between" alignItems="flex-start" sx={{ mb: 2 }}>
                                            <Typography variant="h6">{template.name}</Typography>
                                            <Chip
                                                label={template.enabled ? 'ACTIVO' : 'INACTIVO'}
                                                color={template.enabled ? 'success' : 'default'}
                                                size="small"
                                            />
                                        </Stack>

                                        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                                            {template.description}
                                        </Typography>

                                        <Box sx={{ mb: 2 }}>
                                            <Typography variant="body2">
                                                <strong>Frecuencia:</strong> {template.frequency === 'weekly' ? 'Semanal' : 'Mensual'}
                                            </Typography>
                                            <Typography variant="body2">
                                                <strong>Reportes incluidos:</strong> {template.reportTemplates.length}
                                            </Typography>
                                            <Typography variant="body2">
                                                <strong>Destinatarios:</strong> {template.recipients.length}
                                            </Typography>
                                            {template.lastSent && (
                                                <Typography variant="body2">
                                                    <strong>Último envío:</strong> {formatDate(template.lastSent)}
                                                </Typography>
                                            )}
                                        </Box>

                                        <Stack direction="row" spacing={1}>
                                            <Button size="small" variant="outlined">
                                                Editar
                                            </Button>
                                            <Button size="small" variant="outlined" color="error">
                                                Eliminar
                                            </Button>
                                        </Stack>
                                    </CardContent>
                                </Card>
                            </Grid>
                        ))}
                    </Grid>
                </TabPanel>

                {/* Pestaña: Historial Completo */}
                <TabPanel value={activeTab} index={3}>
                    <Typography variant="h6" gutterBottom>
                        Historial Completo de Reportes
                    </Typography>

                    <TableContainer>
                        <Table>
                            <TableHead>
                                <TableRow>
                                    <TableCell>Nombre del Reporte</TableCell>
                                    <TableCell>Categoría</TableCell>
                                    <TableCell>Fecha</TableCell>
                                    <TableCell>Tamaño</TableCell>
                                    <TableCell>Estado</TableCell>
                                    <TableCell>Tipo</TableCell>
                                    <TableCell align="center">Acciones</TableCell>
                                </TableRow>
                            </TableHead>
                            <TableBody>
                                {reports.map((report) => {
                                    const template = reportTemplates.find(t => t.id === report.type);
                                    return (
                                        <TableRow key={report.id} hover>
                                            <TableCell>
                                                <Typography variant="body2" fontWeight="medium">
                                                    {report.name}
                                                </Typography>
                                            </TableCell>
                                            <TableCell>
                                                {template && (
                                                    <Chip
                                                        label={template.category.toUpperCase()}
                                                        size="small"
                                                        color={getCategoryColor(template.category)}
                                                    />
                                                )}
                                            </TableCell>
                                            <TableCell>{formatDate(report.createdAt)}</TableCell>
                                            <TableCell>
                                                {report.sizeBytes > 0 ? formatFileSize(report.sizeBytes) : '-'}
                                            </TableCell>
                                            <TableCell>{getStatusChip(report.status)}</TableCell>
                                            <TableCell>
                                                {report.isAutomated ? (
                                                    <Chip label="AUTOMÁTICO" size="small" color="secondary" />
                                                ) : (
                                                    <Chip label="MANUAL" size="small" color="primary" />
                                                )}
                                            </TableCell>
                                            <TableCell align="center">
                                                <Stack direction="row" spacing={1} justifyContent="center">
                                                    {report.status === 'READY' && (
                                                        <>
                                                            <Tooltip title="Descargar PDF">
                                                                <IconButton size="small" color="primary">
                                                                    <DownloadIcon />
                                                                </IconButton>
                                                            </Tooltip>
                                                            <Tooltip title="Vista previa">
                                                                <IconButton size="small" color="secondary">
                                                                    <ViewIcon />
                                                                </IconButton>
                                                            </Tooltip>
                                                        </>
                                                    )}
                                                    {report.status === 'PENDING' && (
                                                        <CircularProgress size={20} />
                                                    )}
                                                </Stack>
                                            </TableCell>
                                        </TableRow>
                                    );
                                })}
                            </TableBody>
                        </Table>
                    </TableContainer>
                </TabPanel>
            </Paper>

            {/* Diálogo para generar reporte manual */}
            <Dialog
                open={showGenerateDialog}
                onClose={() => setShowGenerateDialog(false)}
                maxWidth="md"
                fullWidth
            >
                <DialogTitle>
                    Generar Reporte: {selectedTemplate?.name}
                </DialogTitle>
                <DialogContent>
                    {selectedTemplate && (
                        <Stack spacing={3} sx={{ mt: 2 }}>
                            <Typography variant="body2" color="text.secondary">
                                {selectedTemplate.description}
                            </Typography>

                            {selectedTemplate.parameters.map((param) => (
                                <Box key={param.name}>
                                    {param.type === 'date' && (
                                        <TextField
                                            fullWidth
                                            type="date"
                                            label={param.label}
                                            value={(reportParams[param.name] as string | undefined) || ''}
                                            onChange={(e) => setReportParams(prev => ({
                                                ...prev,
                                                [param.name]: e.target.value
                                            }))}
                                            required={param.required}
                                            InputLabelProps={{ shrink: true }}
                                        />
                                    )}

                                    {param.type === 'select' && (
                                        <FormControl fullWidth>
                                            <InputLabel>{param.label}</InputLabel>
                                            <Select
                                                value={(reportParams[param.name] as string | undefined) || param.options?.[0] || ''}
                                                label={param.label}
                                                onChange={(e) => setReportParams(prev => ({
                                                    ...prev,
                                                    [param.name]: e.target.value
                                                }))}
                                            >
                                                {param.options?.map((option) => (
                                                    <MenuItem key={option} value={option}>
                                                        {option}
                                                    </MenuItem>
                                                ))}
                                            </Select>
                                        </FormControl>
                                    )}

                                    {param.type === 'boolean' && (
                                        <FormControlLabel
                                            control={
                                                <Checkbox
                                                    checked={Boolean(reportParams[param.name] ?? param.defaultValue ?? false)}
                                                    onChange={(e) => setReportParams(prev => ({
                                                        ...prev,
                                                        [param.name]: e.target.checked
                                                    }))}
                                                />
                                            }
                                            label={param.label}
                                        />
                                    )}
                                </Box>
                            ))}
                        </Stack>
                    )}
                </DialogContent>
                <DialogActions>
                    <Button onClick={() => setShowGenerateDialog(false)}>
                        Cancelar
                    </Button>
                    <Button
                        onClick={handleGenerateConfirm}
                        variant="contained"
                        disabled={generatingReport}
                        startIcon={generatingReport ? <CircularProgress size={20} /> : <AddIcon />}
                    >
                        {generatingReport ? 'Generando...' : 'Generar Reporte'}
                    </Button>
                </DialogActions>
            </Dialog>

            {/* Diálogo para crear plantilla automática */}
            <Dialog
                open={showAutoTemplateDialog}
                onClose={() => setShowAutoTemplateDialog(false)}
                maxWidth="md"
                fullWidth
            >
                <DialogTitle>
                    {selectedAutoTemplate ? 'Editar' : 'Crear'} Plantilla Automática
                </DialogTitle>
                <DialogContent>
                    <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                        Crea una plantilla que combine múltiples reportes y se envíe automáticamente según la frecuencia especificada.
                    </Typography>

                    <TextField
                        fullWidth
                        label="Nombre de la Plantilla"
                        value={newTemplateForm.name}
                        onChange={(e) => setNewTemplateForm(prev => ({ ...prev, name: e.target.value }))}
                        sx={{ mb: 2 }}
                    />

                    <TextField
                        fullWidth
                        label="Descripción"
                        multiline
                        rows={2}
                        value={newTemplateForm.description}
                        onChange={(e) => setNewTemplateForm(prev => ({ ...prev, description: e.target.value }))}
                        sx={{ mb: 2 }}
                    />

                    <FormControl fullWidth sx={{ mb: 2 }}>
                        <InputLabel>Frecuencia</InputLabel>
                        <Select
                            value={newTemplateForm.frequency}
                            onChange={(e) => setNewTemplateForm(prev => ({ ...prev, frequency: e.target.value as 'weekly' | 'monthly' }))}
                        >
                            <MenuItem value="weekly">Semanal</MenuItem>
                            <MenuItem value="monthly">Mensual</MenuItem>
                        </Select>
                    </FormControl>

                    <Typography variant="subtitle2" gutterBottom>
                        Seleccionar Reportes a Incluir:
                    </Typography>
                    <List>
                        {reportTemplates.map((template) => (
                            <ListItem key={template.id}>
                                <ListItemText
                                    primary={template.name}
                                    secondary={`${template.category} • ${template.estimatedTime}`}
                                />
                                <Checkbox
                                    checked={newTemplateForm.selectedReports.includes(template.id)}
                                    onChange={(e) => {
                                        const checked = e.target.checked;
                                        setNewTemplateForm(prev => ({
                                            ...prev,
                                            selectedReports: checked
                                                ? [...prev.selectedReports, template.id]
                                                : prev.selectedReports.filter(id => id !== template.id)
                                        }));
                                    }}
                                />
                            </ListItem>
                        ))}
                    </List>

                    <TextField
                        fullWidth
                        label="Destinatarios (emails separados por coma)"
                        value={newTemplateForm.recipients}
                        onChange={(e) => setNewTemplateForm(prev => ({ ...prev, recipients: e.target.value }))}
                        sx={{ mt: 2 }}
                    />
                </DialogContent>
                <DialogActions>
                    <Button onClick={() => setShowAutoTemplateDialog(false)}>
                        Cancelar
                    </Button>
                    <Button onClick={handleSaveAutoTemplate} variant="contained">
                        {selectedAutoTemplate ? 'Actualizar' : 'Crear'} Plantilla
                    </Button>
                </DialogActions>
            </Dialog>

            {/* Diálogo: Reporte organizacional vehículos e incidencias */}
            <Dialog
                open={showOrgIncidentsDialog}
                onClose={() => setShowOrgIncidentsDialog(false)}
                maxWidth="sm"
                fullWidth
            >
                <DialogTitle>Reporte organizacional: vehículos e incidencias</DialogTitle>
                <DialogContent>
                    <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                        Ficha individual por vehículo: conducción, velocidad, estabilidad y claves operativas. Si no selecciona vehículos, se incluyen todos los de la organización.
                    </Typography>
                    <TextField
                        fullWidth
                        type="date"
                        label="Desde (YYYY-MM-DD)"
                        value={orgIncidentsFrom}
                        onChange={(e) => setOrgIncidentsFrom(e.target.value)}
                        InputLabelProps={{ shrink: true }}
                        sx={{ mb: 2 }}
                    />
                    <TextField
                        fullWidth
                        type="date"
                        label="Hasta (YYYY-MM-DD, exclusivo)"
                        value={orgIncidentsTo}
                        onChange={(e) => setOrgIncidentsTo(e.target.value)}
                        InputLabelProps={{ shrink: true }}
                        sx={{ mb: 2 }}
                    />
                    <FormControl fullWidth sx={{ mb: 2 }}>
                        <InputLabel>Filtro severidad (vista previa)</InputLabel>
                        <Select
                            value={orgIncidentsSeverity}
                            label="Filtro severidad (vista previa)"
                            onChange={(e) => setOrgIncidentsSeverity(e.target.value as 'all' | 'moderada_grave' | 'grave')}
                        >
                            <MenuItem value="all">Todas</MenuItem>
                            <MenuItem value="moderada_grave">Moderada y grave</MenuItem>
                            <MenuItem value="grave">Solo grave</MenuItem>
                        </Select>
                    </FormControl>
                    <Typography variant="subtitle2" sx={{ mb: 1 }}>
                        Vehículos a incluir (opcional)
                    </Typography>
                    <FormGroup sx={{ mb: 2, maxHeight: 180, overflow: 'auto' }}>
                        {orgVehicles.map((veh) => (
                            <FormControlLabel
                                key={veh.id}
                                control={
                                    <Checkbox
                                        checked={orgIncidentsVehicleIds.includes(veh.id)}
                                        onChange={(e) => {
                                            if (e.target.checked) {
                                                setOrgIncidentsVehicleIds((prev) => [...prev, veh.id]);
                                            } else {
                                                setOrgIncidentsVehicleIds((prev) => prev.filter((id) => id !== veh.id));
                                            }
                                        }}
                                    />
                                }
                                label={veh.name || veh.identifier || veh.id}
                            />
                        ))}
                        {orgVehicles.length === 0 && (
                            <Typography variant="body2" color="text.secondary">
                                Cargando vehículos...
                            </Typography>
                        )}
                    </FormGroup>
                    <Typography variant="subtitle2" sx={{ mb: 1 }}>
                        Opciones de detalle
                    </Typography>
                    <FormGroup sx={{ mb: 2 }}>
                        <FormControlLabel
                            control={
                                <Checkbox
                                    checked={orgIncidentsDetailStability}
                                    onChange={(e) => setOrgIncidentsDetailStability(e.target.checked)}
                                />
                            }
                            label="Incluir detalle de incidencias de estabilidad"
                        />
                        <FormControlLabel
                            control={
                                <Checkbox
                                    checked={orgIncidentsDetailSpeed}
                                    onChange={(e) => setOrgIncidentsDetailSpeed(e.target.checked)}
                                />
                            }
                            label="Incluir detalle de violaciones de velocidad"
                        />
                        <FormControlLabel
                            control={
                                <Checkbox
                                    checked={orgIncidentsMonthly}
                                    onChange={(e) => setOrgIncidentsMonthly(e.target.checked)}
                                />
                            }
                            label="Generar reportes mensuales (1 por mes + completo en ZIP)"
                        />
                    </FormGroup>
                    <Box sx={{ mt: 2, mb: 2 }}>
                        <Button
                            size="small"
                            variant="outlined"
                            onClick={handleOrgIncidentsPreview}
                        >
                            Vista previa
                        </Button>
                        {orgIncidentsPreview && (
                            <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
                                {orgIncidentsPreview.vehicles} vehículos con incidencias (severidad: {orgIncidentsPreview.severityFilter})
                            </Typography>
                        )}
                    </Box>
                    {orgIncidentsError && (
                        <Alert severity="error" sx={{ mb: 2 }}>
                            {orgIncidentsError}
                        </Alert>
                    )}
                    {orgIncidentsResult && (
                        <Alert severity="success" sx={{ mb: 2 }}>
                            PDF generado correctamente.
                        </Alert>
                    )}
                    <Box sx={{ mt: 2, pt: 2, borderTop: 1, borderColor: 'divider' }}>
                        <Typography variant="subtitle2" sx={{ mb: 1 }}>
                            Laboratorio de métodos de duración
                        </Typography>
                        <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
                            Compara 7 métodos (A–E desde BD, F/G desde GPS). <strong>G (conservador)</strong>: suma de intervalos entre puntos consecutivos — solo tiempo entre mediciones reales, el más fiable.
                        </Typography>
                        <Button
                            size="small"
                            variant="outlined"
                            startIcon={labLoading ? <CircularProgress size={18} /> : <ScienceIcon />}
                            onClick={handleOpenLab}
                            disabled={labLoading}
                        >
                            {labLoading ? 'Cargando...' : 'Ver laboratorio de métodos'}
                        </Button>
                    </Box>
                </DialogContent>
                <DialogActions>
                    <Button onClick={() => setShowOrgIncidentsDialog(false)}>
                        Cerrar
                    </Button>
                    <Button
                        variant="outlined"
                        onClick={() => handleOrgIncidentsGenerate(true)}
                        disabled={orgIncidentsLoading}
                        startIcon={orgIncidentsLoading ? <CircularProgress size={20} /> : undefined}
                        title="Recalcula sesiones legacy sin duration (más lento, para comparar)"
                    >
                        {orgIncidentsLoading ? 'Generando...' : 'PDF con recálculo'}
                    </Button>
                    <Button
                        variant="contained"
                        onClick={() => handleOrgIncidentsGenerate(false)}
                        disabled={orgIncidentsLoading}
                        startIcon={orgIncidentsLoading ? <CircularProgress size={20} /> : <ViewIcon />}
                    >
                        {orgIncidentsLoading ? 'Generando PDF...' : 'Generar reporte'}
                    </Button>
                </DialogActions>
            </Dialog>

            {/* Diálogo: Laboratorio de métodos de duración */}
            <Dialog
                open={showLabDialog}
                onClose={() => setShowLabDialog(false)}
                maxWidth="lg"
                fullWidth
            >
                <DialogTitle>Laboratorio: métodos de duración de velocidad</DialogTitle>
                <DialogContent>
                    {labError && (
                        <Alert severity="error" sx={{ mb: 2 }}>
                            {labError}
                        </Alert>
                    )}
                    {labReport && (
                        <Box sx={{ mt: 1 }}>
                            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                                Período: {labReport.from} – {labReport.to}
                            </Typography>
                            {labReport.vehicles.filter((v) => (v.speedingLab?.length ?? 0) > 0).length === 0 ? (
                                <Alert severity="info">No hay datos de velocidad en el período seleccionado.</Alert>
                            ) : (
                                <TableContainer>
                                    <Table size="small">
                                        <TableHead>
                                            <TableRow>
                                                <TableCell>Vehículo</TableCell>
                                                <TableCell>Tipo vía</TableCell>
                                                <TableCell>Severidad</TableCell>
                                                <TableCell>A (actual)</TableCell>
                                                <TableCell>B (ventana)</TableCell>
                                                <TableCell>C (trapecio)</TableCell>
                                                <TableCell>D (distancia)</TableCell>
                                                <TableCell>E (suma)</TableCell>
                                                <TableCell>F (GPS)</TableCell>
                                                <TableCell title="Suma de intervalos entre puntos GPS consecutivos. Solo tiempo entre mediciones reales.">G (conservador)</TableCell>
                                            </TableRow>
                                        </TableHead>
                                        <TableBody>
                                            {labReport.vehicles
                                                .filter((v) => (v.speedingLab?.length ?? 0) > 0)
                                                .flatMap((v) =>
                                                    (v.speedingLab ?? []).map((lab: Record<string, unknown>, idx: number) => (
                                                        <TableRow key={`${v.vehicleName}-${idx}`}>
                                                            <TableCell>{idx === 0 ? v.vehicleName : ''}</TableCell>
                                                            <TableCell>{String(lab.roadType ?? '')}</TableCell>
                                                            <TableCell>{String(lab.eventType ?? '')}</TableCell>
                                                            <TableCell>{Number(lab.methodA_seconds ?? 0)}s</TableCell>
                                                            <TableCell>{Number(lab.methodB_seconds ?? 0)}s</TableCell>
                                                            <TableCell>{Number(lab.methodC_seconds ?? 0)}s</TableCell>
                                                            <TableCell>{Number(lab.methodD_seconds ?? 0)}s</TableCell>
                                                            <TableCell>{Number(lab.methodE_seconds ?? 0)}s</TableCell>
                                                            <TableCell>{lab.methodF_seconds != null ? `${Number(lab.methodF_seconds)}s` : '—'}</TableCell>
                                                            <TableCell title="Solo tiempo entre mediciones reales">{lab.methodG_seconds != null ? `${Number(lab.methodG_seconds)}s` : '—'}</TableCell>
                                                        </TableRow>
                                                    ))
                                                )}
                                        </TableBody>
                                    </Table>
                                </TableContainer>
                            )}
                        </Box>
                    )}
                </DialogContent>
                <DialogActions>
                    <Button onClick={() => setShowLabDialog(false)}>Cerrar</Button>
                </DialogActions>
            </Dialog>
        </Container>
    );
};

export default memo(ReportesUnificadosPage);