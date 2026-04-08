import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import CircularProgress from '@mui/material/CircularProgress';
import Container from '@mui/material/Container';
import Box from '@mui/material/Box';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import Snackbar from '@mui/material/Snackbar';
import Typography from '@mui/material/Typography';
import React, { useCallback, useEffect, useState } from 'react';
import { AdminAPI } from '../api/admin';
import { INGESTION_ENDPOINTS } from '../config/api';
import { useAuth } from '../contexts/AuthContext';
import { apiService } from '../services/api';
import { logger } from '../utils/logger';
import {
    IngestionHeader,
    FileWatcherControls,
    IngestionActions,
    IngestionKPIs,
    VehicleDetails,
    JobsList,
    IngestionDialogs,
    type OrgOption,
    type OrgData,
    type DailySummary,
    type IngestionSummary,
    type IngestionJob,
    type FileWatcherStatus,
} from '../components/ingestion';

const ALL_ORGS = '__ALL_ORGS__';

const IngestionDashboardRefactored: React.FC = () => {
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
    const [fileWatcherStatus, setFileWatcherStatus] = useState<FileWatcherStatus | null>(null);
    const [fileWatcherLoading, setFileWatcherLoading] = useState(false);
    const [deletingSessions, setDeletingSessions] = useState(false);
    const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
    const [selectedOrgsToDelete, setSelectedOrgsToDelete] = useState<string[]>([]);
    const [vehiclesList, setVehiclesList] = useState<{ id: string; name: string; identifier: string }[]>([]);
    const [vehicleToDeleteId, setVehicleToDeleteId] = useState<string>('');
    const [deletingVehicleData, setDeletingVehicleData] = useState(false);
    const [deleteVehicleConfirmOpen, setDeleteVehicleConfirmOpen] = useState(false);
    const [regenerateDialogOpen, setRegenerateDialogOpen] = useState(false);
    const [regenerateFlow, setRegenerateFlow] = useState<'server' | 'stability'>('server');
    const [regenerateFromDate, setRegenerateFromDate] = useState<string>('');
    const [regenerateVerbose, setRegenerateVerbose] = useState(true);
    const [regenerating, setRegenerating] = useState(false);
    const [regenerateEventsDialogOpen, setRegenerateEventsDialogOpen] = useState(false);
    const [regeneratingEvents, setRegeneratingEvents] = useState(false);
    const [backingUp, setBackingUp] = useState(false);
    const [purgingData, setPurgingData] = useState(false);
    const [purgeDialogOpen, setPurgeDialogOpen] = useState(false);
    const [purgeAllOrgs, setPurgeAllOrgs] = useState(false);
    const [organizations, setOrganizations] = useState<OrgOption[]>([]);
    const [selectedOrgId, setSelectedOrgId] = useState<string | null>(null);
    const [selectedOrgName, setSelectedOrgName] = useState<string>('');
    const [multiOrgData, setMultiOrgData] = useState<OrgData[]>([]);
    const [autoFindData, setAutoFindData] = useState(false);
    const [snackbar, setSnackbar] = useState<{ open: boolean; message: string; severity: 'success' | 'error' }>({
        open: false,
        message: '',
        severity: 'success'
    });
    const [scanDialogOpen, setScanDialogOpen] = useState(false);
    const [forceRescanDialogOpen, setForceRescanDialogOpen] = useState(false);
    const [scanStartDate, setScanStartDate] = useState<string>('');
    const [forceStartDate, setForceStartDate] = useState<string>('');
    const [scanAllOrgs, setScanAllOrgs] = useState(false);
    const [ingestIntoAllOrgs, setIngestIntoAllOrgs] = useState(false);
    const [forceScanAllOrgs, setForceScanAllOrgs] = useState(false);
    const [forceIngestIntoAllOrgs, setForceIngestIntoAllOrgs] = useState(false);
    const [selectedDate, setSelectedDate] = useState<string>(new Date().toISOString().split('T')[0]);

    const isViewingAllOrgs = selectedOrgId === ALL_ORGS;
    const isAdmin = user?.role === 'ADMIN';

    const getOrgConfig = useCallback((orgId?: string) => {
        const id = orgId || selectedOrgId;
        if (id && id !== ALL_ORGS) {
            return { headers: { 'X-Organization-ID': id } as Record<string, string> };
        }
        return {};
    }, [selectedOrgId]);

    useEffect(() => {
        if (!isAdmin && user?.role !== 'MANAGER') {
            setError('No tienes permisos para acceder a esta página');
            setLoading(false);
        }
    }, [user, isAdmin]);

    useEffect(() => {
        if (user?.organizationId) {
            setSelectedOrgId(user.organizationId);
            setSelectedOrgName(user.organizationName || user.organizationId);
        }
    }, [user?.organizationId, user?.organizationName]);

    useEffect(() => {
        if (isAdmin) {
            AdminAPI.getOrganizations()
                .then((orgs) => setOrganizations(orgs.map((o) => ({ id: o.id, name: o.name }))))
                .catch(() => setOrganizations([]));
        }
    }, [isAdmin]);

    useEffect(() => {
        if (selectedOrgId && organizations.length > 0) {
            const found = organizations.find((o) => o.id === selectedOrgId);
            setSelectedOrgName(found?.name || selectedOrgId || '');
        } else if (selectedOrgId && user?.organizationId === selectedOrgId) {
            setSelectedOrgName(user?.organizationName || selectedOrgId || '');
        }
    }, [selectedOrgId, organizations, user?.organizationId, user?.organizationName]);

    useEffect(() => {
        const hasPermissions = isAdmin || (user?.role === 'MANAGER' && user?.email === 'ahermoso@rugexport.de');
        if (hasPermissions && !dailySummary && !multiOrgData.length) {
            setAutoFindData(true);
            loadData();
            loadFileWatcherStatus();
            if (!isViewingAllOrgs) loadVehicles();
        }
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [user]);

    const loadFileWatcherStatus = async () => {
        try {
            setFileWatcherLoading(true);
            const response = await apiService.get<{ success: boolean; status: FileWatcherStatus }>(
                INGESTION_ENDPOINTS.FILEWATCHER_STATUS,
                getOrgConfig()
            );
            if (response.success && response.data?.status) {
                setFileWatcherStatus(response.data.status);
            }
        } catch (err: unknown) {
            logger.warn('Error cargando estado de FileWatcher', err);
        } finally {
            setFileWatcherLoading(false);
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

    const loadData = async () => {
        try {
            setLoading(true);
            setError(null);

            if (isViewingAllOrgs && organizations.length > 0) {
                const dateToUse = selectedDate;
                const results: OrgData[] = await Promise.all(
                    organizations.map(async (org) => {
                        const cfg = getOrgConfig(org.id);
                        const [dailyRes, summaryRes, jobsRes] = await Promise.all([
                            apiService.get<DailySummary>(INGESTION_ENDPOINTS.DAILY_SUMMARY(dateToUse), cfg),
                            apiService.get<IngestionSummary>(INGESTION_ENDPOINTS.SUMMARY, cfg),
                            apiService.get<{ jobs: IngestionJob[] }>(`${INGESTION_ENDPOINTS.JOBS}?limit=50`, cfg)
                        ]);
                        const jobs = (jobsRes.success && jobsRes.data?.jobs)
                            ? jobsRes.data.jobs.filter((j) => j.fileType && !j.fileType.toUpperCase().includes('CAN'))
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
                setMultiOrgData([]);
                let dateToUse = selectedDate;
                if (autoFindData) {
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
                            }
                        } catch {
                            continue;
                        }
                    }
                    if (!dataFound) {
                        setAutoFindData(false);
                        setError('No se encontraron datos de los últimos 7 días.');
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
                        (job) => job.fileType && !job.fileType.toUpperCase().includes('CAN')
                    );
                    setJobs(filteredJobs);
                }
            }
        } catch (err: unknown) {
            logger.error('Error cargando datos de ingesta', err);
            setError(err instanceof Error ? err.message : 'Error cargando datos.');
        } finally {
            setLoading(false);
        }
    };

    const handleFileWatcherStart = async (autoProcess = false) => {
        try {
            setFileWatcherLoading(true);
            const response = await apiService.post<{ success: boolean; status: FileWatcherStatus }>(
                INGESTION_ENDPOINTS.FILEWATCHER_START,
                { autoProcess },
                getOrgConfig()
            );
            if (response.success && response.data) {
                setFileWatcherStatus(response.data.status);
                setSnackbar({ open: true, message: 'FileWatcher iniciado', severity: 'success' });
            }
        } catch (err: unknown) {
            logger.error('Error iniciando FileWatcher', err);
            setSnackbar({ open: true, message: `Error: ${err instanceof Error ? err.message : String(err)}`, severity: 'error' });
        } finally {
            setFileWatcherLoading(false);
        }
    };

    const handleFileWatcherStop = async () => {
        try {
            setFileWatcherLoading(true);
            const response = await apiService.post<{ success: boolean; status: FileWatcherStatus }>(
                INGESTION_ENDPOINTS.FILEWATCHER_STOP,
                {},
                getOrgConfig()
            );
            if (response.success && response.data) {
                setFileWatcherStatus(response.data.status);
                setSnackbar({ open: true, message: 'FileWatcher detenido', severity: 'success' });
            }
        } catch (err: unknown) {
            logger.error('Error deteniendo FileWatcher', err);
            setSnackbar({ open: true, message: `Error: ${err instanceof Error ? err.message : String(err)}`, severity: 'error' });
        } finally {
            setFileWatcherLoading(false);
        }
    };

    const handleScan = async () => {
        try {
            setScanning(true);
            setScanDialogOpen(false);
            const payload: Record<string, unknown> = {};
            if (scanStartDate) payload.startDate = scanStartDate;
            if (isAdmin && scanAllOrgs) {
                if (ingestIntoAllOrgs && organizations.length > 0) {
                    payload.organizationIds = organizations.map((o) => o.id);
                    payload.ingestIntoAllOrgs = true;
                } else {
                    payload.scanAll = true;
                }
            }
            const response = await apiService.post<{ success: boolean; data?: { filesDetected?: number } }>(
                INGESTION_ENDPOINTS.SCAN,
                payload,
                getOrgConfig()
            );
            if (response.success) {
                setSnackbar({
                    open: true,
                    message: `Escaneo completado: ${response.data?.filesDetected ?? 0} archivos detectados`,
                    severity: 'success'
                });
            }
        } catch (err: unknown) {
            logger.error('Error ejecutando escaneo', err);
            setSnackbar({ open: true, message: `Error: ${err instanceof Error ? err.message : String(err)}`, severity: 'error' });
        } finally {
            setScanning(false);
        }
    };

    const handleProcess = async () => {
        try {
            setProcessing(true);
            const response = await apiService.post<{ success: boolean }>(
                INGESTION_ENDPOINTS.PROCESS,
                {},
                getOrgConfig()
            );
            if (response.success) {
                setSnackbar({ open: true, message: `Procesamiento completado`, severity: 'success' });
                await loadData();
            }
        } catch (err: unknown) {
            logger.error('Error ejecutando procesamiento', err);
            setSnackbar({ open: true, message: `Error: ${err instanceof Error ? err.message : String(err)}`, severity: 'error' });
        } finally {
            setProcessing(false);
        }
    };

    const handleProcessAll = async () => {
        try {
            setProcessing(true);
            const response = await apiService.post<{ success: boolean }>(
                INGESTION_ENDPOINTS.PROCESS,
                { limit: 999, concurrency: 4 },
                getOrgConfig()
            );
            if (response.success) {
                setSnackbar({ open: true, message: `Procesamiento completado`, severity: 'success' });
                await loadData();
            }
        } catch (err: unknown) {
            logger.error('Error ejecutando procesamiento', err);
            setSnackbar({ open: true, message: `Error: ${err instanceof Error ? err.message : String(err)}`, severity: 'error' });
        } finally {
            setProcessing(false);
        }
    };

    const handleForceRescan = async () => {
        try {
            setForceRescanning(true);
            setForceRescanDialogOpen(false);
            const payload: Record<string, unknown> = {};
            if (forceStartDate) payload.startDate = forceStartDate;
            if (isAdmin && forceScanAllOrgs) {
                if (forceIngestIntoAllOrgs && organizations.length > 0) {
                    payload.organizationIds = organizations.map((o) => o.id);
                    payload.ingestIntoAllOrgs = true;
                } else {
                    payload.scanAll = true;
                }
            }
            const response = await apiService.post<{ success: boolean }>(
                INGESTION_ENDPOINTS.FORCE_RESCAN,
                payload,
                getOrgConfig()
            );
            if (response.success) {
                setSnackbar({ open: true, message: 'Force rescan completado', severity: 'success' });
                await loadData();
            }
        } catch (err: unknown) {
            logger.error('Error ejecutando force rescan', err);
            setSnackbar({ open: true, message: `Error: ${err instanceof Error ? err.message : String(err)}`, severity: 'error' });
        } finally {
            setForceRescanning(false);
        }
    };

    const handleFixPending = async () => {
        try {
            setFixingPending(true);
            const response = await apiService.post<{ success: boolean }>(
                INGESTION_ENDPOINTS.FIX_PENDING,
                {},
                getOrgConfig()
            );
            if (response.success) {
                setSnackbar({ open: true, message: `Corrección completada`, severity: 'success' });
                await loadData();
            }
        } catch (err: unknown) {
            logger.error('Error ejecutando corrección', err);
            setSnackbar({ open: true, message: `Error: ${err instanceof Error ? err.message : String(err)}`, severity: 'error' });
        } finally {
            setFixingPending(false);
        }
    };

    const handleRegenerate = async () => {
        try {
            setRegenerating(true);
            const body: { fromDate?: string; verbose?: boolean } = regenerateFromDate ? { fromDate: regenerateFromDate } : {};
            body.verbose = regenerateVerbose;
            const endpoint = regenerateFlow === 'stability'
                ? INGESTION_ENDPOINTS.REGENERATE_STABILITY_FULL
                : INGESTION_ENDPOINTS.REGENERATE_ALL;
            const response = await apiService.post<{ success: boolean; message?: string }>(
                endpoint,
                body,
                getOrgConfig()
            );
            if (response.success) {
                setSnackbar({ open: true, message: response.message || 'Regeneración iniciada', severity: 'success' });
                setRegenerateDialogOpen(false);
                setRegenerateFromDate('');
            }
        } catch (err: unknown) {
            logger.error('Error iniciando regeneración', err);
            setSnackbar({ open: true, message: err instanceof Error ? err.message : 'Error', severity: 'error' });
        } finally {
            setRegenerating(false);
        }
    };

    const handleRegenerateEvents = async () => {
        try {
            setRegeneratingEvents(true);
            const response = await apiService.post<{ success: boolean; message?: string }>(
                INGESTION_ENDPOINTS.REGENERATE_EVENTS,
                {},
                getOrgConfig()
            );
            if (response.success) {
                setSnackbar({ open: true, message: response.message || 'Regeneración iniciada', severity: 'success' });
                setRegenerateEventsDialogOpen(false);
            }
        } catch (err: unknown) {
            logger.error('Error iniciando regeneración de eventos', err);
            setSnackbar({ open: true, message: err instanceof Error ? err.message : 'Error', severity: 'error' });
        } finally {
            setRegeneratingEvents(false);
        }
    };

    const handleBackupDb = async () => {
        try {
            setBackingUp(true);
            const response = await apiService.post<{ success: boolean; message?: string }>(
                INGESTION_ENDPOINTS.BACKUP_DB,
                {},
                getOrgConfig()
            );
            if (response.success) {
                setSnackbar({ open: true, message: response.message || 'Backup iniciado', severity: 'success' });
            }
        } catch (err: unknown) {
            logger.error('Error iniciando backup', err);
            setSnackbar({ open: true, message: err instanceof Error ? err.message : 'Error', severity: 'error' });
        } finally {
            setBackingUp(false);
        }
    };

    const handlePurgeData = async () => {
        try {
            setPurgingData(true);
            setPurgeDialogOpen(false);
            const response = await apiService.post<{ success: boolean; message?: string; deleted?: Record<string, number> }>(
                INGESTION_ENDPOINTS.PURGE_ALL_DATA,
                { allOrgs: purgeAllOrgs },
                { timeout: 600000 }
            );
            if (response.success) {
                const d = (response as { deleted?: Record<string, number> }).deleted || {};
                const parts = [
                    d.sessions && `${d.sessions} sesiones`,
                    d.gps && `${d.gps} GPS`,
                    d.estabilidad && `${d.estabilidad} estabilidad`,
                    d.can && `${d.can} CAN`,
                    d.rotativo && `${d.rotativo} rotativo`,
                    d.stabilityEvents && `${d.stabilityEvents} eventos`,
                ].filter(Boolean);
                setSnackbar({
                    open: true,
                    message: `Purga completada: ${parts.join(', ') || 'sin datos'}. Vehículos y usuarios conservados.`,
                    severity: 'success'
                });
                await loadData();
            }
        } catch (err: unknown) {
            logger.error('Error purgando datos', err);
            setSnackbar({ open: true, message: `Error: ${err instanceof Error ? err.message : String(err)}`, severity: 'error' });
        } finally {
            setPurgingData(false);
            setPurgeAllOrgs(false);
        }
    };

    const handleDeleteSessions = async () => {
        try {
            setDeletingSessions(true);
            setDeleteDialogOpen(false);
            const body: { organizationIds?: string[] } = {};
            if (isAdmin && selectedOrgsToDelete.length > 0) {
                body.organizationIds = selectedOrgsToDelete;
            }
            const response = await apiService.post<{ success: boolean; data?: { deleted?: Record<string, number> } }>(
                '/api/clean-all-sessions',
                body,
                { timeout: 600000 }
            );
            if (response.success) {
                const d = response.data?.deleted || {};
                const parts = [
                    d.sessions && `${d.sessions} sesiones`,
                    d.gps && `${d.gps} GPS`,
                    d.estabilidad && `${d.estabilidad} estabilidad`,
                    d.stabilityEvents && `${d.stabilityEvents} eventos`,
                ].filter(Boolean);
                setSnackbar({
                    open: true,
                    message: `Borrado completo: ${parts.join(', ') || 'sin datos'}. Vehículos conservados.`,
                    severity: 'success'
                });
                await loadData();
            }
        } catch (err: unknown) {
            logger.error('Error borrando sesiones', err);
            setSnackbar({ open: true, message: `Error: ${err instanceof Error ? err.message : String(err)}`, severity: 'error' });
        } finally {
            setDeletingSessions(false);
        }
    };

    const handleDeleteVehicleData = async () => {
        try {
            setDeletingVehicleData(true);
            const response = await apiService.post<{ success: boolean; message?: string }>(
                INGESTION_ENDPOINTS.DELETE_VEHICLE_ALL_DATA,
                { vehicleId: vehicleToDeleteId },
                getOrgConfig()
            );
            if (response.success) {
                setSnackbar({ open: true, message: response.message || 'Datos eliminados', severity: 'success' });
                setVehicleToDeleteId('');
                setDeleteVehicleConfirmOpen(false);
                loadData();
                loadVehicles();
            }
        } catch (err: unknown) {
            logger.error('Error eliminando datos del vehículo', err);
            setSnackbar({ open: true, message: err instanceof Error ? err.message : 'Error', severity: 'error' });
        } finally {
            setDeletingVehicleData(false);
        }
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
            <IngestionHeader
                selectedOrgId={selectedOrgId}
                selectedOrgName={selectedOrgName}
                organizations={organizations}
                selectedDate={selectedDate}
                userRole={user?.role}
                userOrgName={user?.organizationName}
                loading={loading}
                autoFindData={autoFindData}
                onOrgChange={(orgId) => {
                    setSelectedOrgId(orgId);
                    if (orgId === ALL_ORGS) {
                        setSelectedOrgName('Todas las organizaciones');
                    } else {
                        const found = organizations.find((o) => o.id === orgId);
                        setSelectedOrgName(found?.name || orgId);
                    }
                    loadData();
                }}
                onDateChange={setSelectedDate}
                onRefresh={loadData}
                onFindData={() => {
                    setAutoFindData(true);
                    loadData();
                }}
            />

            <FileWatcherControls
                fileWatcherStatus={fileWatcherStatus}
                loading={fileWatcherLoading}
                onStart={handleFileWatcherStart}
                onStop={handleFileWatcherStop}
                onRefreshStatus={loadFileWatcherStatus}
            />

            <IngestionActions
                scanning={scanning}
                processing={processing}
                forceRescanning={forceRescanning}
                fixingPending={fixingPending}
                regenerating={regenerating}
                regeneratingEvents={regeneratingEvents}
                backingUp={backingUp}
                deletingSessions={deletingSessions}
                purgingData={purgingData}
                isViewingAllOrgs={isViewingAllOrgs}
                isAdmin={isAdmin}
                onScanClick={() => {
                    setScanStartDate(new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]);
                    setScanDialogOpen(true);
                }}
                onProcess={handleProcess}
                onProcessAll={handleProcessAll}
                onForceRescanClick={() => {
                    setForceStartDate('');
                    setForceRescanDialogOpen(true);
                }}
                onFixPending={handleFixPending}
                onRegenerateClick={(flow) => {
                    setRegenerateFlow(flow);
                    setRegenerateDialogOpen(true);
                }}
                onBackupDb={handleBackupDb}
                onPurgeOrgClick={() => {
                    setPurgeAllOrgs(false);
                    setPurgeDialogOpen(true);
                }}
                onPurgeAllOrgsClick={() => {
                    setPurgeAllOrgs(true);
                    setPurgeDialogOpen(true);
                }}
                onDeleteSessionsClick={() => {
                    if (isAdmin && organizations.length > 0) {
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
                onRefresh={loadData}
            />

            <IngestionKPIs
                dailySummary={dailySummary}
                summary={summary}
                isViewingAllOrgs={isViewingAllOrgs}
                selectedOrgName={selectedOrgName}
                userOrgName={user?.organizationName}
            />

            <VehicleDetails
                dailySummary={dailySummary}
                isViewingAllOrgs={isViewingAllOrgs}
                selectedOrgName={selectedOrgName}
                userOrgName={user?.organizationName}
            />

            <JobsList
                jobs={jobs}
                isViewingAllOrgs={isViewingAllOrgs}
                loading={loading}
            />

            <IngestionDialogs
                scanDialogOpen={scanDialogOpen}
                forceRescanDialogOpen={forceRescanDialogOpen}
                deleteDialogOpen={deleteDialogOpen}
                deleteVehicleConfirmOpen={deleteVehicleConfirmOpen}
                regenerateDialogOpen={regenerateDialogOpen}
                regenerateEventsDialogOpen={regenerateEventsDialogOpen}
                scanStartDate={scanStartDate}
                forceStartDate={forceStartDate}
                regenerateFromDate={regenerateFromDate}
                regenerateFlow={regenerateFlow}
                regenerateVerbose={regenerateVerbose}
                scanAllOrgs={scanAllOrgs}
                ingestIntoAllOrgs={ingestIntoAllOrgs}
                forceScanAllOrgs={forceScanAllOrgs}
                forceIngestIntoAllOrgs={forceIngestIntoAllOrgs}
                selectedOrgsToDelete={selectedOrgsToDelete}
                organizations={organizations}
                userRole={user?.role}
                scanning={scanning}
                forceRescanning={forceRescanning}
                regenerating={regenerating}
                regeneratingEvents={regeneratingEvents}
                deletingSessions={deletingSessions}
                deletingVehicleData={deletingVehicleData}
                vehicleToDeleteId={vehicleToDeleteId}
                vehiclesList={vehiclesList}
                onCloseScanDialog={() => setScanDialogOpen(false)}
                onScan={handleScan}
                onScanStartDateChange={setScanStartDate}
                onScanAllOrgsChange={setScanAllOrgs}
                onIngestIntoAllOrgsChange={setIngestIntoAllOrgs}
                onCloseForceRescanDialog={() => setForceRescanDialogOpen(false)}
                onForceRescan={handleForceRescan}
                onForceStartDateChange={setForceStartDate}
                onForceScanAllOrgsChange={setForceScanAllOrgs}
                onForceIngestIntoAllOrgsChange={setForceIngestIntoAllOrgs}
                onCloseRegenerateDialog={() => setRegenerateDialogOpen(false)}
                onRegenerate={handleRegenerate}
                onRegenerateFromDateChange={setRegenerateFromDate}
                onRegenerateVerboseChange={setRegenerateVerbose}
                onCloseRegenerateEventsDialog={() => setRegenerateEventsDialogOpen(false)}
                onRegenerateEvents={handleRegenerateEvents}
                onCloseDeleteDialog={() => setDeleteDialogOpen(false)}
                onDeleteSessions={handleDeleteSessions}
                onOrgToggle={(orgId) => {
                    if (selectedOrgsToDelete.includes(orgId)) {
                        setSelectedOrgsToDelete(selectedOrgsToDelete.filter((id) => id !== orgId));
                    } else {
                        setSelectedOrgsToDelete([...selectedOrgsToDelete, orgId]);
                    }
                }}
                onCloseDeleteVehicleConfirm={() => setDeleteVehicleConfirmOpen(false)}
                onDeleteVehicleData={handleDeleteVehicleData}
                onVehicleToDeleteChange={setVehicleToDeleteId}
            />

            <Dialog
                open={purgeDialogOpen}
                onClose={() => !purgingData && setPurgeDialogOpen(false)}
                maxWidth="sm"
                fullWidth
            >
                <DialogTitle sx={{ color: 'error.main', fontWeight: 700 }}>
                    {purgeAllOrgs ? 'Purgar TODAS las organizaciones' : 'Purgar organización actual'}
                </DialogTitle>
                <DialogContent>
                    <Alert severity="error" sx={{ mb: 2 }}>
                        <Typography variant="body2" fontWeight="600">
                            {purgeAllOrgs
                                ? 'Se borrarán TODOS los datos de mediciones de TODAS las organizaciones.'
                                : `Se borrarán todos los datos de mediciones de la organización seleccionada.`}
                        </Typography>
                    </Alert>
                    <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
                        <strong>Se borra:</strong> sesiones, GPS, estabilidad, CAN, rotativo, eventos, segmentos, violaciones, KPIs, jobs de ingesta, reportes de procesamiento.
                    </Typography>
                    <Typography variant="body2" color="success.main" fontWeight="600">
                        <strong>Se conserva:</strong> vehículos, usuarios, organizaciones, geofences, zonas, parques, configuración. Los archivos locales NO se tocan.
                    </Typography>
                </DialogContent>
                <DialogActions>
                    <Button onClick={() => setPurgeDialogOpen(false)} disabled={purgingData}>Cancelar</Button>
                    <Button
                        onClick={handlePurgeData}
                        variant="contained"
                        color="error"
                        disabled={purgingData}
                        startIcon={purgingData ? <CircularProgress size={20} /> : undefined}
                    >
                        {purgingData ? 'Purgando...' : purgeAllOrgs ? 'Sí, purgar TODAS' : 'Sí, purgar organización'}
                    </Button>
                </DialogActions>
            </Dialog>

            <Snackbar
                open={snackbar.open}
                autoHideDuration={4000}
                onClose={() => setSnackbar((prev) => ({ ...prev, open: false }))}
                message={snackbar.message}
                anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
            />

            {loading && dailySummary && (
                <Box
                    sx={{
                        position: 'fixed',
                        top: 0, left: 0, right: 0, bottom: 0,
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
                        {autoFindData ? 'Buscando datos recientes...' : 'Cargando resumen completo...'}
                    </Typography>
                </Box>
            )}
        </Container>
    );
};

export default IngestionDashboardRefactored;
