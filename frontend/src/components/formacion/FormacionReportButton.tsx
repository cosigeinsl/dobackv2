/**
 * Botón de exportación de informes para formación
 */

import WordIcon from '@mui/icons-material/Description';
import DownloadIcon from '@mui/icons-material/Download';
import PdfIcon from '@mui/icons-material/PictureAsPdf';
import Button from '@mui/material/Button';
import CircularProgress from '@mui/material/CircularProgress';
import ListItemIcon from '@mui/material/ListItemIcon';
import ListItemText from '@mui/material/ListItemText';
import Menu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';
import Tooltip from '@mui/material/Tooltip';
import React, { useState } from 'react';
import { useFormacionReport } from '../../hooks/useFormacionReport';
import { logger } from '../../utils/logger';

interface FormacionReportButtonProps {
    type: 'visor' | 'comparison';
    sessionIds: string[];
    disabled?: boolean;
    variant?: 'contained' | 'outlined' | 'text';
    size?: 'small' | 'medium' | 'large';
}

export const FormacionReportButton: React.FC<FormacionReportButtonProps> = ({
    type,
    sessionIds,
    disabled = false,
    variant = 'outlined',
    size = 'medium'
}) => {
    const { generateReport, isGenerating, error } = useFormacionReport();
    const [anchorEl, setAnchorEl] = useState<null | HTMLElement>(null);
    const open = Boolean(anchorEl);

    const handleClick = (event: React.MouseEvent<HTMLElement>) => {
        setAnchorEl(event.currentTarget);
    };

    const handleClose = () => {
        setAnchorEl(null);
    };

    const handleExport = async (format: 'pdf' | 'word') => {
        handleClose();

        try {
            await generateReport(type, sessionIds, format);
            logger.info('Informe de formación generado y descargado exitosamente');
        } catch (err: unknown) {
            const msg = err instanceof Error ? err.message : 'Error desconocido';
            logger.error('Error generando informe de formación', { error: msg });
            alert(`Error al generar informe: ${msg}`);
        }
    };

    const hasSessions = sessionIds && sessionIds.length > 0;
    const isDisabled = disabled || !hasSessions || isGenerating;

    return (
        <>
            <Tooltip title={!hasSessions ? 'Selecciona al menos una sesión para generar el informe' : ''}>
                <span>
                    <Button
                        variant={variant}
                        size={size}
                        startIcon={isGenerating ? <CircularProgress size={16} /> : <DownloadIcon />}
                        onClick={handleClick}
                        disabled={isDisabled}
                        sx={{
                            minWidth: 'auto',
                            textTransform: 'none'
                        }}
                    >
                        {isGenerating ? 'Generando...' : 'Exportar Informe'}
                    </Button>
                </span>
            </Tooltip>

            <Menu
                anchorEl={anchorEl}
                open={open}
                onClose={handleClose}
                anchorOrigin={{
                    vertical: 'bottom',
                    horizontal: 'right'
                }}
                transformOrigin={{
                    vertical: 'top',
                    horizontal: 'right'
                }}
            >
                <MenuItem onClick={() => handleExport('pdf')} disabled={isGenerating}>
                    <ListItemIcon>
                        <PdfIcon fontSize="small" />
                    </ListItemIcon>
                    <ListItemText primary="Exportar PDF" secondary="Informe completo en PDF" />
                </MenuItem>
                <MenuItem onClick={() => handleExport('word')} disabled={isGenerating}>
                    <ListItemIcon>
                        <WordIcon fontSize="small" />
                    </ListItemIcon>
                    <ListItemText primary="Exportar Word" secondary="Informe completo en Word (.docx)" />
                </MenuItem>
            </Menu>

            {error && (
                <div style={{ color: 'red', fontSize: '0.875rem', marginTop: '4px' }}>
                    {error}
                </div>
            )}
        </>
    );
};
