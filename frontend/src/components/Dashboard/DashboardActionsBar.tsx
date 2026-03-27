import PdfIcon from '@mui/icons-material/PictureAsPdf';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import { useTheme } from '@mui/material/styles';
import React from 'react';
import { toast } from 'react-hot-toast';
import { usePDFExportContext } from '../../contexts/PDFExportContext';
import { logger } from '../../utils/logger';

/**
 * DashboardActionsBar - Barra de acciones globales del dashboard
 *
 * Proporciona acceso rápido a funciones globales como exportación PDF
 * desde cualquier tab del dashboard.
 *
 * Posicionamiento: Fixed en esquina superior derecha
 */
const DashboardActionsBar: React.FC = () => {
    const theme = useTheme();
    const { exportPDF, isExporting } = usePDFExportContext();

    const handleExportClick = async () => {
        try {
            logger.info('DashboardActionsBar: Iniciando exportación PDF global');
            await exportPDF();
            logger.info('DashboardActionsBar: PDF exportado exitosamente');
        } catch (error) {
            logger.error('DashboardActionsBar: Error en exportación PDF', { error });
            toast.error('Error al exportar PDF. Por favor, inténtelo de nuevo.');
        }
    };

    return (
        <Box
            sx={{
                position: 'fixed',
                top: { xs: 'auto', md: '60px' },
                bottom: { xs: '80px', md: 'auto' },
                right: { xs: '16px', md: '20px' },
                zIndex: 1100,
                display: 'flex',
                gap: 1,
                alignItems: 'center'
            }}
        >
            {/* Botón principal de exportación PDF */}
            <Button
                variant="contained"
                startIcon={<PdfIcon sx={{ fontSize: '0.9rem' }} />}
                onClick={handleExportClick}
                disabled={isExporting}
                sx={{
                    boxShadow: 3,
                    fontSize: '0.75rem',
                    padding: theme.spacing(0.5, 1.5),
                    minWidth: 'auto',
                    backgroundColor: theme.palette.primary.main,
                    '&:hover': {
                        backgroundColor: theme.palette.primary.dark,
                        boxShadow: 4
                    },
                    '&:disabled': {
                        opacity: 0.6,
                        boxShadow: 2
                    }
                }}
            >
                {isExporting ? 'Generando PDF...' : 'Exportar Reporte'}
            </Button>
        </Box>
    );
};

export default DashboardActionsBar;