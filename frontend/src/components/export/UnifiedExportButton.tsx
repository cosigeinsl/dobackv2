/**
 * Componente unificado para exportación PDF/Word
 * Reutilizable en todas las páginas principales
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
import { toast } from 'react-hot-toast';
import { usePDFExport } from '../../hooks/usePDFExport';
import { useWordExport, type KPIRow, type SpeedViolationRow, type BlackSpotRow, type EventRow } from '../../hooks/useWordExport';
import { logger } from '../../utils/logger';

interface UnifiedExportButtonProps {
    type: 'pdf' | 'word' | 'both';
    tabName: string;
    title: string;
    data: {
        kpis?: KPIRow[];
        speedViolations?: SpeedViolationRow[];
        blackSpots?: BlackSpotRow[];
        events?: EventRow[];
        filters?: Record<string, unknown>;
    };
    onPDFExport?: () => Promise<void>;
    disabled?: boolean;
    variant?: 'outlined' | 'contained' | 'text';
    size?: 'small' | 'medium' | 'large';
}

export const UnifiedExportButton: React.FC<UnifiedExportButtonProps> = ({
    type,
    tabName,
    title,
    data,
    onPDFExport,
    disabled = false,
    variant = 'outlined',
    size = 'medium'
}) => {
    const [anchorEl, setAnchorEl] = useState<null | HTMLElement>(null);
    const open = Boolean(anchorEl);
    const { isExporting: isPDFExporting } = usePDFExport();
    const { generateWordReport, isGenerating: isWordGenerating } = useWordExport();

    const handleClick = (event: React.MouseEvent<HTMLElement>) => {
        if (type === 'pdf' && onPDFExport) {
            // Si solo PDF y hay función directa, ejecutar
            onPDFExport();
        } else {
            // Mostrar menú para Word o ambos
            setAnchorEl(event.currentTarget);
        }
    };

    const handleClose = () => {
        setAnchorEl(null);
    };

    const handlePDF = async () => {
        handleClose();
        if (onPDFExport) {
            try {
                await onPDFExport();
            } catch (err: unknown) {
                const error = err as Error & { message?: string };
                logger.error('Error exportando PDF', { error: error?.message });
                toast.error(`Error al generar PDF: ${error?.message}`);
            }
        }
    };

    const handleWord = async () => {
        handleClose();
        try {
            await generateWordReport({
                title,
                tabName,
                data
            });
        } catch (error: unknown) {
            const msg = error instanceof Error ? error.message : String(error);
            logger.error('Error generando Word', { error: msg });
            toast.error(`Error al generar Word: ${msg}`);
        }
    };

    const isGenerating = isPDFExporting || isWordGenerating;
    const isDisabled = disabled || isGenerating;

    // Si solo PDF, botón simple
    if (type === 'pdf') {
        return (
            <Tooltip title={isDisabled ? 'Generando...' : 'Exportar PDF'}>
                <span>
                    <Button
                        variant={variant}
                        size={size}
                        startIcon={isGenerating ? <CircularProgress size={16} /> : <PdfIcon />}
                        onClick={handlePDF}
                        disabled={isDisabled}
                        sx={{ textTransform: 'none' }}
                    >
                        {isGenerating ? 'Generando...' : 'Exportar PDF'}
                    </Button>
                </span>
            </Tooltip>
        );
    }

    // Si solo Word o ambos, botón con menú
    return (
        <>
            <Tooltip title={isDisabled ? 'Generando...' : 'Exportar informe'}>
                <span>
                    <Button
                        variant={variant}
                        size={size}
                        startIcon={isGenerating ? <CircularProgress size={16} /> : <DownloadIcon />}
                        onClick={handleClick}
                        disabled={isDisabled}
                        sx={{ textTransform: 'none' }}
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
                {type === 'both' && (
                    <MenuItem onClick={handlePDF} disabled={isPDFExporting}>
                        <ListItemIcon>
                            <PdfIcon fontSize="small" />
                        </ListItemIcon>
                        <ListItemText primary="Exportar PDF" secondary="Informe completo en PDF" />
                    </MenuItem>
                )}
                {(type === 'word' || type === 'both') && (
                    <MenuItem onClick={handleWord} disabled={isWordGenerating}>
                        <ListItemIcon>
                            <WordIcon fontSize="small" />
                        </ListItemIcon>
                        <ListItemText primary="Exportar Word" secondary="Informe completo en Word (.docx)" />
                    </MenuItem>
                )}
            </Menu>
        </>
    );
};
