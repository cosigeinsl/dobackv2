import Download from '@mui/icons-material/Download';
import PictureAsPdf from '@mui/icons-material/PictureAsPdf';
import AutoAwesome from '@mui/icons-material/AutoAwesome';
import TableChart from '@mui/icons-material/TableChart';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import CircularProgress from '@mui/material/CircularProgress';
import Paper from '@mui/material/Paper';
import Typography from '@mui/material/Typography';
import React from 'react';
import { useSessionExport } from '../../../hooks/useSessionExport';
import { logger } from '../../../utils/logger';

interface SessionActionsProps {
    selectedSessionId?: string;
    selectedVehicleId?: string;
    selectedDay?: string;
    onExportPDF?: () => void;
    onExportPDFV2?: () => void;
    onExportMonthlyPDF?: () => void;
    generatingPDF?: boolean;
    generatingAllReports?: boolean;
}

export const SessionActions: React.FC<SessionActionsProps> = ({
    selectedSessionId,
    selectedVehicleId,
    selectedDay,
    onExportPDF,
    onExportPDFV2,
    onExportMonthlyPDF,
    generatingPDF = false,
    generatingAllReports = false
}) => {
    const { exporting } = useSessionExport();

    const handleExportClick = () => {
        if (!selectedSessionId) {
            logger.warn('SessionActions: No session selected for export');
            return;
        }

        logger.info('SessionActions: Exporting session', { selectedSessionId });
        // TODO: Implementar exportación usando useSessionExport
        // Por ahora, delegamos al padre
        onExportPDF?.();
    };


    const handleExportClickV2 = () => {
        if (!selectedSessionId) {
            logger.warn('SessionActions: No session selected for export v2');
            return;
        }

        logger.info('SessionActions: Exporting session PDFV2', { selectedSessionId });
        onExportPDFV2?.();
    };

    const handleMonthlyExportClick = () => {
        if (!selectedVehicleId) {
            logger.warn('SessionActions: No vehicle selected for monthly export');
            return;
        }

        logger.info('SessionActions: Exporting monthly report', { selectedVehicleId });
        onExportMonthlyPDF?.();
    };

    return (
        <Paper sx={{ p: 2, mb: 2 }}>
            <Typography variant="h6" gutterBottom>
                Acciones de Sesión
            </Typography>

            <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap' }}>
                <Button
                    variant="contained"
                    startIcon={exporting ? <CircularProgress size={16} /> : <PictureAsPdf />}
                    onClick={handleExportClick}
                    disabled={!selectedSessionId || exporting || generatingPDF}
                    sx={{ minWidth: 140 }}
                >
                    {exporting ? 'Exportando...' : 'Exportar PDF'}
                </Button>


                <Button
                    variant="contained"
                    color="secondary"
                    startIcon={<AutoAwesome />}
                    onClick={handleExportClickV2}
                    disabled={!selectedSessionId || exporting || generatingPDF}
                    sx={{ minWidth: 180 }}
                >
                    Exportar PDF (Nuevo)
                </Button>

                <Button
                    variant="outlined"
                    startIcon={<Download />}
                    onClick={handleMonthlyExportClick}
                    disabled={!selectedVehicleId || generatingAllReports}
                    sx={{ minWidth: 180 }}
                >
                    {generatingAllReports ? 'Generando...' : 'Reporte Mensual'}
                </Button>

                <Button
                    variant="outlined"
                    startIcon={<TableChart />}
                    disabled={!selectedSessionId}
                    sx={{ minWidth: 140 }}
                >
                    Exportar Excel
                </Button>
            </Box>

            {selectedSessionId && (
                <Typography variant="caption" color="text.secondary" sx={{ mt: 1, display: 'block' }}>
                    Sesión seleccionada: {selectedSessionId}
                </Typography>
            )}
        </Paper>
    );
};