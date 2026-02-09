/**
 * 📥 ExportButtons - Botones de exportación
 * 
 * Botones para exportar resultados a PDF y Excel.
 * 
 * @version 1.0
 * @date 2025-12-09
 */

import { logger } from '@/utils/logger';
import DownloadIcon from '@mui/icons-material/Download';
import PdfIcon from '@mui/icons-material/PictureAsPdf';
import ExcelIcon from '@mui/icons-material/TableChart';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Menu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';
import React, { useState } from 'react';
import type { DebugMetrics } from '../../types/debug';

interface ExportButtonsProps {
    results: DebugMetrics;
}

export const ExportButtons: React.FC<ExportButtonsProps> = ({ results }) => {
    const [anchorEl, setAnchorEl] = useState<null | HTMLElement>(null);

    const handleExportClick = (event: React.MouseEvent<HTMLElement>) => {
        setAnchorEl(event.currentTarget);
    };

    const handleClose = () => {
        setAnchorEl(null);
    };

    const exportToPDF = () => {
        // TODO: Implementar exportación a PDF
        logger.info('Exportando a PDF...', results);
        handleClose();
    };

    const exportToExcel = () => {
        // TODO: Implementar exportación a Excel
        logger.info('Exportando a Excel...', results);
        handleClose();
    };

    const exportToJSON = () => {
        const dataStr = JSON.stringify(results, null, 2);
        const dataBlob = new Blob([dataStr], { type: 'application/json' });
        const url = URL.createObjectURL(dataBlob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `analisis_${results.vehicleId}_${results.date}.json`;
        link.click();
        URL.revokeObjectURL(url);
        handleClose();
    };

    return (
        <Box>
            <Button
                variant="outlined"
                startIcon={<DownloadIcon />}
                onClick={handleExportClick}
            >
                Exportar
            </Button>
            <Menu
                anchorEl={anchorEl}
                open={Boolean(anchorEl)}
                onClose={handleClose}
            >
                <MenuItem onClick={exportToPDF}>
                    <PdfIcon sx={{ mr: 1 }} />
                    Exportar a PDF
                </MenuItem>
                <MenuItem onClick={exportToExcel}>
                    <ExcelIcon sx={{ mr: 1 }} />
                    Exportar a Excel
                </MenuItem>
                <MenuItem onClick={exportToJSON}>
                    <DownloadIcon sx={{ mr: 1 }} />
                    Exportar a JSON
                </MenuItem>
            </Menu>
        </Box>
    );
};

