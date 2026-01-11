import React from 'react';
import { useTheme } from '@mui/material';
import { DocumentArrowDownIcon } from '@heroicons/react/24/outline';
import { logger } from '../../utils/logger';

interface TabExportButtonProps {
  onExport: () => Promise<void>;
  isExporting?: boolean;
  disabled?: boolean;
  className?: string;
  variant?: 'primary' | 'secondary';
  label?: string;
  icon?: React.ReactNode;
}

/**
 * TabExportButton - Componente reutilizable para botones de exportación PDF
 *
 * Proporciona una interfaz consistente para exportar PDFs desde cualquier tab del dashboard.
 * Diseñado para ser usado en todas las páginas que necesiten funcionalidad de exportación.
 *
 * @param onExport - Función asíncrona que ejecuta la exportación
 * @param isExporting - Estado de carga durante la exportación
 * @param disabled - Si el botón está deshabilitado
 * @param className - Clases CSS adicionales
 * @param variant - Variante visual (primary/secondary)
 * @param label - Texto del botón (por defecto "Exportar Reporte PDF")
 * @param icon - Icono personalizado (por defecto DocumentArrowDownIcon)
 */
const TabExportButton: React.FC<TabExportButtonProps> = ({
  onExport,
  isExporting = false,
  disabled = false,
  className = '',
  variant = 'primary',
  label = 'Exportar Reporte PDF',
  icon
}) => {
  const theme = useTheme();

  const handleClick = async () => {
    if (isExporting || disabled) return;

    logger.info('🔵 Iniciando exportación PDF desde TabExportButton');

    try {
      await onExport();
      logger.info('✅ Exportación PDF completada exitosamente');
    } catch (error) {
      logger.error('❌ Error en exportación PDF desde TabExportButton', { error });
      // El error handling específico queda a cargo del componente padre
    }
  };

  const isDisabled = disabled || isExporting;

  const baseStyles: React.CSSProperties = {
    padding: theme.spacing(1, 2),
    opacity: isDisabled ? 0.5 : 1,
    cursor: isDisabled ? 'not-allowed' : 'pointer',
    transition: 'all 0.2s ease-in-out',
  };

  const variantStyles: React.CSSProperties = variant === 'primary'
    ? {
        backgroundColor: theme.palette.primary.main,
        color: theme.palette.primary.contrastText,
      }
    : {
        backgroundColor: theme.palette.secondary.main,
        color: theme.palette.secondary.contrastText,
      };

  const buttonStyles: React.CSSProperties = {
    ...baseStyles,
    ...variantStyles,
  };

  const handleMouseEnter = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (isDisabled) return;

    if (variant === 'primary') {
      e.currentTarget.style.backgroundColor = theme.palette.primary.dark;
    } else {
      e.currentTarget.style.backgroundColor = theme.palette.secondary.dark;
    }
  };

  const handleMouseLeave = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (isDisabled) return;

    if (variant === 'primary') {
      e.currentTarget.style.backgroundColor = theme.palette.primary.main;
    } else {
      e.currentTarget.style.backgroundColor = theme.palette.secondary.main;
    }
  };

  return (
    <div className={`mb-4 flex justify-end ${className}`}>
      <button
        onClick={handleClick}
        disabled={isDisabled}
        className="flex items-center gap-2 rounded-lg transition-colors border-none outline-none focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2"
        style={buttonStyles}
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
        aria-label={`Exportar ${label.toLowerCase()}`}
      >
        {icon || <DocumentArrowDownIcon className="h-5 w-5" />}
        {isExporting ? 'Generando PDF...' : label}
      </button>
    </div>
  );
};

export default TabExportButton;