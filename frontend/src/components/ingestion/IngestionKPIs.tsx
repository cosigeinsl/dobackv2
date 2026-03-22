import CheckIcon from '@mui/icons-material/CheckCircle';
import ErrorIcon from '@mui/icons-material/Error';
import FolderIcon from '@mui/icons-material/Folder';
import ScheduleIcon from '@mui/icons-material/Schedule';
import WarningIcon from '@mui/icons-material/Warning';
import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Chip from '@mui/material/Chip';
import Grid from '@mui/material/Grid';
import Typography from '@mui/material/Typography';
import React from 'react';
import type { DailySummary, IngestionSummary, VehicleSummary } from './Ingestion.types';

interface IngestionKPIsProps {
    dailySummary: DailySummary | null;
    summary: IngestionSummary | null;
    isViewingAllOrgs: boolean;
    selectedOrgName: string;
    userOrgName: string | undefined;
}

export const IngestionKPIs: React.FC<IngestionKPIsProps> = ({
    dailySummary,
    summary,
    isViewingAllOrgs,
    selectedOrgName,
    userOrgName,
}) => {
    if (isViewingAllOrgs) {
        return null;
    }

    const orgDisplayName = selectedOrgName || userOrgName || 'Organización';

    return (
        <Box sx={{ mb: 2 }}>
            {dailySummary && (
                <Card sx={{ mb: 2, p: 1.5 }}>
                    <Typography variant="subtitle2" fontWeight="600" color="text.secondary" gutterBottom>
                        Resumen Diario de <strong>{orgDisplayName}</strong> — {new Date(dailySummary.date).toLocaleDateString('es-ES', {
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

            {summary && (
                <Card sx={{ mb: 2, p: 1.5 }}>
                    <Typography variant="subtitle2" fontWeight="600" color="text.secondary" gutterBottom>
                        Estadísticas de <strong>{orgDisplayName}</strong>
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
    );
};
