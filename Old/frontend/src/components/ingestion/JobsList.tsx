import CalendarIcon from '@mui/icons-material/CalendarToday';
import FolderIcon from '@mui/icons-material/Folder';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Accordion from '@mui/material/Accordion';
import AccordionDetails from '@mui/material/AccordionDetails';
import AccordionSummary from '@mui/material/AccordionSummary';
import Chip from '@mui/material/Chip';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import Typography from '@mui/material/Typography';
import React from 'react';
import CircularProgress from '@mui/material/CircularProgress';
import type { IngestionJob } from './Ingestion.types';

interface JobsListProps {
    jobs: IngestionJob[];
    isViewingAllOrgs: boolean;
    loading: boolean;
}

export const JobsList: React.FC<JobsListProps> = ({
    jobs,
    isViewingAllOrgs,
    loading,
}) => {
    if (isViewingAllOrgs) {
        return null;
    }

    const extractDateFromFileName = (fileName: string): string | null => {
        const dateMatch = fileName.match(/(\d{8})/);
        if (dateMatch) {
            const dateStr = dateMatch[1];
            const year = dateStr.substring(0, 4);
            const month = dateStr.substring(4, 6);
            const day = dateStr.substring(6, 8);
            return `${year}-${month}-${day}`;
        }
        return null;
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

    const getStatusIcon = (status: string) => {
        switch (status) {
            case 'COMPLETED': return null;
            case 'FAILED': return null;
            case 'PROCESSING': return <CircularProgress size={16} />;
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
            if (ed.blockedReason === 'DUPLICATE_SESSION') return 'Bloqueado: ya existe sesión';
            if (ed.blockedReason === 'TRAINING_ALREADY_FINISHED') return 'Bloqueado: training ya finalizado';
        }
        if (job.status === 'COMPLETED' && ed) {
            if (ed.completedReason === 'FIX_PENDING_RECONCILED') return 'Completado por reconciliación';
            if (ed.completedReason === 'TRAINING_MERGED') return 'Completado: merge con TRAINING';
            if (ed.completedReason === 'DUPLICATE_SESSION') return 'Completado: sesión existente';
            if (ed.skippedReason === 'CAN_FILE' || ed.skippedReason === 'SKIPPED_CAN') return 'Archivo CAN (omitido)';
        }
        if (job.status === 'PROCESSING') return 'En cola de procesamiento';
        return job.status;
    };

    if (loading) {
        return null;
    }

    if (jobs.length === 0) {
        return (
            <Card>
                <CardContent sx={{ p: 2 }}>
                    <Alert severity="info" sx={{ mt: 2 }}>
                        No hay jobs para mostrar
                    </Alert>
                </CardContent>
            </Card>
        );
    }

    const jobsByFileDate: { [key: string]: IngestionJob[] } = {};
    jobs.forEach(job => {
        const dateFromFileName = extractDateFromFileName(job.fileName);
        let dateKey: string;

        if (dateFromFileName) {
            dateKey = dateFromFileName;
        } else {
            const date = new Date(job.detectedAt);
            dateKey = date.toISOString().split('T')[0];
        }

        if (!jobsByFileDate[dateKey]) {
            jobsByFileDate[dateKey] = [];
        }
        jobsByFileDate[dateKey].push(job);
    });

    const sortedFileDates = Object.keys(jobsByFileDate).sort((a, b) =>
        new Date(b).getTime() - new Date(a).getTime()
    );

    const today = new Date();
    const todayLabel = today.toLocaleDateString('es-ES', {
        weekday: 'long',
        year: 'numeric',
        month: 'long',
        day: 'numeric'
    });

    const totalJobs = jobs.length;
    const totalByType: { [key: string]: number } = {};
    jobs.forEach(job => {
        const type = job.fileType || 'OTROS';
        if (['GPS', 'ESTABILIDAD', 'ROTATIVO'].includes(type.toUpperCase())) {
            totalByType[type] = (totalByType[type] || 0) + 1;
        }
    });
    const totalTypeSummary = Object.entries(totalByType)
        .map(([type, count]) => `${count} ${type}`)
        .join(', ') || 'Sin archivos válidos';

    return (
        <Card>
            <CardContent sx={{ p: 2 }}>
                <Typography variant="subtitle1" fontWeight="600" gutterBottom>
                    Últimos Jobs Procesados
                </Typography>

                <Accordion defaultExpanded={true} sx={{ mb: 1 }}>
                    <AccordionSummary expandIcon={<CalendarIcon sx={{ fontSize: 22 }} />}>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, flex: 1, flexWrap: 'wrap' }}>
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

                            const typeCounts: { [key: string]: number } = {};
                            jobsForDate.forEach(job => {
                                const type = job.fileType || 'OTROS';
                                if (['GPS', 'ESTABILIDAD', 'ROTATIVO'].includes(type.toUpperCase())) {
                                    typeCounts[type] = (typeCounts[type] || 0) + 1;
                                }
                            });
                            const typeSummary = Object.entries(typeCounts)
                                .map(([type, count]) => `${count} ${type}`)
                                .join(', ') || 'Sin tipos válidos';

                            return (
                                <Accordion key={dateKey} defaultExpanded={sortedFileDates.length <= 4} sx={{ mb: 1, ml: 2 }}>
                                    <AccordionSummary expandIcon={<CalendarIcon sx={{ fontSize: 18 }} />}>
                                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, flex: 1, flexWrap: 'wrap' }}>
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
                                                                            color={getStatusColor(job.status) as 'default' | 'primary' | 'secondary' | 'error' | 'info' | 'success' | 'warning'}
                                                                            size="small"
                                                                        />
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
            </CardContent>
        </Card>
    );
};
