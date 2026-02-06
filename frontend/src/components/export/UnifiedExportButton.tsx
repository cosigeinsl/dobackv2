/**
 * Componente unificado para exportación PDF/Word
 * Reutilizable en todas las páginas principales
 */

import React, { useState } from 'react';
import { toast } from 'react-hot-toast';
import {
    Button,
    Menu,
    MenuItem,
    ListItemIcon,
    ListItemText,
    CircularProgress,
    Tooltip
} from '@mui/material';
import {
    Download as DownloadIcon,
    PictureAsPdf as PdfIcon,
    Description as WordIcon
} from '@mui/icons-material';
import { usePDFExport } from '../../hooks/usePDFExport';
import { useWordExport } from '../../hooks/useWordExport';
import { logger } from '../../utils/logger';

interface UnifiedExportButtonProps {
    type: 'pdf' | 'word' | 'both';
    tabName: string;
    title: string;
    data: {
        kpis?: any[];
        speedViolations?: any[];
        blackSpots?: any[];
        events?: any[];
        filters?: Record<string, any>;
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
            } catch (error: any) {
                logger.error('Error exportando PDF', { error: error.message });
                toast.error(`Error al generar PDF: ${error.message}`);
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
        } catch (error: any) {
            logger.error('Error generando Word', { error: error.message });
            toast.error(`Error al generar Word: ${error.message}`);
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
