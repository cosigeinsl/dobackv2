import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import CheckIcon from '@mui/icons-material/CheckCircle';
import ErrorIcon from '@mui/icons-material/Error';
import FolderIcon from '@mui/icons-material/Folder';
import WarningIcon from '@mui/icons-material/Warning';
import Accordion from '@mui/material/Accordion';
import AccordionDetails from '@mui/material/AccordionDetails';
import AccordionSummary from '@mui/material/AccordionSummary';
import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Chip from '@mui/material/Chip';
import Grid from '@mui/material/Grid';
import Paper from '@mui/material/Paper';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import Typography from '@mui/material/Typography';
import React, { useState } from 'react';
import type { DailySummary, IngestionJob, VehicleSummary } from './Ingestion.types';

interface VehicleDetailsProps {
    dailySummary: DailySummary | null;
    isViewingAllOrgs: boolean;
    selectedOrgName: string;
    userOrgName: string | undefined;
}

export const VehicleDetails: React.FC<VehicleDetailsProps> = ({
    dailySummary,
    isViewingAllOrgs,
    selectedOrgName,
    userOrgName,
}) => {
    const [expandedVehicles, setExpandedVehicles] = useState<Set<string>>(new Set());

    if (isViewingAllOrgs || !dailySummary || dailySummary.vehicles.length === 0) {
        return null;
    }

    const toggleVehicleExpansion = (vehicleId: string) => {
        const newExpanded = new Set(expandedVehicles);
        if (newExpanded.has(vehicleId)) {
            newExpanded.delete(vehicleId);
        } else {
            newExpanded.add(vehicleId);
        }
        setExpandedVehicles(newExpanded);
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

    const getStatusColor = (status: string) => {
        switch (status) {
            case 'COMPLETED': return 'success';
            case 'FAILED': return 'error';
            case 'PROCESSING': return 'info';
            case 'PENDING': return 'warning';
            default: return 'default';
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

    return (
        <Card sx={{ mb: 2 }}>
            <CardContent sx={{ p: 2 }}>
                <Typography variant="subtitle1" fontWeight="600" gutterBottom>
                    Detalle por Vehículo — {selectedOrgName || userOrgName}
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
                                <Grid item xs={12} md={6}>
                                    <Typography variant="subtitle2" gutterBottom fontWeight="600">
                                        Archivos Subidos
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

                                <Grid item xs={12} md={6}>
                                    <Typography variant="subtitle2" gutterBottom fontWeight="600">
                                        Procesamiento Automático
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
                                                                        color={getStatusColor(job.status) as 'default' | 'primary' | 'secondary' | 'error' | 'info' | 'success' | 'warning'}
                                                                    />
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

                                {vehicle.sessionIds.length > 0 && (
                                    <Grid item xs={12}>
                                        <Typography variant="subtitle2" gutterBottom fontWeight="600">
                                            Sesiones Creadas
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
    );
};
