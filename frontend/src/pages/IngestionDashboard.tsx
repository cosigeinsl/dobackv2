// @ts-nocheck
/**
 * Dashboard de Ingesta Automática
 *
 * Panel para monitorear y gestionar la ingesta automática de archivos.
 * Solo visible para ADMIN.
 *
 * @version 1.0
 * @date 2025-01-15
 */

import CalendarIcon from '@mui/icons-material/CalendarToday';
import CheckIcon from '@mui/icons-material/CheckCircle';
import DeleteIcon from '@mui/icons-material/DeleteForever';
import ErrorIcon from '@mui/icons-material/Error';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import FolderIcon from '@mui/icons-material/Folder';
import PlayIcon from '@mui/icons-material/PlayArrow';
import RefreshIcon from '@mui/icons-material/Refresh';
import RestartIcon from '@mui/icons-material/RestartAlt';
import ScheduleIcon from '@mui/icons-material/Schedule';
import SettingsIcon from '@mui/icons-material/Settings';
import BuildIcon from '@mui/icons-material/Build';
import BackupIcon from '@mui/icons-material/Backup';
import StorageIcon from '@mui/icons-material/Storage';
import AssessmentIcon from '@mui/icons-material/Assessment';
import TimelineIcon from '@mui/icons-material/Timeline';
import VisibilityIcon from '@mui/icons-material/Visibility';
import VisibilityOffIcon from '@mui/icons-material/VisibilityOff';
import WarningIcon from '@mui/icons-material/Warning';
import Checkbox from '@mui/material/Checkbox';
import FormControlLabel from '@mui/material/FormControlLabel';
import Accordion from '@mui/material/Accordion';
import AccordionDetails from '@mui/material/AccordionDetails';
import AccordionSummary from '@mui/material/AccordionSummary';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Chip from '@mui/material/Chip';
import CircularProgress from '@mui/material/CircularProgress';
import Container from '@mui/material/Container';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import FormControl from '@mui/material/FormControl';
import Grid from '@mui/material/Grid';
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
import TableRow from '@mui/material/TableRow';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import BusinessIcon from '@mui/icons-material/Business';
import React, { useCallback, useEffect, useState } from 'react';
import { AdminAPI } from '../api/admin';
import { INGESTION_ENDPOINTS } from '../config/api';
import { useAuth } from '../contexts/AuthContext';
import { apiService } from '../services/api';
import type { ApiResponse } from '../types/api';
import { logger } from '../utils/logger';
import { formatUploadApiAxiosError, formatUploadApiErrorBody } from '../utils/uploadApiErrorMessage';

interface OrgOption {
    id: string;
    name: string;
}

const ALL_ORGS = '__ALL_ORGS__';

interface OrgData {
    orgId: string;
    orgName: string;
    dailySummary: DailySummary | null;
    summary: IngestionSummary | null;
    jobs: IngestionJob[];
}

interface IngestionSummary {
    totalDetected: number;
    totalProcessed: number;
    totalFailed: number;
    totalPending: number;
    lastProcessedAt: string | null;
    byType: {
        [key: string]: {
            detected: number;
            processed: number;
            failed: number;
        };
    };
}

interface IngestionJobErrorDetails {
    blockedReason?: string;
    skippedReason?: string;
    completedReason?: string;
    processingNote?: string;
    missingTypes?: string[];
    existingSessionId?: string;
    existingTrainingSessionId?: string;
    fixedBy?: string;
    fixedAt?: string;
    note?: string;
}

interface IngestionJob {
    id: string;
    fileName: string;
    fileType: string;
    status: 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'FAILED';
    detectedAt: string;
    startedAt: string | null;
    completedAt: string | null;
    errorMessage: string | null;
    errorDetails?: IngestionJobErrorDetails | null;
    sessionIds: string[];
    Vehicle: {
        id: string;
        name: string;
        identifier: string;
    } | null;
}

// Nuevas interfaces para el resumen diario
interface DailySummary {
    date: string;
    summary: {
        totalVehicles: number;
        totalSuccessfulSessions: number;
        totalFailedUploads: number;
        vehiclesWithIssues: number;
    };
    vehicles: VehicleSummary[];
    message?: string;
}

interface VehicleSummary {
    vehicleId: string;
    vehicleName: string;
    vehicleIdentifier: string;
    successfulSessions: number;
    failedUploads: number;
    missingFiles: string[];
    sessionIds: string[];
    uploadedFiles: {
        type: string;
        filename: string;
        uploadedAt: string;
    }[];
    ingestionJobs: {
        id: string;
        fileName: string;
        fileType: string;
        status: string;
        errorMessage?: string;
        detectedAt: string;
        completedAt?: string;
    }[];
    lastActivity: string;
}

/** Body POST `/api/ingestion/scan` y `/api/ingestion/force-rescan` (campos usados por la UI). */
interface IngestionScanRequestBody {
    startDate?: string;
    organizationIds?: string[];
    ingestIntoAllOrgs?: boolean;
    scanAll?: boolean;
}

/** `data` de escaneo / force-rescan (`IngestionService` ScanResult). */
interface IngestionScanResultData {
    filesDetected: number;
    jobsCreated: number;
    errors?: string[];
}

/** `data` de POST `/api/ingestion/process` (ProcessResult). */
interface IngestionProcessResultData {
    jobsProcessed?: number;
    jobsCompleted: number;
    jobsFailed?: number;
    sessionIds?: string[];
    errors?: string[];
}

/** El backend añade `pendingJobsRemaining` y `suggestContinue` al mismo nivel que `success`/`data`. */
type IngestionProcessPostResponse = ApiResponse<IngestionProcessResultData> & {
    pendingJobsRemaining?: number;
    suggestContinue?: boolean;
};

/** `data` de POST `/api/ingestion/fix-pending`. */
interface FixPendingResultData {
    fixed: number;
}

/** Contadores de `deleteSessionsByOrganizations` expuestos en clean-all-sessions. */
interface CleanAllSessionsDeletedCounts {
    sessions?: number;
    stabilityEvents?: number;
    /** Compat UI: si existiera alias `events` en respuestas antiguas. */
    events?: number;
    gps?: number;
    can?: number;
    geofenceEvents?: number;
}

interface CleanAllSessionsResponseData {
    message?: string;
    organizationIds?: string[];
    deleted: CleanAllSessionsDeletedCounts;
}

const IngestionDashboard: React.FC = () => {
    const { user } = useAuth();
    const [summary, setSummary] = useState<IngestionSummary | null>(null);
    const [jobs, setJobs] = useState<IngestionJob[]>([]);
    const [dailySummary, setDailySummary] = useState<DailySummary | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [scanning, setScanning] = useState(false);
    const [processing, setProcessing] = useState(false);
    const [forceRescanning, setForceRescanning] = useState(false);
    const [fixingPending, setFixingPending] = useState(false);
    const [scanDialogOpen, setScanDialogOpen] = useState(false);
    const [forceRescanDialogOpen, setForceRescanDialogOpen] = useState(false);
    const [scanStartDate, setScanStartDate] = useState<string>('');
    const [forceStartDate, setForceStartDate] = useState<string>('');
    const [scanAllOrgs, setScanAllOrgs] = useState(false);
    const [ingestIntoAllOrgs, setIngestIntoAllOrgs] = useState(false);
    const [forceScanAllOrgs, setForceScanAllOrgs] = useState(false);
    const [forceIngestIntoAllOrgs, setForceIngestIntoAllOrgs] = useState(false);
    const [selectedDate, setSelectedDate] = useState<string>(
        new Date().toISOString().split('T')[0]
    );
    const [autoFindData, setAutoFindData] = useState(false);
    const [expandedVehicles, setExpandedVehicles] = useState<Set<string>>(new Set());
    const [snackbar, setSnackbar] = useState<{
        open: boolean;
        message: string;
        severity: 'success' | 'error' | 'warning';
    }>({
        open: false,
        message: '',
        severity: 'success'
    });
    const [fileWatcherStatus, setFileWatcherStatus] = useState<{ isWatching: boolean; autoProcess: boolean } | null>(null);
    const [fileWatcherLoading, setFileWatcherLoading] = useState(false);
    const [deletingSessions, setDeletingSessions] = useState(false);
    const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
    const [selectedOrgsToDelete, setSelectedOrgsToDelete] = useState<string[]>([]);
    const [vehiclesList, setVehiclesList] = useState<{ id: string; name: string; identifier: string }[]>([]);
    const [vehicleToDeleteId, setVehicleToDeleteId] = useState<string>('');
    const [deletingVehicleData, setDeletingVehicleData] = useState(false);
    const [deleteVehicleConfirmOpen, setDeleteVehicleConfirmOpen] = useState(false);
    const [regenerateDialogOpen, setRegenerateDialogOpen] = useState(false);
    /** server = etiqueta "todo servidor"; stability = endpoint dedicado producción (misma tubería) */
    const [regenerateFlow, setRegenerateFlow] = useState<'server' | 'stability'>('server');
    const [regenerateFromDate, setRegenerateFromDate] = useState<string>('');
    const [regenerateVerbose, setRegenerateVerbose] = useState(true);
    const [regenerating, setRegenerating] = useState(false);
    const [regenerateEventsDialogOpen, setRegenerateEventsDialogOpen] = useState(false);
    const [regeneratingEvents, setRegeneratingEvents] = useState(false);
    const [backingUp, setBackingUp] = useState(false);
    const [organizations, setOrganizations] = useState<OrgOption[]>([]);
    const [selectedOrgId, setSelectedOrgId] = useState<string | null>(null);
    const [selectedOrgName, setSelectedOrgName] = useState<string>('');
    const [multiOrgData, setMultiOrgData] = useState<OrgData[]>([]);

    const isViewingAllOrgs = selectedOrgId === ALL_ORGS;

    // Config de requests con org seleccionada (ADMIN puede ver otras orgs)
    const getOrgConfig = useCallback((orgId?: string) => {
        const id = orgId || selectedOrgId;
        if (id && id !== ALL_ORGS) {
            return { headers: { 'X-Organization-ID': id } as Record<string, string> };
        }
        return {};
    }, [selectedOrgId]);

    // Verificar que sea ADMIN o MANAGER (solo ahermoso@rugexport.de)
    useEffect(() => {
        const isAdmin = user?.role === 'ADMIN';
        const isManager = user?.role === 'MANAGER';
        const isAllowedEmail = user?.email === 'ahermoso@rugexport.de';

        if (!isAdmin && !(isManager && isAllowedEmail)) {
            setError('No tienes permisos para acceder a esta página');
            setLoading(false);
        }
    }, [user]);

    // Cargar datos iniciales - buscar automáticamente datos recientes
    useEffect(() => {
        const isAdmin = user?.role === 'ADMIN';
        const isManager = user?.role === 'MANAGER';
        const isAllowedEmail = user?.email === 'ahermoso@rugexport.de';

        // ✅ CORRECCIÓN: Precedencia de operadores correcta
        if ((isAdmin || (isManager && isAllowedEmail)) && !dailySummary && !multiOrgData.length) {
            setAutoFindData(true);
            loadData();
            loadFileWatcherStatus();
            if (!isViewingAllOrgs) loadVehicles();
            // ✅ CORRECCIÓN: NO usar setInterval automático - solo recargar manualmente
            // El auto-refresh cada 30s causaba problemas cuando el backend se reiniciaba
        }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- loadData/loadVehicles stable; user triggers
    }, [user]);

    // Recargar cuando cambia la fecha seleccionada
    useEffect(() => {
        const isAdmin = user?.role === 'ADMIN';
        const isManager = user?.role === 'MANAGER';
        const isAllowedEmail = user?.email === 'ahermoso@rugexport.de';
        const hasData = dailySummary || multiOrgData.length > 0;

        // ✅ CORRECCIÓN: Precedencia de operadores correcta
        if ((isAdmin || (isManager && isAllowedEmail)) && hasData && !autoFindData) {
            loadData();
        }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- loadData/autoFindData stable; selectedDate triggers
    }, [selectedDate]);

    // Sincronizar org seleccionada con usuario
    useEffect(() => {
        if (user?.organizationId) {
            setSelectedOrgId(user.organizationId);
            setSelectedOrgName(user.organizationName || user.organizationId);
        }
    }, [user?.organizationId, user?.organizationName]);

    // Cargar organizaciones para ADMIN (selector)
    useEffect(() => {
        if (user?.role === 'ADMIN') {
            AdminAPI.getOrganizations()
                .then((orgs) => setOrganizations(orgs.map((o) => ({ id: o.id, name: o.name }))))
                .catch(() => setOrganizations([]));
        }
    }, [user?.role]);

    // Actualizar nombre de org cuando cambia la selección
    useEffect(() => {
        if (selectedOrgId && organizations.length > 0) {
            const found = organizations.find((o) => o.id === selectedOrgId);
            setSelectedOrgName(found?.name || selectedOrgId);
        } else if (selectedOrgId && user?.organizationId === selectedOrgId) {
            setSelectedOrgName(user?.organizationName || selectedOrgId);
        }
    }, [selectedOrgId, organizations, user?.organizationId, user?.organizationName]);


    const loadFileWatcherStatus = async () => {
        try {
            const response = await apiService.get<{ success: boolean; status: { isWatching: boolean; autoProcess: boolean } }>(
                INGESTION_ENDPOINTS.FILEWATCHER_STATUS,
                getOrgConfig()
            );
            if (response.success && response.data?.status) {
                setFileWatcherStatus(response.data.status);
            }
        } catch (err: unknown) {
            logger.warn('Error cargando estado de FileWatcher', err);
            // No es crítico, continuar sin estado
        }
    };

    const loadVehicles = async () => {
        try {
            const cfg = getOrgConfig();
            const res = await apiService.get<{ success: boolean; data?: { id: string; name: string; identifier: string }[] }>(
                '/api/dashboard/vehicles',
                cfg
            );
            if (res?.success && Array.isArray(res?.data)) {
                setVehiclesList(res.data);
                return;
            }
            const r2 = await apiService.get<{ success: boolean; data?: { id: string; name: string; identifier: string }[] }>(
                '/api/vehicles',
                cfg
            );
            if (r2?.success && Array.isArray(r2?.data)) {
                setVehiclesList(r2.data);
            }
        } catch (err: unknown) {
            logger.warn('Error cargando lista de vehículos', err);
        }
    };

    const handleDeleteVehicleDataConfirm = async () => {
        if (!vehicleToDeleteId) return;
        try {
            setDeletingVehicleData(true);
            const response = await apiService.post<{ success: boolean; message?: string; error?: string }>(
                INGESTION_ENDPOINTS.DELETE_VEHICLE_ALL_DATA,
                { vehicleId: vehicleToDeleteId },
                getOrgConfig()
            );
            if (response?.success) {
                setSnackbar({
                    open: true,
                    message: response.message || 'Datos del vehículo eliminados correctamente.',
                    severity: 'success'
                });
                setVehicleToDeleteId('');
                setDeleteVehicleConfirmOpen(false);
                loadData();
                loadVehicles();
            } else {
                setSnackbar({
                    open: true,
                    message: formatUploadApiErrorBody(
                        response as { message?: string; error?: string; code?: string; details?: unknown },
                        response?.error || 'Error al eliminar datos del vehículo.'
                    ),
                    severity: 'error'
                });
            }
        } catch (err: unknown) {
            logger.error('Error eliminando datos del vehículo', err);
            setSnackbar({
                open: true,
                message: formatUploadApiAxiosError(err, 'Error al eliminar datos del vehículo.'),
                severity: 'error'
            });
        } finally {
            setDeletingVehicleData(false);
        }
    };

    const handleFileWatcherStart = async (autoProcess = false) => {
        try {
            setFileWatcherLoading(true);
            const response = await apiService.post<{ success: boolean; message: string; status: { isWatching: boolean; autoProcess: boolean } }>(
                INGESTION_ENDPOINTS.FILEWATCHER_START,
                { autoProcess },
                getOrgConfig()
            );

            if (response.success && response.data) {
                setFileWatcherStatus(response.data.status);
                setSnackbar({
                    open: true,
                    message: (response.data as { message?: string }).message || response.message || 'FileWatcher iniciado exitosamente',
                    severity: 'success'
                });
            } else {
                throw new Error(response.error || 'Error iniciando FileWatcher');
            }
        } catch (err: unknown) {
            logger.error('Error iniciando FileWatcher', err);
            setSnackbar({
                open: true,
                message: formatUploadApiAxiosError(err, 'Error iniciando FileWatcher'),
                severity: 'error'
            });
        } finally {
            setFileWatcherLoading(false);
        }
    };

    const handleRegenerateAll = async () => {
        try {
            setRegenerating(true);
            const body: { fromDate?: string; verbose?: boolean } = regenerateFromDate ? { fromDate: regenerateFromDate } : {};
            body.verbose = regenerateVerbose;
            const endpoint =
                regenerateFlow === 'stability'
                    ? INGESTION_ENDPOINTS.REGENERATE_STABILITY_FULL
                    : INGESTION_ENDPOINTS.REGENERATE_ALL;
            const response = await apiService.post<{ success: boolean; message?: string; error?: string }>(
                endpoint,
                body,
                getOrgConfig()
            );
            if (response?.success) {
                setSnackbar({
                    open: true,
                    message: response.message || 'Regeneración iniciada en segundo plano.',
                    severity: 'success'
                });
                setRegenerateDialogOpen(false);
                setRegenerateFromDate('');
            } else {
                setSnackbar({
                    open: true,
                    message: formatUploadApiErrorBody(
                        response as { message?: string; error?: string; code?: string; details?: unknown },
                        response?.error || 'Error al iniciar regeneración.'
                    ),
                    severity: 'error'
                });
            }
        } catch (err: unknown) {
            logger.error('Error iniciando regeneración', err);
            const ax = err as { response?: { status?: number } };
            setSnackbar({
                open: true,
                message: formatUploadApiAxiosError(err, 'Error al iniciar regeneración.'),
                severity: ax.response?.status === 409 ? 'warning' : 'error'
            });
        } finally {
            setRegenerating(false);
        }
    };

    const handleRegenerateEvents = async () => {
        try {
            setRegeneratingEvents(true);
            const response = await apiService.post<{ success: boolean; message?: string; error?: string }>(
                INGESTION_ENDPOINTS.REGENERATE_EVENTS,
                {},
                getOrgConfig()
            );
            if (response?.success) {
                setSnackbar({
                    open: true,
                    message: response.message || 'Regeneración de eventos iniciada en segundo plano.',
                    severity: 'success'
                });
                setRegenerateEventsDialogOpen(false);
            } else {
                setSnackbar({
                    open: true,
                    message: formatUploadApiErrorBody(
                        response as { message?: string; error?: string; code?: string; details?: unknown },
                        response?.error || 'Error al iniciar regeneración de eventos.'
                    ),
                    severity: 'error'
                });
            }
        } catch (err: unknown) {
            logger.error('Error iniciando regeneración de eventos', err);
            const ax = err as { response?: { status?: number } };
            setSnackbar({
                open: true,
                message: formatUploadApiAxiosError(err, 'Error al iniciar regeneración de eventos.'),
                severity: ax.response?.status === 409 ? 'warning' : 'error'
            });
        } finally {
            setRegeneratingEvents(false);
        }
    };

    const handleBackupDb = async () => {
        try {
            setBackingUp(true);
            const response = await apiService.post<{ success: boolean; message?: string; error?: string }>(
                INGESTION_ENDPOINTS.BACKUP_DB,
                {},
                getOrgConfig()
            );
            if (response?.success) {
                setSnackbar({
                    open: true,
                    message: response.message || 'Backup iniciado. El archivo se guardará en backups/',
                    severity: 'success'
                });
            } else {
                setSnackbar({
                    open: true,
                    message: formatUploadApiErrorBody(
                        response as { message?: string; error?: string; code?: string; details?: unknown },
                        response?.error || 'Error al iniciar backup.'
                    ),
                    severity: 'error'
                });
            }
        } catch (err: unknown) {
            logger.error('Error iniciando backup', err);
            setSnackbar({
                open: true,
                message: formatUploadApiAxiosError(err, 'Error al iniciar backup.'),
                severity: 'error'
            });
        } finally {
            setBackingUp(false);
        }
    };

    const handleFileWatcherStop = async () => {
        try {
            setFileWatcherLoading(true);
            const response = await apiService.post<{ success: boolean; message: string; status: { isWatching: boolean; autoProcess: boolean } }>(
                INGESTION_ENDPOINTS.FILEWATCHER_STOP,
                {},
                getOrgConfig()
            );

            if (response.success && response.data) {
                setFileWatcherStatus(response.data.status);
                setSnackbar({
                    open: true,
                    message: (response.data as { message?: string }).message || response.message || 'FileWatcher detenido exitosamente',
                    severity: 'success'
                });
            } else {
                throw new Error(response.error || 'Error deteniendo FileWatcher');
            }
        } catch (err: unknown) {
            logger.error('Error deteniendo FileWatcher', err);
            setSnackbar({
                open: true,
                message: formatUploadApiAxiosError(err, 'Error deteniendo FileWatcher'),
                severity: 'error'
            });
        } finally {
            setFileWatcherLoading(false);
        }
    };

    const loadData = async () => {
        try {
            setLoading(true);
            setError(null);

            if (isViewingAllOrgs && organizations.length > 0) {
                // Vista "Todas": cargar datos de cada org en paralelo
                const dateToUse = selectedDate;
                const results: OrgData[] = await Promise.all(
                    organizations.map(async (org) => {
                        const cfg = getOrgConfig(org.id);
                        const [dailyRes, summaryRes, jobsRes] = await Promise.all([
                            apiService.get<DailySummary>(
                                INGESTION_ENDPOINTS.DAILY_SUMMARY(dateToUse),
                                cfg
                            ),
                            apiService.get<IngestionSummary>(
                                INGESTION_ENDPOINTS.SUMMARY,
                                cfg
                            ),
                            apiService.get<{ jobs: IngestionJob[] }>(
                                `${INGESTION_ENDPOINTS.JOBS}?limit=50`,
                                cfg
                            )
                        ]);
                        const jobs = (jobsRes.success && jobsRes.data?.jobs)
                            ? jobsRes.data.jobs.filter((j: IngestionJob) => j.fileType && !j.fileType.toUpperCase().includes('CAN'))
                            : [];
                        return {
                            orgId: org.id,
                            orgName: org.name,
                            dailySummary: dailyRes.success && dailyRes.data ? dailyRes.data : null,
                            summary: summaryRes.success && summaryRes.data ? summaryRes.data : null,
                            jobs
                        };
                    })
                );
                setMultiOrgData(results);
                setDailySummary(null);
                setSummary(null);
                setJobs([]);
            } else {
                // Vista una sola org
                setMultiOrgData([]);
                let dateToUse = selectedDate;
                if (autoFindData) {
                    logger.info('🔍 Buscando datos recientes de los últimos 7 días...');
                    const today = new Date();
                    let dataFound = false;
                    for (let i = 0; i < 7 && !dataFound; i++) {
                        const testDate = new Date(today);
                        testDate.setDate(today.getDate() - i);
                        const dateStr = testDate.toISOString().split('T')[0];
                        try {
                            const dailyResponse = await apiService.get<DailySummary>(
                                INGESTION_ENDPOINTS.DAILY_SUMMARY(dateStr),
                                getOrgConfig()
                            );
                            if (dailyResponse.success && dailyResponse.data && dailyResponse.data.summary.totalVehicles > 0) {
                                setSelectedDate(dateStr);
                                setDailySummary(dailyResponse.data);
                                setAutoFindData(false);
                                dateToUse = dateStr;
                                dataFound = true;
                                break;
                            }
                        } catch {
                            continue;
                        }
                    }
                    if (!dataFound) {
                        setAutoFindData(false);
                        setError('No se encontraron datos de los últimos 7 días. Usa el selector de fecha para buscar en un rango específico.');
                        setLoading(false);
                        return;
                    }
                } else {
                    const dailyResponse = await apiService.get<DailySummary>(
                        INGESTION_ENDPOINTS.DAILY_SUMMARY(dateToUse),
                        getOrgConfig()
                    );
                    if (dailyResponse.success && dailyResponse.data) {
                        setDailySummary(dailyResponse.data);
                    }
                }
                const summaryResponse = await apiService.get<IngestionSummary>(
                    INGESTION_ENDPOINTS.SUMMARY,
                    getOrgConfig()
                );
                if (summaryResponse.success && summaryResponse.data) {
                    setSummary(summaryResponse.data);
                }
                const jobsResponse = await apiService.get<{ jobs: IngestionJob[] }>(
                    `${INGESTION_ENDPOINTS.JOBS}?limit=50`,
                    getOrgConfig()
                );
                if (jobsResponse.success && jobsResponse.data?.jobs) {
                    const filteredJobs = jobsResponse.data.jobs.filter(
                        (job: IngestionJob) => job.fileType && !job.fileType.toUpperCase().includes('CAN')
                    );
                    setJobs(filteredJobs);
                }
            }
        } catch (err: unknown) {
            logger.error('Error cargando datos de ingesta', err);
            setError(
                formatUploadApiAxiosError(
                    err,
                    'Error cargando datos. Verifica que el backend esté funcionando correctamente.'
                )
            );
        } finally {
            setLoading(false);
        }
    };

    const getDefaultStartDate = () => {
        const defaultDate = new Date();
        defaultDate.setDate(defaultDate.getDate() - 7);
        return defaultDate.toISOString().split('T')[0];
    };

    const handleDateChange = (event: React.ChangeEvent<HTMLInputElement>) => {
        setSelectedDate(event.target.value);
    };

    const toggleVehicleExpansion = (vehicleId: string) => {
        const newExpanded = new Set(expandedVehicles);
        if (newExpanded.has(vehicleId)) {
            newExpanded.delete(vehicleId);
        } else {
            newExpanded.add(vehicleId);
        }
        setExpandedVehicles(newExpanded);
    };

    const _getVehicleStatusColor = (vehicle: VehicleSummary) => {
        if (vehicle.successfulSessions > 0 && vehicle.failedUploads === 0 && vehicle.missingFiles.length === 0) {
            return 'success';
        } else if (vehicle.failedUploads > 0 || vehicle.missingFiles.length > 0) {
            return 'error';
        } else if (vehicle.uploadedFiles.length > 0) {
            return 'warning';
        }
        return 'default';
    };

    const getVehicleStatusIcon = (vehicle: VehicleSummary) => {
        if (vehicle.successfulSessions > 0 && vehicle.failedUploads === 0 && vehicle.missingFiles.length === 0) {
            return <CheckIcon color="success" />;
        } else if (vehicle.failedUploads > 0 || vehicle.missingFiles.length > 0) {
            return <ErrorIcon color="error" />;
        } else if (vehicle.uploadedFiles.length > 0) {
            return <WarningIcon color="warning" />;
        }
        return <FolderIcon />;
    };

    const handleScanClick = () => {
        setScanStartDate(getDefaultStartDate());
        setScanDialogOpen(true);
    };

    const handleScan = async () => {
        try {
            setScanning(true);
            setScanDialogOpen(false);

            const payload: IngestionScanRequestBody = {};
            if (scanStartDate) {
                payload.startDate = scanStartDate;
            }
            if (user?.role === 'ADMIN' && scanAllOrgs) {
                if (ingestIntoAllOrgs && organizations.length > 0) {
                    payload.organizationIds = organizations.map((o) => o.id);
                    payload.ingestIntoAllOrgs = true;
                } else {
                    payload.scanAll = true;
                }
            }

            const response = await apiService.post<IngestionScanResultData>(
                INGESTION_ENDPOINTS.SCAN,
                payload,
                getOrgConfig()
            );

            if (response.success) {
                const scanData = response.data;
                setSnackbar({
                    open: true,
                    message: `Escaneo completado: ${scanData.filesDetected ?? 0} archivos detectados, ${scanData.jobsCreated ?? 0} jobs creados`,
                    severity: 'success'
                });
                await loadData();
            } else {
                setSnackbar({
                    open: true,
                    message: formatUploadApiErrorBody(
                        response as { message?: string; error?: string; code?: string; details?: unknown },
                        response.error || 'Error en escaneo'
                    ),
                    severity: 'error'
                });
            }
        } catch (err: unknown) {
            logger.error('Error ejecutando escaneo', err);
            setSnackbar({
                open: true,
                message: formatUploadApiAxiosError(err, 'Error en escaneo'),
                severity: 'error'
            });
        } finally {
            setScanning(false);
        }
    };

    interface ScanResult {
        filesDetected?: number;
        jobsCreated?: number;
    }

    interface ProcessResult {
        jobsCompleted?: number;
    }

    const runProcess = async (limit?: number, concurrency?: number) => {
        const payload: Record<string, number> = {};
        if (limit !== undefined) payload.limit = limit;
        if (concurrency !== undefined && concurrency > 1) payload.concurrency = concurrency;
        const response = await apiService.post<IngestionProcessResultData>(
            INGESTION_ENDPOINTS.PROCESS,
            payload,
            getOrgConfig()
        );
        if (!response.success) throw new Error(response.error || 'Error en procesamiento');
        return response as IngestionProcessPostResponse;
    };

    const handleProcess = async () => {
        try {
            setProcessing(true);
            const response = await runProcess();
            const data = response.data;
            const pending = response.pendingJobsRemaining ?? 0;
            const suggest = response.suggestContinue === true;
            let message = `Procesamiento completado: ${data.jobsCompleted ?? 0} jobs completados`;
            if (suggest && pending > 0) {
                message += `. Quedan ${pending} pendientes. Pulse "Procesar" de nuevo para continuar.`;
            }
            setSnackbar({ open: true, message, severity: 'success' });
            await loadData();
        } catch (err: unknown) {
            logger.error('Error ejecutando procesamiento', err);
            setSnackbar({
                open: true,
                message: formatUploadApiAxiosError(err, 'Error en procesamiento'),
                severity: 'error'
            });
        } finally {
            setProcessing(false);
        }
    };

    const handleProcessAll = async () => {
        try {
            setProcessing(true);
            const response = await runProcess(999, 4);
            const data = response.data;
            setSnackbar({
                open: true,
                message: `Procesamiento completado (sin límite): ${data.jobsCompleted ?? 0} jobs completados`,
                severity: 'success'
            });
            await loadData();
        } catch (err: unknown) {
            logger.error('Error ejecutando procesamiento sin límite', err);
            setSnackbar({
                open: true,
                message: formatUploadApiAxiosError(err, 'Error en procesamiento sin límite'),
                severity: 'error'
            });
        } finally {
            setProcessing(false);
        }
    };

    const handleForceRescanClick = () => {
        setForceStartDate(''); // Vacío = reprocesar todos los archivos; el usuario puede opcionalmente elegir una fecha
        setForceRescanDialogOpen(true);
    };

    const handleForceRescan = async () => {
        try {
            setForceRescanning(true);
            setForceRescanDialogOpen(false);

            const payload: IngestionScanRequestBody = {};
            if (forceStartDate) {
                payload.startDate = forceStartDate;
            }
            if (user?.role === 'ADMIN' && forceScanAllOrgs) {
                if (forceIngestIntoAllOrgs && organizations.length > 0) {
                    payload.organizationIds = organizations.map((o) => o.id);
                    payload.ingestIntoAllOrgs = true;
                } else {
                    payload.scanAll = true;
                }
            }

            const response = await apiService.post<IngestionScanResultData>(
                INGESTION_ENDPOINTS.FORCE_RESCAN,
                payload,
                getOrgConfig()
            );

            if (response.success) {
                const rescanData = response.data;
                setSnackbar({
                    open: true,
                    message:
                        response.message ||
                        `Force rescan completado: ${rescanData.filesDetected ?? 0} archivos detectados, ${rescanData.jobsCreated ?? 0} jobs creados`,
                    severity: 'success'
                });
                await loadData();
            } else {
                setSnackbar({
                    open: true,
                    message: formatUploadApiErrorBody(
                        response as { message?: string; error?: string; code?: string; details?: unknown },
                        response.error || 'Error en force rescan'
                    ),
                    severity: 'error'
                });
            }
        } catch (err: unknown) {
            logger.error('Error ejecutando force rescan', err);
            setSnackbar({
                open: true,
                message: formatUploadApiAxiosError(err, 'Error en force rescan'),
                severity: 'error'
            });
        } finally {
            setForceRescanning(false);
        }
    };

    const handleFixPending = async () => {
        try {
            setFixingPending(true);

            const response = await apiService.post<FixPendingResultData>(
                INGESTION_ENDPOINTS.FIX_PENDING,
                {},
                getOrgConfig()
            );

            if (response.success) {
                const fixedCount = response.data.fixed ?? 0;
                setSnackbar({
                    open: true,
                    message: response.message || `Corrección completada: ${fixedCount} archivos corregidos`,
                    severity: 'success'
                });
                await loadData();
            } else {
                setSnackbar({
                    open: true,
                    message: formatUploadApiErrorBody(
                        response as { message?: string; error?: string; code?: string; details?: unknown },
                        response.error || 'Error en corrección'
                    ),
                    severity: 'error'
                });
            }
        } catch (err: unknown) {
            logger.error('Error ejecutando corrección de PENDING', err);
            setSnackbar({
                open: true,
                message: formatUploadApiAxiosError(err, 'Error en corrección de PENDING'),
                severity: 'error'
            });
        } finally {
            setFixingPending(false);
        }
    };

    const handleDeleteAllSessions = async (orgsToDelete?: string[]) => {
        const orgIds = orgsToDelete ?? selectedOrgsToDelete;
        try {
            setDeletingSessions(true);
            setDeleteDialogOpen(false);

            const body: { organizationIds?: string[] } = {};
            if (user?.role === 'ADMIN' && orgIds.length > 0) {
                body.organizationIds = orgIds;
            }

            interface DeleteAllSessionsResult {
                deleted?: {
                    sessions?: number;
                    events?: number;
                    gps?: number;
                    can?: number;
                    geofenceEvents?: number;
                };
            }
            // ✅ Aumentar timeout a 150 segundos (backend tiene 120s, dar margen)
            const response = await apiService.post<CleanAllSessionsResponseData>(
                '/api/clean-all-sessions',
                body,
                { timeout: 150000 } // 150 segundos (2.5 minutos) - suficiente para operaciones de limpieza masiva
            );

            if (response.success) {
                const deleted = response.data.deleted;
                const eventCount = deleted.events ?? deleted.stabilityEvents ?? 0;
                setSnackbar({
                    open: true,
                    message: `✅ Todas las sesiones eliminadas: ${deleted.sessions || 0} sesiones, ${eventCount} eventos, ${deleted.gps || 0} GPS, ${deleted.can || 0} CAN, ${deleted.geofenceEvents || 0} geocercas`,
                    severity: 'success'
                });
                await loadData();
            } else {
                setSnackbar({
                    open: true,
                    message: formatUploadApiErrorBody(
                        response as { message?: string; error?: string; code?: string; details?: unknown },
                        response.error || 'Error borrando sesiones'
                    ),
                    severity: 'error'
                });
            }
        } catch (err: unknown) {
            logger.error('Error borrando todas las sesiones', err);
            const e = err as { code?: string; message?: string };
            const timeoutMsg =
                e.code === 'ECONNABORTED' || e.message?.includes('timeout')
                    ? 'La operación está tardando más de lo esperado. Por favor, espera unos minutos y verifica el estado.'
                    : formatUploadApiAxiosError(err, 'Error borrando sesiones');
            setSnackbar({
                open: true,
                message: timeoutMsg,
                severity: 'error'
            });
        } finally {
            setDeletingSessions(false);
        }
    };

    const getStatusColor = (status: string, job?: IngestionJob) => {
        if (job?.status === 'COMPLETED' && job?.errorDetails?.completedReason === 'FIX_PENDING_RECONCILED') {
            return 'default';
        }
        switch (status) {
            case 'COMPLETED': return 'success';
            case 'FAILED': return 'error';
            case 'PROCESSING': return 'info';
            case 'PENDING': return 'warning';
            default: return 'default';
        }
    };

    const getStatusIcon = (status: string) => {
        switch (status) {
            case 'COMPLETED': return <CheckIcon fontSize="small" />;
            case 'FAILED': return <ErrorIcon fontSize="small" />;
            case 'PROCESSING': return <CircularProgress size={16} />;
            case 'PENDING': return <ScheduleIcon fontSize="small" />;
            default: return null;
        }
    };

    const getStatusLabel = (job: IngestionJob): string => {
        const ed = job.errorDetails;
        if (job.status === 'PENDING' && ed) {
            if (ed.blockedReason === 'INCOMPLETE_GROUP') {
                const missing = ed.missingTypes?.length ? ed.missingTypes.join(', ') : 'archivos';
                return `Pendiente: falta ${missing}`;
            }
            if (ed.blockedReason === 'DUPLICATE_SESSION') {
                return 'Bloqueado: ya existe sesión';
            }
            if (ed.blockedReason === 'TRAINING_ALREADY_FINISHED') {
                return 'Bloqueado: training ya finalizado';
            }
        }
        if (job.status === 'COMPLETED' && ed) {
            if (ed.completedReason === 'FIX_PENDING_RECONCILED') {
                return 'Completado por reconciliación';
            }
            if (ed.completedReason === 'TRAINING_MERGED') {
                return 'Completado: merge con TRAINING';
            }
            if (ed.completedReason === 'DUPLICATE_SESSION') {
                return 'Completado: sesión existente';
            }
            if (ed.skippedReason === 'CAN_FILE' || ed.skippedReason === 'SKIPPED_CAN') {
                return 'Archivo CAN (omitido)';
            }
        }
        if (job.status === 'PROCESSING') return 'En cola de procesamiento';
        return job.status;
    };

    if (loading && !summary && !multiOrgData.length) {
        return (
            <Container maxWidth="lg" sx={{ mt: 4, mb: 4 }}>
                <Box display="flex" justifyContent="center" alignItems="center" minHeight="400px">
                    <CircularProgress />
                </Box>
            </Container>
        );
    }

    if (error && !summary && !multiOrgData.length) {
        return (
            <Container maxWidth="lg" sx={{ mt: 4, mb: 4 }}>
                <Alert severity="error">{error}</Alert>
            </Container>
        );
    }

    return (
        <Container maxWidth="xl" sx={{ mt: 2, mb: 2 }}>
            {/* Header */}
            <Box sx={{ mb: 2 }}>
                <Box sx={{ display: 'flex', alignItems: 'center', mb: 1 }}>
                    <TimelineIcon sx={{ fontSize: 32, color: 'primary.main', mr: 1.5 }} />
                    <Box>
                        <Typography variant="h5" fontWeight="bold" sx={{ color: 'primary.main', mb: 0.5 }}>
                            Panel Completo de Ingesta
                        </Typography>
                        <Typography variant="body2" color="text.secondary">
                            Resumen diario de subidas y gestión completa de ingesta automática
                        </Typography>
                    </Box>
                </Box>

                {/* Banner: Organización actual — siempre visible */}
                <Alert
                    severity="info"
                    icon={<BusinessIcon />}
                    sx={{
                        mb: 2,
                        py: 1,
                        '& .MuiAlert-message': { width: '100%' }
                    }}
                >
                    <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 2 }}>
                        <Typography variant="subtitle1" fontWeight="600">
                            📍 Viendo datos de: <strong>{selectedOrgName || user?.organizationName || 'Seleccionar organización'}</strong>
                        </Typography>
                        {user?.role === 'ADMIN' && organizations.length > 0 && (
                            <FormControl size="small" sx={{ minWidth: 260 }}>
                                <InputLabel id="ingestion-org-select-label">Cambiar organización</InputLabel>
                                <Select
                                    labelId="ingestion-org-select-label"
                                    value={selectedOrgId || ''}
                                    label="Cambiar organización"
                                    onChange={(e) => {
                                        const id = e.target.value as string;
                                        setSelectedOrgId(id);
                                        if (id === ALL_ORGS) {
                                            setSelectedOrgName('Todas las organizaciones');
                                        } else {
                                            const found = organizations.find((o) => o.id === id);
                                            setSelectedOrgName(found?.name || id);
                                        }
                                        loadData();
                                    }}
                                >
                                    <MenuItem value={ALL_ORGS}>
                                        📊 Todas las organizaciones
                                    </MenuItem>
                                    {organizations.map((org) => (
                                        <MenuItem key={org.id} value={org.id}>
                                            {org.name}
                                        </MenuItem>
                                    ))}
                                </Select>
                            </FormControl>
                        )}
                    </Box>
                </Alert>

                {/* Selector de fecha para resumen diario */}
                <Card sx={{ mb: 2, p: 1.5 }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                        <CalendarIcon />
                        <TextField
                            label="Fecha del resumen diario"
                            type="date"
                            value={selectedDate}
                            onChange={handleDateChange}
                            InputLabelProps={{ shrink: true }}
                            sx={{ minWidth: 200 }}
                        />
                        <Button
                            variant="outlined"
                            startIcon={<RefreshIcon />}
                            onClick={loadData}
                            disabled={loading}
                        >
                            Actualizar
                        </Button>
                        <Button
                            variant="contained"
                            color="secondary"
                            onClick={() => {
                                setAutoFindData(true);
                                loadData();
                            }}
                            disabled={loading}
                        >
                            🔍 Encontrar Datos
                        </Button>
                    </Box>
                </Card>

            </Box>

            {/* SECCIÓN 1: Acciones de Gestión (lo más importante para el usuario) */}
            <Box sx={{ mb: 2 }}>
                {/* Control de FileWatcher */}
                <Card sx={{ mb: 2, background: 'linear-gradient(135deg, #e8f5e9 0%, #c8e6c9 100%)', border: '1px solid #4CAF50' }}>
                    <CardContent sx={{ p: 2 }}>
                        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 1.5 }}>
                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
                                <SettingsIcon sx={{ fontSize: 28, color: '#4CAF50' }} />
                                <Box>
                                    <Typography variant="subtitle1" fontWeight="600" sx={{ color: '#2E7D32' }}>
                                        FileWatcher - Detección Automática
                                    </Typography>
                                    <Typography variant="caption" color="text.secondary">
                                        Monitoreo en tiempo real de archivos nuevos
                                    </Typography>
                                </Box>
                            </Box>
                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                                {fileWatcherStatus && (
                                    <>
                                        <Chip
                                            icon={fileWatcherStatus.isWatching ? <VisibilityIcon /> : <VisibilityOffIcon />}
                                            label={fileWatcherStatus.isWatching ? 'Activo' : 'Inactivo'}
                                            color={fileWatcherStatus.isWatching ? 'success' : 'default'}
                                            sx={{ fontWeight: 'bold' }}
                                        />
                                        {fileWatcherStatus.isWatching && fileWatcherStatus.autoProcess && (
                                            <Chip
                                                label="Procesamiento Automático"
                                                color="info"
                                                size="small"
                                            />
                                        )}
                                    </>
                                )}
                            </Box>
                        </Box>
                        <Grid container spacing={2}>
                            <Grid item xs={12} sm={6} md={3}>
                                <Button
                                    variant="contained"
                                    fullWidth
                                    color="success"
                                    startIcon={fileWatcherLoading ? <CircularProgress size={20} /> : <VisibilityIcon />}
                                    onClick={() => handleFileWatcherStart(false)}
                                    disabled={fileWatcherLoading || (fileWatcherStatus?.isWatching === true)}
                                    sx={{
                                        background: fileWatcherStatus?.isWatching ? 'grey.400' : 'linear-gradient(135deg, #4CAF50 0%, #45a049 100%)',
                                        '&:hover': {
                                            background: fileWatcherStatus?.isWatching ? 'grey.400' : 'linear-gradient(135deg, #388E3C 0%, #2E7D32 100%)'
                                        }
                                    }}
                                >
                                    {fileWatcherStatus?.isWatching ? 'Ya está activo' : 'Iniciar FileWatcher'}
                                </Button>
                            </Grid>
                            <Grid item xs={12} sm={6} md={3}>
                                <Button
                                    variant="contained"
                                    fullWidth
                                    color="success"
                                    startIcon={fileWatcherLoading ? <CircularProgress size={20} /> : <PlayIcon />}
                                    onClick={() => handleFileWatcherStart(true)}
                                    disabled={fileWatcherLoading || (fileWatcherStatus?.isWatching === true && fileWatcherStatus?.autoProcess === true)}
                                    sx={{
                                        background: (fileWatcherStatus?.isWatching === true && fileWatcherStatus?.autoProcess === true) ? 'grey.400' : 'linear-gradient(135deg, #66BB6A 0%, #4CAF50 100%)',
                                        '&:hover': {
                                            background: (fileWatcherStatus?.isWatching === true && fileWatcherStatus?.autoProcess === true) ? 'grey.400' : 'linear-gradient(135deg, #4CAF50 0%, #388E3C 100%)'
                                        }
                                    }}
                                >
                                    {fileWatcherStatus?.isWatching && fileWatcherStatus?.autoProcess ? 'Auto-proceso activo' : 'Iniciar con Auto-proceso'}
                                </Button>
                            </Grid>
                            <Grid item xs={12} sm={6} md={3}>
                                <Button
                                    variant="outlined"
                                    fullWidth
                                    color="error"
                                    startIcon={fileWatcherLoading ? <CircularProgress size={20} /> : <VisibilityOffIcon />}
                                    onClick={handleFileWatcherStop}
                                    disabled={fileWatcherLoading || (fileWatcherStatus?.isWatching === false)}
                                    sx={{ borderWidth: 2 }}
                                >
                                    Detener FileWatcher
                                </Button>
                            </Grid>
                            <Grid item xs={12} sm={6} md={3}>
                                <Button
                                    variant="outlined"
                                    fullWidth
                                    startIcon={<RefreshIcon />}
                                    onClick={loadFileWatcherStatus}
                                    disabled={fileWatcherLoading}
                                    sx={{ borderWidth: 2 }}
                                >
                                    Actualizar Estado
                                </Button>
                            </Grid>
                        </Grid>
                        <Alert severity="info" sx={{ mt: 1.5, py: 0.5 }}>
                            <Typography variant="caption">
                                <strong>FileWatcher:</strong> Detecta archivos nuevos en tiempo real.
                                <strong> Procesamiento automático:</strong> Procesa automáticamente los archivos detectados.
                                <strong> Escaneo periódico:</strong> Se ejecuta cada 6 horas automáticamente.
                            </Typography>
                        </Alert>
                    </CardContent>
                </Card>

                {/* Botones de acción */}
                <Card sx={{ mb: 2, background: 'linear-gradient(135deg, #f8f9fa 0%, #e9ecef 100%)' }}>
                    <CardContent sx={{ p: 2 }}>
                        <Typography variant="subtitle1" fontWeight="600" gutterBottom sx={{ display: 'flex', alignItems: 'center', mb: 1.5 }}>
                            <PlayIcon sx={{ mr: 1, color: 'primary.main', fontSize: 20 }} />
                            Acciones de Gestión
                        </Typography>
                        {/* Regenerar todo servidor - acción destacada */}
                        {!isViewingAllOrgs && (
                            <Box sx={{ mb: 2, p: 1.5, bgcolor: 'action.hover', borderRadius: 1, border: '1px solid', borderColor: 'primary.main' }}>
                                <Button
                                    variant="contained"
                                    color="primary"
                                    size="medium"
                                    startIcon={regenerating ? <CircularProgress size={20} color="inherit" /> : <StorageIcon />}
                                    onClick={() => {
                                        setRegenerateFlow('server');
                                        setRegenerateDialogOpen(true);
                                    }}
                                    disabled={scanning || processing || forceRescanning || regenerating || regeneratingEvents || deletingSessions}
                                    sx={{
                                        background: 'linear-gradient(135deg, #1976d2 0%, #1565c0 100%)',
                                        '&:hover': { background: 'linear-gradient(135deg, #1565c0 0%, #0d47a1 100%)' }
                                    }}
                                >
                                    {regenerating ? 'Iniciando...' : 'Regenerar todo servidor'}
                                </Button>
                                <Typography variant="caption" color="text.secondary" sx={{ ml: 1, display: 'inline-block' }}>
                                    Segmentos, eventos, violaciones y KPIs
                                </Typography>
                                <Button
                                    variant="contained"
                                    color="secondary"
                                    size="medium"
                                    startIcon={regenerating ? <CircularProgress size={20} color="inherit" /> : <AssessmentIcon />}
                                    onClick={() => {
                                        setRegenerateFlow('stability');
                                        setRegenerateDialogOpen(true);
                                    }}
                                    disabled={scanning || processing || forceRescanning || regenerating || regeneratingEvents || deletingSessions}
                                    sx={{ ml: 1.5 }}
                                >
                                    {regenerating ? 'Iniciando...' : 'Regenerar estabilidad e incidencias'}
                                </Button>
                                <Typography variant="caption" color="text.secondary" sx={{ ml: 0.5, display: 'block', mt: 0.5 }}>
                                    Mismo flujo que script recalcular-incidencias-y-kpis (producción)
                                </Typography>
                                <Button
                                    variant="outlined"
                                    size="medium"
                                    startIcon={regeneratingEvents ? <CircularProgress size={20} color="inherit" /> : <TimelineIcon />}
                                    onClick={() => setRegenerateEventsDialogOpen(true)}
                                    disabled={scanning || processing || forceRescanning || regenerating || regeneratingEvents || deletingSessions}
                                    sx={{ ml: 1.5, borderWidth: 2 }}
                                >
                                    {regeneratingEvents ? 'Iniciando...' : 'Regenerar eventos (minSamples)'}
                                </Button>
                                <Typography variant="caption" color="text.secondary" sx={{ ml: 1, display: 'block', mt: 0.5 }}>
                                    Solo eventos de estabilidad. Descarta episodios &lt;3 muestras.
                                </Typography>
                            </Box>
                        )}
                        {/* Fila 1: Escaneo + Procesar (25) + Procesar todos + Reprocesar eventos - siempre visible */}
                        <Grid container spacing={1.5}>
                            <Grid item xs={12} sm={3}>
                                <Button
                                    variant="contained"
                                    fullWidth
                                    size="small"
                                    startIcon={scanning ? <CircularProgress size={16} /> : <RefreshIcon />}
                                    onClick={handleScanClick}
                                    disabled={scanning || processing || forceRescanning || deletingSessions}
                                    sx={{
                                        background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
                                        '&:hover': {
                                            background: 'linear-gradient(135deg, #5a6fd8 0%, #6b4190 100%)'
                                        }
                                    }}
                                >
                                    {scanning ? 'Escaneando...' : 'Escaneo Manual'}
                                </Button>
                            </Grid>
                            <Grid item xs={12} sm={3}>
                                <Button
                                    variant="contained"
                                    fullWidth
                                    size="small"
                                    color="success"
                                    startIcon={processing ? <CircularProgress size={16} /> : <PlayIcon />}
                                    onClick={handleProcess}
                                    disabled={scanning || processing || forceRescanning || deletingSessions}
                                    sx={{
                                        background: 'linear-gradient(135deg, #4CAF50 0%, #45a049 100%)',
                                        '&:hover': {
                                            background: 'linear-gradient(135deg, #388E3C 0%, #2E7D32 100%)'
                                        }
                                    }}
                                >
                                    {processing ? 'Procesando...' : 'Procesar (25 grupos)'}
                                </Button>
                            </Grid>
                            <Grid item xs={12} sm={3}>
                                <Button
                                    variant="contained"
                                    fullWidth
                                    size="small"
                                    color="primary"
                                    startIcon={processing ? <CircularProgress size={16} /> : <PlayIcon />}
                                    onClick={handleProcessAll}
                                    disabled={scanning || processing || forceRescanning || deletingSessions}
                                    sx={{
                                        background: 'linear-gradient(135deg, #1976d2 0%, #1565c0 100%)',
                                        '&:hover': {
                                            background: 'linear-gradient(135deg, #1565c0 0%, #0d47a1 100%)'
                                        }
                                    }}
                                >
                                    {processing ? 'Procesando...' : 'Procesar todos sin límite'}
                                </Button>
                            </Grid>
                            <Grid item xs={12} sm={3}>
                                <Button
                                    variant="outlined"
                                    fullWidth
                                    size="small"
                                    color="secondary"
                                    startIcon={regeneratingEvents ? <CircularProgress size={16} /> : <TimelineIcon />}
                                    onClick={() => setRegenerateEventsDialogOpen(true)}
                                    disabled={scanning || processing || forceRescanning || regenerating || regeneratingEvents || deletingSessions || isViewingAllOrgs}
                                    title={isViewingAllOrgs ? 'Selecciona una organización' : 'Regenera solo eventos de estabilidad (minSamples)'}
                                >
                                    {regeneratingEvents ? 'Iniciando...' : 'Reprocesar eventos estabilidad'}
                                </Button>
                            </Grid>
                            <Grid item xs={12} sm={6} md={4}>
                                <Button
                                    variant="contained"
                                    fullWidth
                                    size="small"
                                    color="warning"
                                    startIcon={forceRescanning ? <CircularProgress size={16} /> : <RestartIcon />}
                                    onClick={handleForceRescanClick}
                                    disabled={scanning || processing || forceRescanning || deletingSessions}
                                    sx={{
                                        background: 'linear-gradient(135deg, #FF9800 0%, #F57C00 100%)',
                                        '&:hover': {
                                            background: 'linear-gradient(135deg, #E65100 0%, #BF360C 100%)'
                                        }
                                    }}
                                >
                                    {forceRescanning ? 'Procesando...' : 'Reprocesar'}
                                </Button>
                            </Grid>
                            <Grid item xs={12} sm={6} md={4}>
                                <Button
                                    variant="outlined"
                                    fullWidth
                                    size="small"
                                    color="info"
                                    startIcon={fixingPending ? <CircularProgress size={16} /> : <CheckIcon />}
                                    onClick={handleFixPending}
                                    disabled={scanning || processing || forceRescanning || fixingPending || deletingSessions}
                                    sx={{ borderWidth: 2 }}
                                >
                                    {fixingPending ? 'Corrigiendo...' : 'Corregir Huérfanos'}
                                </Button>
                            </Grid>
                            <Grid item xs={12} sm={6} md={4}>
                                <Button
                                    variant="outlined"
                                    fullWidth
                                    size="small"
                                    color="secondary"
                                    startIcon={regenerating ? <CircularProgress size={16} /> : <BuildIcon />}
                                    onClick={() => {
                                        setRegenerateFlow('server');
                                        setRegenerateDialogOpen(true);
                                    }}
                                    disabled={scanning || processing || forceRescanning || regenerating || regeneratingEvents || deletingSessions || isViewingAllOrgs}
                                    sx={{ borderWidth: 2 }}
                                    title={isViewingAllOrgs ? 'Selecciona una organización' : 'Regenera segmentos, eventos, violaciones y KPIs'}
                                >
                                    {regenerating ? 'Iniciando...' : 'Regenerar Datos'}
                                </Button>
                            </Grid>
                            <Grid item xs={12} sm={6} md={4}>
                                <Button
                                    variant="outlined"
                                    fullWidth
                                    size="small"
                                    color="primary"
                                    startIcon={backingUp ? <CircularProgress size={16} /> : <BackupIcon />}
                                    onClick={handleBackupDb}
                                    disabled={scanning || processing || forceRescanning || backingUp || deletingSessions}
                                    sx={{ borderWidth: 2 }}
                                    title="Ejecuta pg_dump y guarda en backups/"
                                >
                                    {backingUp ? 'Iniciando...' : 'Backup BBDD'}
                                </Button>
                            </Grid>
                            <Grid item xs={12} sm={6} md={4}>
                                <Button
                                    variant="contained"
                                    fullWidth
                                    size="small"
                                    color="error"
                                    startIcon={deletingSessions ? <CircularProgress size={16} /> : <DeleteIcon />}
                                    onClick={() => {
                                        if (user?.role === 'ADMIN' && organizations.length > 0) {
                                            setSelectedOrgsToDelete(
                                                selectedOrgId && selectedOrgId !== ALL_ORGS
                                                    ? [selectedOrgId]
                                                    : organizations.map((o) => o.id)
                                            );
                                        } else {
                                            setSelectedOrgsToDelete([]);
                                        }
                                        setDeleteDialogOpen(true);
                                    }}
                                    disabled={scanning || processing || forceRescanning || deletingSessions}
                                    sx={{
                                        background: 'linear-gradient(135deg, #f44336 0%, #d32f2f 100%)',
                                        '&:hover': {
                                            background: 'linear-gradient(135deg, #d32f2f 0%, #c62828 100%)'
                                        }
                                    }}
                                >
                                    {deletingSessions ? 'Borrando...' : 'Borrar Sesiones'}
                                </Button>
                            </Grid>
                        </Grid>
                        <Box sx={{ mt: 1.5, display: 'flex', justifyContent: 'flex-end' }}>
                            <Button
                                variant="outlined"
                                size="small"
                                startIcon={<RefreshIcon />}
                                onClick={loadData}
                                disabled={scanning || processing || forceRescanning || deletingSessions}
                            >
                                Actualizar Datos
                            </Button>
                        </Box>
                    </CardContent>
                </Card>

                {/* Eliminar todos los datos de un vehículo (solo cuando se ve una org) */}
                {!isViewingAllOrgs && (
                <Card sx={{ mb: 2, background: 'linear-gradient(135deg, #fff3e0 0%, #ffe0b2 100%)', border: '1px solid #FF9800' }}>
                    <CardContent sx={{ p: 2 }}>
                        <Typography variant="subtitle1" fontWeight="600" gutterBottom sx={{ display: 'flex', alignItems: 'center', mb: 1.5 }}>
                            <DeleteIcon sx={{ mr: 1, color: '#E65100', fontSize: 20 }} />
                            Eliminar todos los datos de un vehículo
                        </Typography>
                        <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
                            Se eliminarán de la BDD todas las sesiones, eventos, KPIs, archivos subidos y el propio vehículo. Esta acción es irreversible.
                        </Typography>
                        <Grid container spacing={2} alignItems="center">
                            <Grid item xs={12} sm={6} md={4}>
                                <FormControl fullWidth size="small">
                                    <InputLabel id="vehicle-delete-select-label">Vehículo</InputLabel>
                                    <Select
                                        labelId="vehicle-delete-select-label"
                                        value={vehicleToDeleteId}
                                        label="Vehículo"
                                        onChange={(e) => setVehicleToDeleteId(e.target.value)}
                                        displayEmpty
                                    >
                                        <MenuItem value="">
                                            <em>Seleccionar vehículo</em>
                                        </MenuItem>
                                        {vehiclesList.map((v) => (
                                            <MenuItem key={v.id} value={v.id}>
                                                {v.name} ({v.identifier})
                                            </MenuItem>
                                        ))}
                                    </Select>
                                </FormControl>
                            </Grid>
                            <Grid item xs={12} sm={6} md={4}>
                                <Button
                                    variant="contained"
                                    color="error"
                                    size="small"
                                    startIcon={deletingVehicleData ? <CircularProgress size={16} /> : <DeleteIcon />}
                                    onClick={() => setDeleteVehicleConfirmOpen(true)}
                                    disabled={!vehicleToDeleteId || deletingVehicleData || scanning || processing}
                                    sx={{
                                        background: 'linear-gradient(135deg, #d32f2f 0%, #b71c1c 100%)',
                                        '&:hover': { background: 'linear-gradient(135deg, #b71c1c 0%, #8B0000 100%)' }
                                    }}
                                >
                                    {deletingVehicleData ? 'Eliminando...' : 'Eliminar todos los datos'}
                                </Button>
                            </Grid>
                        </Grid>
                    </CardContent>
                </Card>
                )}
            </Box>

            {/* SECCIÓN 2: KPIs y Estadísticas */}
            <Box sx={{ mb: 2 }}>
                {/* Vista multi-org: cada organización en su propia tarjeta */}
                {isViewingAllOrgs && multiOrgData.length > 0 && (
                    <>
                        <Typography variant="h6" fontWeight="600" sx={{ mb: 2 }}>
                            📊 Resumen por organización — {selectedDate && new Date(selectedDate).toLocaleDateString('es-ES', {
                                weekday: 'long',
                                year: 'numeric',
                                month: 'long',
                                day: 'numeric'
                            })}
                        </Typography>
                        {multiOrgData.map((orgData) => (
                            <Card key={orgData.orgId} sx={{ mb: 2, borderLeft: '4px solid', borderColor: 'primary.main' }}>
                                <CardContent sx={{ p: 2 }}>
                                    <Typography variant="subtitle1" fontWeight="700" sx={{ mb: 1.5, color: 'primary.main' }}>
                                        🏢 {orgData.orgName}
                                    </Typography>
                                    <Grid container spacing={2}>
                                        {orgData.dailySummary && (
                                            <Grid item xs={12} md={6}>
                                                <Typography variant="caption" color="text.secondary" fontWeight="600">
                                                    Resumen diario
                                                </Typography>
                                                <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap', mt: 0.5 }}>
                                                    <Chip size="small" label={`Vehículos: ${orgData.dailySummary.summary.totalVehicles}`} />
                                                    <Chip size="small" color="success" label={`Sesiones: ${orgData.dailySummary.summary.totalSuccessfulSessions}`} />
                                                    <Chip size="small" color="error" label={`Fallidas: ${orgData.dailySummary.summary.totalFailedUploads}`} />
                                                    <Chip size="small" color="warning" label={`Con problemas: ${orgData.dailySummary.summary.vehiclesWithIssues}`} />
                                                </Box>
                                                {orgData.dailySummary.summary.vehiclesWithIssues > 0 && orgData.dailySummary.vehicles && (
                                                    <Box sx={{ mt: 1, pl: 0.5 }}>
                                                        <Typography variant="caption" color="text.secondary" fontWeight="600">
                                                            Detalle de problemas:
                                                        </Typography>
                                                        <Box component="ul" sx={{ m: 0, pl: 2, mt: 0.25 }}>
                                                            {orgData.dailySummary.vehicles
                                                                .filter((v: VehicleSummary) => v.failedUploads > 0 || (v.missingFiles && v.missingFiles.length > 0))
                                                                .map((v: VehicleSummary) => (
                                                                    <Typography key={v.vehicleId} component="li" variant="caption" color="text.secondary">
                                                                        <strong>{v.vehicleName || v.vehicleId}</strong>
                                                                        {v.missingFiles?.length > 0 && ` — Faltan: ${v.missingFiles.join(', ')}`}
                                                                        {v.failedUploads > 0 && ` — ${v.failedUploads} subida(s) fallida(s)`}
                                                                    </Typography>
                                                                ))}
                                                        </Box>
                                                    </Box>
                                                )}
                                            </Grid>
                                        )}
                                        {orgData.summary && (
                                            <Grid item xs={12} md={6}>
                                                <Typography variant="caption" color="text.secondary" fontWeight="600">
                                                    Estadísticas
                                                </Typography>
                                                <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap', mt: 0.5 }}>
                                                    <Chip size="small" label={`Detectados: ${orgData.summary.totalDetected}`} />
                                                    <Chip size="small" color="success" label={`Procesados: ${orgData.summary.totalProcessed}`} />
                                                    <Chip size="small" color="error" label={`Fallidos: ${orgData.summary.totalFailed}`} />
                                                    <Chip size="small" color="warning" label={`Pendientes: ${orgData.summary.totalPending}`} />
                                                </Box>
                                            </Grid>
                                        )}
                                        <Grid item xs={12}>
                                            <Typography variant="caption" color="text.secondary" fontWeight="600">
                                                Últimos jobs ({orgData.jobs.length})
                                            </Typography>
                                            {orgData.jobs.length === 0 ? (
                                                <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                                                    Sin jobs
                                                </Typography>
                                            ) : (
                                                <TableContainer component={Paper} variant="outlined" sx={{ mt: 0.5 }}>
                                                    <Table size="small">
                                                        <TableHead>
                                                            <TableRow>
                                                                <TableCell>Archivo</TableCell>
                                                                <TableCell>Tipo</TableCell>
                                                                <TableCell>Vehículo</TableCell>
                                                                <TableCell>Estado</TableCell>
                                                            </TableRow>
                                                        </TableHead>
                                                        <TableBody>
                                                            {orgData.jobs.slice(0, 10).map((job) => (
                                                                <TableRow key={job.id}>
                                                                    <TableCell>{job.fileName}</TableCell>
                                                                    <TableCell>
                                                                        <Chip label={job.fileType} size="small" />
                                                                    </TableCell>
                                                                    <TableCell>{job.Vehicle?.name || '-'}</TableCell>
                                                                    <TableCell>
                                                                        <Box>
                                                                            <Chip
                                                                                label={getStatusLabel(job)}
                                                                                size="small"
                                                                                color={getStatusColor(job.status, job) as 'default' | 'primary' | 'secondary' | 'error' | 'info' | 'success' | 'warning'}
                                                                            />
                                                                            {job.errorDetails?.completedReason === 'FIX_PENDING_RECONCILED' && (
                                                                                <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.25 }}>
                                                                                    No se procesó directamente; heredó la sesión del grupo
                                                                                </Typography>
                                                                            )}
                                                                        </Box>
                                                                    </TableCell>
                                                                </TableRow>
                                                            ))}
                                                        </TableBody>
                                                    </Table>
                                                </TableContainer>
                                            )}
                                            {orgData.jobs.length > 10 && (
                                                <Typography variant="caption" color="text.secondary" sx={{ mt: 0.5, display: 'block' }}>
                                                    … y {orgData.jobs.length - 10} más. Selecciona una org para ver el detalle completo.
                                                </Typography>
                                            )}
                                        </Grid>
                                    </Grid>
                                </CardContent>
                            </Card>
                        ))}
                    </>
                )}

                {/* Vista una sola org: KPIs del resumen diario */}
                {!isViewingAllOrgs && dailySummary && (
                    <Card sx={{ mb: 2, p: 1.5 }}>
                        <Typography variant="subtitle2" fontWeight="600" color="text.secondary" gutterBottom>
                            📊 Resumen Diario de <strong>{selectedOrgName || user?.organizationName}</strong> — {new Date(dailySummary.date).toLocaleDateString('es-ES', {
                                weekday: 'long',
                                year: 'numeric',
                                month: 'long',
                                day: 'numeric'
                            })}
                        </Typography>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 3, flexWrap: 'wrap' }}>
                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                                <FolderIcon sx={{ fontSize: 20, color: '#2196F3' }} />
                                <Typography variant="body2" color="text.secondary">Vehículos Activos:</Typography>
                                <Typography variant="h6" fontWeight="bold" color="#1976D2">
                                    {dailySummary.summary.totalVehicles}
                                </Typography>
                            </Box>
                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                                <CheckIcon sx={{ fontSize: 20, color: '#4CAF50' }} />
                                <Typography variant="body2" color="text.secondary">Sesiones Exitosas:</Typography>
                                <Typography variant="h6" fontWeight="bold" color="#2E7D32">
                                    {dailySummary.summary.totalSuccessfulSessions}
                                </Typography>
                            </Box>
                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                                <ErrorIcon sx={{ fontSize: 20, color: '#f44336' }} />
                                <Typography variant="body2" color="text.secondary">Subidas Fallidas:</Typography>
                                <Typography variant="h6" fontWeight="bold" color="#C62828">
                                    {dailySummary.summary.totalFailedUploads}
                                </Typography>
                            </Box>
                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                                <WarningIcon sx={{ fontSize: 20, color: '#FF9800' }} />
                                <Typography variant="body2" color="text.secondary">Vehículos con Problemas:</Typography>
                                <Typography variant="h6" fontWeight="bold" color="#E65100">
                                    {dailySummary.summary.vehiclesWithIssues}
                                </Typography>
                            </Box>
                        </Box>
                        {dailySummary.summary.vehiclesWithIssues > 0 && dailySummary.vehicles && (
                            <Box sx={{ mt: 1.5, pt: 1, borderTop: 1, borderColor: 'divider' }}>
                                <Typography variant="caption" color="text.secondary" fontWeight="600">
                                    Detalle de problemas:
                                </Typography>
                                <Box component="ul" sx={{ m: 0, pl: 2, mt: 0.25 }}>
                                    {dailySummary.vehicles
                                        .filter((v: VehicleSummary) => v.failedUploads > 0 || (v.missingFiles && v.missingFiles.length > 0))
                                        .map((v: VehicleSummary) => (
                                            <Typography key={v.vehicleId} component="li" variant="caption" color="text.secondary">
                                                <strong>{v.vehicleName || v.vehicleId}</strong>
                                                {v.missingFiles?.length > 0 && ` — Faltan: ${v.missingFiles.join(', ')}`}
                                                {v.failedUploads > 0 && ` — ${v.failedUploads} subida(s) fallida(s)`}
                                            </Typography>
                                        ))}
                                </Box>
                            </Box>
                        )}
                    </Card>
                )}

                {/* Resumen de estadísticas generales - Una sola línea horizontal compacta */}
                {!isViewingAllOrgs && summary && (
                    <Card sx={{ mb: 2, p: 1.5 }}>
                        <Typography variant="subtitle2" fontWeight="600" color="text.secondary" gutterBottom>
                            📈 Estadísticas de <strong>{selectedOrgName || user?.organizationName}</strong>
                        </Typography>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 3, flexWrap: 'wrap' }}>
                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                                <FolderIcon sx={{ fontSize: 20, color: '#2196F3' }} />
                                <Typography variant="body2" color="text.secondary">Archivos Detectados:</Typography>
                                <Typography variant="h6" fontWeight="bold" color="#1976D2">
                                    {summary.totalDetected}
                                </Typography>
                            </Box>
                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                                <CheckIcon sx={{ fontSize: 20, color: '#4CAF50' }} />
                                <Typography variant="body2" color="text.secondary">Procesados Exitosamente:</Typography>
                                <Typography variant="h6" fontWeight="bold" color="#2E7D32">
                                    {summary.totalProcessed}
                                </Typography>
                            </Box>
                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                                <ErrorIcon sx={{ fontSize: 20, color: '#f44336' }} />
                                <Typography variant="body2" color="text.secondary">Fallidos:</Typography>
                                <Typography variant="h6" fontWeight="bold" color="#C62828">
                                    {summary.totalFailed}
                                </Typography>
                            </Box>
                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                                <ScheduleIcon sx={{ fontSize: 20, color: '#FF9800' }} />
                                <Typography variant="body2" color="text.secondary">Pendientes:</Typography>
                                <Typography variant="h6" fontWeight="bold" color="#E65100">
                                    {summary.totalPending}
                                </Typography>
                            </Box>
                        </Box>
                    </Card>
                )}
            </Box>

            {/* SECCIÓN 3: Detalle por Vehículo del Resumen Diario */}
            {!isViewingAllOrgs && dailySummary && dailySummary.vehicles.length > 0 && (
                <Card sx={{ mb: 2 }}>
                    <CardContent sx={{ p: 2 }}>
                        <Typography variant="subtitle1" fontWeight="600" gutterBottom>
                            📋 Detalle por Vehículo — {selectedOrgName || user?.organizationName}
                        </Typography>
                        {dailySummary.vehicles.map((vehicle) => (
                            <Accordion
                                key={vehicle.vehicleId}
                                expanded={expandedVehicles.has(vehicle.vehicleId)}
                                onChange={() => toggleVehicleExpansion(vehicle.vehicleId)}
                                sx={{ mb: 1 }}
                            >
                                <AccordionSummary
                                    expandIcon={<ExpandMoreIcon />}
                                    sx={{
                                        '& .MuiAccordionSummary-content': {
                                            alignItems: 'center',
                                            gap: 2
                                        }
                                    }}
                                >
                                    {getVehicleStatusIcon(vehicle)}
                                    <Box sx={{ flex: 1 }}>
                                        <Typography variant="subtitle1" fontWeight="600">
                                            {vehicle.vehicleName}
                                            {vehicle.vehicleIdentifier && (
                                                <Typography component="span" variant="body2" color="text.secondary" sx={{ ml: 1 }}>
                                                    ({vehicle.vehicleIdentifier})
                                                </Typography>
                                            )}
                                        </Typography>
                                    </Box>
                                    <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
                                        {vehicle.successfulSessions > 0 && (
                                            <Chip
                                                icon={<CheckIcon />}
                                                label={`${vehicle.successfulSessions} sesión(es)`}
                                                size="small"
                                                color="success"
                                            />
                                        )}
                                        {vehicle.failedUploads > 0 && (
                                            <Chip
                                                icon={<ErrorIcon />}
                                                label={`${vehicle.failedUploads} fallo(s)`}
                                                size="small"
                                                color="error"
                                            />
                                        )}
                                        {vehicle.missingFiles.length > 0 && (
                                            <Chip
                                                icon={<WarningIcon />}
                                                label={`Faltan: ${vehicle.missingFiles.join(', ')}`}
                                                size="small"
                                                color="warning"
                                            />
                                        )}
                                        <Typography variant="body2" color="text.secondary">
                                            Última: {new Date(vehicle.lastActivity).toLocaleString('es-ES')}
                                        </Typography>
                                    </Box>
                                </AccordionSummary>
                                <AccordionDetails>
                                    <Grid container spacing={3}>
                                        {/* Archivos subidos */}
                                        <Grid item xs={12} md={6}>
                                            <Typography variant="subtitle2" gutterBottom fontWeight="600">
                                                📁 Archivos Subidos
                                            </Typography>
                                            {vehicle.uploadedFiles.length === 0 ? (
                                                <Typography variant="body2" color="text.secondary">
                                                    Ningún archivo subido
                                                </Typography>
                                            ) : (
                                                <TableContainer component={Paper} variant="outlined">
                                                    <Table size="small">
                                                        <TableHead>
                                                            <TableRow>
                                                                <TableCell>Tipo</TableCell>
                                                                <TableCell>Archivo</TableCell>
                                                                <TableCell>Subido</TableCell>
                                                            </TableRow>
                                                        </TableHead>
                                                        <TableBody>
                                                            {vehicle.uploadedFiles.map((file, index) => (
                                                                <TableRow key={index}>
                                                                    <TableCell>
                                                                        <Chip label={file.type} size="small" />
                                                                    </TableCell>
                                                                    <TableCell>{file.filename}</TableCell>
                                                                    <TableCell>
                                                                        {new Date(file.uploadedAt).toLocaleString('es-ES')}
                                                                    </TableCell>
                                                                </TableRow>
                                                            ))}
                                                        </TableBody>
                                                    </Table>
                                                </TableContainer>
                                            )}
                                        </Grid>

                                        {/* Jobs de procesamiento */}
                                        <Grid item xs={12} md={6}>
                                            <Typography variant="subtitle2" gutterBottom fontWeight="600">
                                                ⚙️ Procesamiento Automático
                                            </Typography>
                                            {vehicle.ingestionJobs.length === 0 ? (
                                                <Typography variant="body2" color="text.secondary">
                                                    Sin procesamiento automático
                                                </Typography>
                                            ) : (
                                                <TableContainer component={Paper} variant="outlined">
                                                    <Table size="small">
                                                        <TableHead>
                                                            <TableRow>
                                                                <TableCell>Archivo</TableCell>
                                                                <TableCell>Estado</TableCell>
                                                                <TableCell>Detectado</TableCell>
                                                            </TableRow>
                                                        </TableHead>
                                                        <TableBody>
                                                            {vehicle.ingestionJobs.map((job) => (
                                                                <TableRow key={job.id}>
                                                                    <TableCell>
                                                                        <Box>
                                                                            <Typography variant="body2">
                                                                                {job.fileName}
                                                                            </Typography>
                                                                            <Typography variant="caption" color="text.secondary">
                                                                                {job.fileType}
                                                                            </Typography>
                                                                        </Box>
                                                                    </TableCell>
                                                                    <TableCell>
                                                                        <Box>
                                                                            <Chip
                                                                                label={getStatusLabel(job)}
                                                                                size="small"
                                                                                color={getStatusColor(job.status, job) as 'default' | 'primary' | 'secondary' | 'error' | 'info' | 'success' | 'warning'}
                                                                            />
                                                                            {job.errorDetails?.completedReason === 'FIX_PENDING_RECONCILED' && (
                                                                                <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.25 }}>
                                                                                    No se procesó directamente; heredó la sesión del grupo
                                                                                </Typography>
                                                                            )}
                                                                            {job.errorMessage && (
                                                                                <Typography variant="caption" color="error" sx={{ display: 'block', mt: 0.5 }}>
                                                                                    {job.errorMessage}
                                                                                </Typography>
                                                                            )}
                                                                        </Box>
                                                                    </TableCell>
                                                                    <TableCell>
                                                                        {new Date(job.detectedAt).toLocaleString('es-ES')}
                                                                    </TableCell>
                                                                </TableRow>
                                                            ))}
                                                        </TableBody>
                                                    </Table>
                                                </TableContainer>
                                            )}
                                        </Grid>

                                        {/* Sesiones creadas */}
                                        {vehicle.sessionIds.length > 0 && (
                                            <Grid item xs={12}>
                                                <Typography variant="subtitle2" gutterBottom fontWeight="600">
                                                    ✅ Sesiones Creadas
                                                </Typography>
                                                <Chip
                                                    icon={<CheckIcon />}
                                                    label={`${vehicle.sessionIds.length} sesión${vehicle.sessionIds.length > 1 ? 'es' : ''} creada${vehicle.sessionIds.length > 1 ? 's' : ''}`}
                                                    size="small"
                                                    color="success"
                                                />
                                            </Grid>
                                        )}
                                    </Grid>
                                </AccordionDetails>
                            </Accordion>
                        ))}
                    </CardContent>
                </Card>
            )}

            {/* Estadísticas por tipo (solo tipos válidos: GPS, ESTABILIDAD, ROTATIVO) */}
            {!isViewingAllOrgs && summary && (
                <Card sx={{ mb: 2 }}>
                    <CardContent sx={{ p: 2 }}>
                        <Typography variant="subtitle1" fontWeight="600" gutterBottom>
                            Estadísticas por Tipo de Archivo — {selectedOrgName || user?.organizationName}
                        </Typography>
                        <Grid container spacing={1.5}>
                            {Object.entries(summary.byType)
                                .filter(([type]) => {
                                    // Filtrar CAN y otros tipos no válidos
                                    const validTypes = ['GPS', 'ESTABILIDAD', 'ROTATIVO'];
                                    return validTypes.includes(type.toUpperCase());
                                })
                                .map(([type, stats]) => (
                                    <Grid item xs={12} sm={6} md={3} key={type}>
                                        <Paper sx={{ p: 1.5 }}>
                                            <Typography variant="body2" fontWeight="600" gutterBottom>
                                                {type}
                                            </Typography>
                                            <Typography variant="caption" color="text.secondary" display="block">
                                                Detectados: {stats.detected}
                                            </Typography>
                                            <Typography variant="caption" color="success.main" display="block">
                                                Procesados: {stats.processed}
                                            </Typography>
                                            <Typography variant="caption" color="error.main" display="block">
                                                Fallidos: {stats.failed}
                                            </Typography>
                                        </Paper>
                                    </Grid>
                                ))}
                        </Grid>
                    </CardContent>
                </Card>
            )}

            {/* Lista de últimos jobs - Agrupados por día de hoy y sub-agrupados por día del archivo */}
            {!isViewingAllOrgs && (
            <Card>
                <CardContent sx={{ p: 2 }}>
                    <Typography variant="subtitle1" fontWeight="600" gutterBottom>
                        Últimos Jobs Procesados — {selectedOrgName || user?.organizationName}
                    </Typography>
                    {jobs.length === 0 ? (
                        <Alert severity="info" sx={{ mt: 2 }}>
                            No hay jobs para mostrar
                        </Alert>
                    ) : (
                        (() => {
                            // Función para extraer fecha del nombre del archivo (formato: TIPO_VEHICULO_YYYYMMDD.txt)
                            const extractDateFromFileName = (fileName: string): string | null => {
                                // Buscar patrón YYYYMMDD en el nombre del archivo
                                const dateMatch = fileName.match(/(\d{8})/);
                                if (dateMatch) {
                                    const dateStr = dateMatch[1]; // YYYYMMDD
                                    // Convertir a formato YYYY-MM-DD
                                    const year = dateStr.substring(0, 4);
                                    const month = dateStr.substring(4, 6);
                                    const day = dateStr.substring(6, 8);
                                    return `${year}-${month}-${day}`;
                                }
                                // Si no se encuentra fecha en el nombre, usar fecha de detección como fallback
                                return null;
                            };

                            // Obtener fecha de hoy
                            const today = new Date();
                            const _todayKey = today.toISOString().split('T')[0]; // YYYY-MM-DD
                            const todayLabel = today.toLocaleDateString('es-ES', {
                                weekday: 'long',
                                year: 'numeric',
                                month: 'long',
                                day: 'numeric'
                            });

                            // Agrupar jobs por día del archivo (fecha extraída del nombre)
                            const jobsByFileDate: { [key: string]: IngestionJob[] } = {};
                            jobs.forEach(job => {
                                // Intentar extraer fecha del nombre del archivo
                                const dateFromFileName = extractDateFromFileName(job.fileName);
                                let dateKey: string;

                                if (dateFromFileName) {
                                    // Usar fecha del nombre del archivo
                                    dateKey = dateFromFileName;
                                } else {
                                    // Fallback: usar fecha de detección
                                    const date = new Date(job.detectedAt);
                                    dateKey = date.toISOString().split('T')[0];
                                }

                                if (!jobsByFileDate[dateKey]) {
                                    jobsByFileDate[dateKey] = [];
                                }
                                jobsByFileDate[dateKey].push(job);
                            });

                            // Ordenar fechas de más reciente a más antigua
                            const sortedFileDates = Object.keys(jobsByFileDate).sort((a, b) =>
                                new Date(b).getTime() - new Date(a).getTime()
                            );

                            // Contar total de archivos para el header de hoy (solo tipos válidos)
                            const totalJobs = jobs.length;
                            const totalByType: { [key: string]: number } = {};
                            jobs.forEach(job => {
                                const type = job.fileType || 'OTROS';
                                // Solo contar tipos válidos (GPS, ESTABILIDAD, ROTATIVO)
                                if (['GPS', 'ESTABILIDAD', 'ROTATIVO'].includes(type.toUpperCase())) {
                                    totalByType[type] = (totalByType[type] || 0) + 1;
                                }
                            });
                            const totalTypeSummary = Object.entries(totalByType)
                                .map(([type, count]) => `${count} ${type}`)
                                .join(', ') || 'Sin archivos válidos';

                            return (
                                <Accordion defaultExpanded={true} sx={{ mb: 1 }}>
                                    <AccordionSummary expandIcon={<ExpandMoreIcon />}>
                                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, flex: 1, flexWrap: 'wrap' }}>
                                            <CalendarIcon sx={{ fontSize: 22, color: 'primary.main' }} />
                                            <Typography variant="h6" fontWeight="bold" sx={{ color: 'primary.main', textTransform: 'capitalize' }}>
                                                {todayLabel}
                                            </Typography>
                                            <Typography variant="body2" color="text.secondary" sx={{ ml: 1 }}>
                                                ({totalJobs} archivo{totalJobs !== 1 ? 's' : ''} - {totalTypeSummary}) - {sortedFileDates.length} día{sortedFileDates.length !== 1 ? 's' : ''} con archivos
                                            </Typography>
                                        </Box>
                                    </AccordionSummary>
                                    <AccordionDetails sx={{ p: 0 }}>
                                        {sortedFileDates.map((dateKey) => {
                                            const dateLabel = new Date(dateKey).toLocaleDateString('es-ES', {
                                                weekday: 'long',
                                                year: 'numeric',
                                                month: 'long',
                                                day: 'numeric'
                                            });
                                            const jobsForDate = jobsByFileDate[dateKey];

                                            // Contar por tipo para mostrar en el header (solo tipos válidos)
                                            const typeCounts: { [key: string]: number } = {};
                                            jobsForDate.forEach(job => {
                                                const type = job.fileType || 'OTROS';
                                                // Solo contar tipos válidos (GPS, ESTABILIDAD, ROTATIVO)
                                                if (['GPS', 'ESTABILIDAD', 'ROTATIVO'].includes(type.toUpperCase())) {
                                                    typeCounts[type] = (typeCounts[type] || 0) + 1;
                                                }
                                            });
                                            const typeSummary = Object.entries(typeCounts)
                                                .map(([type, count]) => `${count} ${type}`)
                                                .join(', ') || 'Sin tipos válidos';

                                            return (
                                                <Accordion key={dateKey} defaultExpanded={sortedFileDates.length <= 4} sx={{ mb: 1, ml: 2 }}>
                                                    <AccordionSummary expandIcon={<ExpandMoreIcon />}>
                                                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, flex: 1, flexWrap: 'wrap' }}>
                                                            <CalendarIcon sx={{ fontSize: 18, color: 'text.secondary' }} />
                                                            <Typography variant="subtitle2" fontWeight="600" sx={{ textTransform: 'capitalize' }}>
                                                                {dateLabel}
                                                            </Typography>
                                                            <Typography variant="caption" color="text.secondary" sx={{ ml: 1 }}>
                                                                ({jobsForDate.length} archivo{jobsForDate.length !== 1 ? 's' : ''} - {typeSummary})
                                                            </Typography>
                                                        </Box>
                                                    </AccordionSummary>
                                                    <AccordionDetails sx={{ p: 0 }}>
                                                        <TableContainer>
                                                            <Table size="small">
                                                                <TableHead>
                                                                    <TableRow>
                                                                        <TableCell sx={{ py: 0.5, fontWeight: 'bold' }}>Archivo</TableCell>
                                                                        <TableCell sx={{ py: 0.5, fontWeight: 'bold' }}>Tipo</TableCell>
                                                                        <TableCell sx={{ py: 0.5, fontWeight: 'bold' }}>Vehículo</TableCell>
                                                                        <TableCell sx={{ py: 0.5, fontWeight: 'bold' }}>Estado</TableCell>
                                                                        <TableCell sx={{ py: 0.5, fontWeight: 'bold' }}>Hora Detectado</TableCell>
                                                                        <TableCell sx={{ py: 0.5, fontWeight: 'bold' }}>Completado</TableCell>
                                                                        <TableCell sx={{ py: 0.5, fontWeight: 'bold' }}>Sesiones</TableCell>
                                                                    </TableRow>
                                                                </TableHead>
                                                                <TableBody>
                                                                    {jobsForDate
                                                                        .sort((a, b) => new Date(b.detectedAt).getTime() - new Date(a.detectedAt).getTime())
                                                                        .map((job) => (
                                                                            <TableRow key={job.id}>
                                                                                <TableCell sx={{ py: 0.5 }}>
                                                                                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                                                                                        <FolderIcon fontSize="small" />
                                                                                        <Typography variant="caption" noWrap sx={{ maxWidth: 250 }}>
                                                                                            {job.fileName}
                                                                                        </Typography>
                                                                                    </Box>
                                                                                </TableCell>
                                                                                <TableCell sx={{ py: 0.5 }}>
                                                                                    <Chip
                                                                                        label={job.fileType}
                                                                                        size="small"
                                                                                        color={
                                                                                            job.fileType?.toUpperCase() === 'ROTATIVO' ? 'primary' :
                                                                                                job.fileType?.toUpperCase() === 'ESTABILIDAD' ? 'success' :
                                                                                                    job.fileType?.toUpperCase() === 'GPS' ? 'info' :
                                                                                                        'default'
                                                                                        }
                                                                                    />
                                                                                </TableCell>
                                                                                <TableCell sx={{ py: 0.5 }}>
                                                                                    <Typography variant="caption">
                                                                                        {job.Vehicle ? job.Vehicle.name : '-'}
                                                                                    </Typography>
                                                                                </TableCell>
                                                                                <TableCell sx={{ py: 0.5 }}>
                                                                                    <Box>
                                                                                        <Chip
                                                                                            icon={getStatusIcon(job.status) ?? undefined}
                                                                                            label={getStatusLabel(job)}
                                                                                            color={getStatusColor(job.status, job) as 'default' | 'primary' | 'secondary' | 'error' | 'info' | 'success' | 'warning'}
                                                                                            size="small"
                                                                                        />
                                                                                        {job.errorDetails?.completedReason === 'FIX_PENDING_RECONCILED' && (
                                                                                            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.25 }}>
                                                                                                No se procesó directamente; heredó la sesión del grupo
                                                                                            </Typography>
                                                                                        )}
                                                                                    </Box>
                                                                                </TableCell>
                                                                                <TableCell sx={{ py: 0.5 }}>
                                                                                    <Typography variant="caption">
                                                                                        {new Date(job.detectedAt).toLocaleTimeString('es-ES', {
                                                                                            hour: '2-digit',
                                                                                            minute: '2-digit'
                                                                                        })}
                                                                                    </Typography>
                                                                                </TableCell>
                                                                                <TableCell sx={{ py: 0.5 }}>
                                                                                    <Typography variant="caption">
                                                                                        {job.completedAt
                                                                                            ? new Date(job.completedAt).toLocaleTimeString('es-ES', {
                                                                                                hour: '2-digit',
                                                                                                minute: '2-digit'
                                                                                            })
                                                                                            : '-'}
                                                                                    </Typography>
                                                                                </TableCell>
                                                                                <TableCell sx={{ py: 0.5 }}>
                                                                                    {job.sessionIds.length > 0 ? (
                                                                                        <Chip label={job.sessionIds.length} size="small" color="success" />
                                                                                    ) : (
                                                                                        '-'
                                                                                    )}
                                                                                </TableCell>
                                                                            </TableRow>
                                                                        ))}
                                                                </TableBody>
                                                            </Table>
                                                        </TableContainer>
                                                    </AccordionDetails>
                                                </Accordion>
                                            );
                                        })}
                                    </AccordionDetails>
                                </Accordion>
                            );
                        })()
                    )}
                </CardContent>
            </Card>
            )}

            {/* Dialog para escaneo manual */}
            <Dialog
                open={scanDialogOpen}
                onClose={() => !scanning && setScanDialogOpen(false)}
                maxWidth="sm"
                fullWidth
            >
                <DialogTitle>
                    Ejecutar Escaneo Manual
                </DialogTitle>
                <DialogContent>
                    <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                        Selecciona el día a partir del cual buscar archivos al ejecutar el escaneo manual.
                    </Typography>
                    {user?.role === 'ADMIN' && (
                        <Box sx={{ mb: 1 }}>
                            <FormControlLabel
                                control={
                                    <Checkbox
                                        checked={scanAllOrgs}
                                        onChange={(e) => setScanAllOrgs(e.target.checked)}
                                    />
                                }
                                label="Escanear todas las organizaciones"
                                sx={{ display: 'block' }}
                            />
                            {scanAllOrgs && (
                                <FormControlLabel
                                    control={
                                        <Checkbox
                                            checked={ingestIntoAllOrgs}
                                            onChange={(e) => setIngestIntoAllOrgs(e.target.checked)}
                                        />
                                    }
                                    label="Ingestar en todas las orgs (usar una carpeta como fuente)"
                                    sx={{ display: 'block', ml: 2 }}
                                />
                            )}
                        </Box>
                    )}
                    <TextField
                        label="Fecha de inicio"
                        type="date"
                        value={scanStartDate}
                        onChange={(e) => setScanStartDate(e.target.value)}
                        fullWidth
                        InputLabelProps={{
                            shrink: true
                        }}
                        sx={{ mt: 1 }}
                    />
                </DialogContent>
                <DialogActions>
                    <Button
                        onClick={() => setScanDialogOpen(false)}
                        disabled={scanning}
                    >
                        Cancelar
                    </Button>
                    <Button
                        onClick={handleScan}
                        variant="contained"
                        disabled={scanning || (!scanStartDate && !scanAllOrgs)}
                        startIcon={scanning ? <CircularProgress size={20} /> : <RefreshIcon />}
                    >
                        {scanning ? 'Escaneando...' : 'Ejecutar Escaneo'}
                    </Button>
                </DialogActions>
            </Dialog>

            {/* Dialog para seleccionar fecha de inicio */}
            <Dialog
                open={forceRescanDialogOpen}
                onClose={() => !forceRescanning && setForceRescanDialogOpen(false)}
                maxWidth="sm"
                fullWidth
            >
                <DialogTitle>
                    Forzar Reprocesamiento
                </DialogTitle>
                <DialogContent>
                    <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                        Opcional: selecciona una fecha para procesar solo archivos desde ese día. Si dejas la fecha vacía, se procesarán todos los archivos de la carpeta.
                    </Typography>
                    {user?.role === 'ADMIN' && (
                        <Box sx={{ mb: 1 }}>
                            <FormControlLabel
                                control={
                                    <Checkbox
                                        checked={forceScanAllOrgs}
                                        onChange={(e) => setForceScanAllOrgs(e.target.checked)}
                                    />
                                }
                                label="Todas las organizaciones"
                                sx={{ display: 'block' }}
                            />
                            {forceScanAllOrgs && (
                                <FormControlLabel
                                    control={
                                        <Checkbox
                                            checked={forceIngestIntoAllOrgs}
                                            onChange={(e) => setForceIngestIntoAllOrgs(e.target.checked)}
                                        />
                                    }
                                    label="Ingestar en todas las orgs (usar una carpeta como fuente)"
                                    sx={{ display: 'block', ml: 2 }}
                                />
                            )}
                        </Box>
                    )}
                    <TextField
                        label="Fecha de inicio (opcional)"
                        type="date"
                        value={forceStartDate}
                        onChange={(e) => setForceStartDate(e.target.value)}
                        fullWidth
                        InputLabelProps={{
                            shrink: true,
                        }}
                        sx={{ mt: 1 }}
                    />
                </DialogContent>
                <DialogActions>
                    <Button
                        onClick={() => setForceRescanDialogOpen(false)}
                        disabled={forceRescanning}
                    >
                        Cancelar
                    </Button>
                    <Button
                        onClick={handleForceRescan}
                        variant="contained"
                        color="warning"
                        disabled={forceRescanning}
                        startIcon={forceRescanning ? <CircularProgress size={20} /> : <RestartIcon />}
                    >
                        {forceRescanning ? 'Procesando...' : 'Forzar Reprocesamiento'}
                    </Button>
                </DialogActions>
            </Dialog>

            {/* Dialog para Regenerar Datos / Regenerar todo servidor */}
            <Dialog
                open={regenerateDialogOpen}
                onClose={() => !regenerating && setRegenerateDialogOpen(false)}
                maxWidth="sm"
                fullWidth
            >
                <DialogTitle>
                    {regenerateFlow === 'stability'
                        ? 'Regenerar estabilidad e incidencias'
                        : 'Regenerar todo servidor'}
                </DialogTitle>
                <DialogContent>
                    {regenerateFlow === 'stability' ? (
                        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                            Ejecuta en el servidor el mismo flujo que{' '}
                            <Typography component="span" variant="body2" sx={{ fontFamily: 'monospace', bgcolor: 'action.hover', px: 0.5 }}>
                                scripts/recalcular-incidencias-y-kpis.ps1
                            </Typography>
                            : preflight, segmentos operacionales,{' '}
                            <strong>eventos de estabilidad</strong>, violaciones de velocidad (motor avanzado), KPIs
                            diarios y postcheck. La operación corre en segundo plano; revisa los logs del backend.
                            Opcional: fecha para limitar sesiones desde ese día.
                        </Typography>
                    ) : (
                        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                            Regenera segmentos operacionales, eventos de estabilidad, violaciones de velocidad y KPIs
                            para la organización actual. Opcional: selecciona una fecha para regenerar solo sesiones
                            desde ese día.
                        </Typography>
                    )}
                    <TextField
                        label="Desde fecha (opcional)"
                        type="date"
                        value={regenerateFromDate}
                        onChange={(e) => setRegenerateFromDate(e.target.value)}
                        InputLabelProps={{ shrink: true }}
                        fullWidth
                        size="small"
                        sx={{ mt: 1 }}
                    />
                    <FormControlLabel
                        control={
                            <Checkbox
                                checked={regenerateVerbose}
                                onChange={(e) => setRegenerateVerbose(e.target.checked)}
                                color="primary"
                            />
                        }
                        label="Log máximo (verbose): cada sesión, sessionId completo, reporte detallado de errores"
                        sx={{ mt: 2, display: 'block' }}
                    />
                </DialogContent>
                <DialogActions>
                    <Button onClick={() => setRegenerateDialogOpen(false)} disabled={regenerating}>
                        Cancelar
                    </Button>
                    <Button
                        variant="contained"
                        color="secondary"
                        onClick={handleRegenerateAll}
                        disabled={regenerating}
                        startIcon={regenerating ? <CircularProgress size={20} /> : <BuildIcon />}
                    >
                        {regenerating ? 'Iniciando...' : regenerateFlow === 'stability' ? 'Iniciar regeneración' : 'Regenerar'}
                    </Button>
                </DialogActions>
            </Dialog>

            {/* Dialog Regenerar eventos (minSamples) */}
            <Dialog
                open={regenerateEventsDialogOpen}
                onClose={() => !regeneratingEvents && setRegenerateEventsDialogOpen(false)}
                maxWidth="sm"
                fullWidth
            >
                <DialogTitle>
                    Regenerar eventos de estabilidad
                </DialogTitle>
                <DialogContent>
                    <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                        Elimina los eventos existentes y los regenera aplicando el filtro <strong>minSamples</strong>.
                        Los episodios con menos de 3 muestras (~300 ms) se descartan, reduciendo falsos positivos por ruido.
                    </Typography>
                    <Alert severity="info" sx={{ mt: 1 }}>
                        Solo afecta a la organización actual. La operación se ejecuta en segundo plano.
                    </Alert>
                </DialogContent>
                <DialogActions>
                    <Button onClick={() => setRegenerateEventsDialogOpen(false)} disabled={regeneratingEvents}>
                        Cancelar
                    </Button>
                    <Button
                        variant="contained"
                        color="primary"
                        onClick={handleRegenerateEvents}
                        disabled={regeneratingEvents}
                        startIcon={regeneratingEvents ? <CircularProgress size={20} /> : <TimelineIcon />}
                    >
                        {regeneratingEvents ? 'Iniciando...' : 'Regenerar eventos'}
                    </Button>
                </DialogActions>
            </Dialog>

            {/* Dialog de confirmación para borrar todas las sesiones */}
            <Dialog
                open={deleteDialogOpen}
                onClose={() => !deletingSessions && setDeleteDialogOpen(false)}
                maxWidth="sm"
                fullWidth
            >
                <DialogTitle sx={{ color: 'error.main' }}>
                    ⚠️ Confirmar Borrado de Sesiones
                </DialogTitle>
                <DialogContent>
                    {user?.role === 'ADMIN' && organizations.length > 0 && (
                        <Box sx={{ mb: 2 }}>
                            <Typography variant="subtitle2" fontWeight="600" gutterBottom>
                                Selecciona las organizaciones cuyas sesiones quieres borrar:
                            </Typography>
                            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5, mt: 1 }}>
                                {organizations.map((org) => (
                                    <FormControlLabel
                                        key={org.id}
                                        control={
                                            <Checkbox
                                                checked={selectedOrgsToDelete.includes(org.id)}
                                                onChange={(e) => {
                                                    if (e.target.checked) {
                                                        setSelectedOrgsToDelete((prev) => [...prev, org.id]);
                                                    } else {
                                                        setSelectedOrgsToDelete((prev) => prev.filter((id) => id !== org.id));
                                                    }
                                                }}
                                                color="error"
                                            />
                                        }
                                        label={org.name}
                                    />
                                ))}
                            </Box>
                        </Box>
                    )}
                    <Alert severity="error" sx={{ mb: 2 }}>
                        <Typography variant="subtitle2" fontWeight="600" gutterBottom>
                            Esta acción es IRREVERSIBLE
                        </Typography>
                        <Typography variant="body2">
                            Se eliminarán <strong>TODAS</strong> las sesiones y datos relacionados
                            {user?.role === 'ADMIN' && selectedOrgsToDelete.length > 0
                                ? ` de ${selectedOrgsToDelete.length} organización(es) seleccionada(s)`
                                : ' de tu organización'}
                            :
                        </Typography>
                        <Box component="ul" sx={{ mt: 1, pl: 2 }}>
                            <li><Typography variant="body2">Todas las sesiones</Typography></li>
                            <li><Typography variant="body2">Todos los eventos</Typography></li>
                            <li><Typography variant="body2">Todos los segmentos</Typography></li>
                            <li><Typography variant="body2">Todas las mediciones GPS</Typography></li>
                            <li><Typography variant="body2">Todas las mediciones CAN</Typography></li>
                            <li><Typography variant="body2">Todas las mediciones de rotativo</Typography></li>
                            <li><Typography variant="body2">Todas las mediciones de estabilidad</Typography></li>
                        </Box>
                        <Typography variant="body2" sx={{ mt: 1, fontWeight: 'bold' }}>
                            Esta operación NO se puede deshacer.
                        </Typography>
                    </Alert>
                    <Typography variant="body2" color="text.secondary">
                        ¿Estás seguro de que deseas continuar?
                    </Typography>
                </DialogContent>
                <DialogActions>
                    <Button
                        onClick={() => setDeleteDialogOpen(false)}
                        disabled={deletingSessions}
                    >
                        Cancelar
                    </Button>
                    <Button
                        onClick={() => handleDeleteAllSessions(selectedOrgsToDelete)}
                        variant="contained"
                        color="error"
                        disabled={
                            deletingSessions ||
                            (user?.role === 'ADMIN' && selectedOrgsToDelete.length === 0)
                        }
                        startIcon={deletingSessions ? <CircularProgress size={20} /> : <DeleteIcon />}
                    >
                        {deletingSessions ? 'Borrando...' : 'Sí, Borrar Todo'}
                    </Button>
                </DialogActions>
            </Dialog>

            {/* Dialog de confirmación para eliminar todos los datos de un vehículo */}
            <Dialog
                open={deleteVehicleConfirmOpen}
                onClose={() => !deletingVehicleData && setDeleteVehicleConfirmOpen(false)}
                maxWidth="sm"
                fullWidth
            >
                <DialogTitle sx={{ color: 'error.main' }}>
                    Eliminar todos los datos del vehículo
                </DialogTitle>
                <DialogContent>
                    <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
                        Se eliminarán de la BDD todas las sesiones, eventos, KPIs, archivos subidos y el propio vehículo.
                    </Typography>
                    {vehicleToDeleteId && (
                        <Typography variant="body2" fontWeight="600" sx={{ mb: 1 }}>
                            Vehículo: {vehiclesList.find((v) => v.id === vehicleToDeleteId)?.name} ({vehiclesList.find((v) => v.id === vehicleToDeleteId)?.identifier})
                        </Typography>
                    )}
                    <Typography variant="body2" color="error.main" fontWeight="600">
                        Esta acción es irreversible. ¿Continuar?
                    </Typography>
                </DialogContent>
                <DialogActions>
                    <Button onClick={() => setDeleteVehicleConfirmOpen(false)} disabled={deletingVehicleData}>
                        Cancelar
                    </Button>
                    <Button
                        onClick={handleDeleteVehicleDataConfirm}
                        variant="contained"
                        color="error"
                        disabled={deletingVehicleData}
                        startIcon={deletingVehicleData ? <CircularProgress size={20} /> : <DeleteIcon />}
                    >
                        {deletingVehicleData ? 'Eliminando...' : 'Eliminar todo'}
                    </Button>
                </DialogActions>
            </Dialog>

            {/* Loading overlay */}
            {loading && dailySummary && (
                <Box
                    sx={{
                        position: 'fixed',
                        top: 0,
                        left: 0,
                        right: 0,
                        bottom: 0,
                        backgroundColor: 'rgba(255, 255, 255, 0.7)',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        justifyContent: 'center',
                        zIndex: 9999
                    }}
                >
                    <CircularProgress size={60} />
                    <Typography variant="h6" sx={{ mt: 2 }}>
                        {autoFindData ? '🔍 Buscando datos recientes...' : 'Cargando resumen completo...'}
                    </Typography>
                </Box>
            )}

            {/* Snackbar para notificaciones */}
            <Snackbar
                open={snackbar.open}
                autoHideDuration={6000}
                onClose={() => setSnackbar({ ...snackbar, open: false })}
                message={snackbar.message}
            />
        </Container>
    );
};

export default IngestionDashboard;