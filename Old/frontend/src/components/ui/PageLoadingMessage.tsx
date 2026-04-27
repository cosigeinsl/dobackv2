import Box from '@mui/material/Box';
import CircularProgress from '@mui/material/CircularProgress';
import Typography from '@mui/material/Typography';
import React from 'react';

export interface PageLoadingMessageProps {
    /** Mensaje principal (no se recorta; se muestra en columna bajo el spinner). */
    message: string;
    /** Opcional: segunda línea más breve. */
    subtitle?: string;
    size?: number;
    /** Clase o estilos extra del contenedor. */
    className?: string;
    minHeight?: number | string;
}

/**
 * Aviso de carga para páginas/secciones. Evita que el texto se corte (layout en columna,
 * texto con ancho máximo y salto de línea) y permite mensajes más claros y menos “sosos”.
 */
export const PageLoadingMessage: React.FC<PageLoadingMessageProps> = React.memo(({
    message,
    subtitle,
    size = 40,
    className,
    minHeight = 280
}) => {
    return (
        <Box
            className={className}
            sx={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                minHeight: typeof minHeight === 'number' ? `${minHeight}px` : minHeight,
                p: 3,
                gap: 2
            }}
        >
            <CircularProgress size={size} sx={{ flexShrink: 0 }} />
            <Box sx={{ textAlign: 'center', maxWidth: '100%', minWidth: 0 }}>
                <Typography
                    variant="body1"
                    color="text.secondary"
                    sx={{
                        fontWeight: 600,
                        whiteSpace: 'normal',
                        overflow: 'visible',
                        wordBreak: 'normal'
                    }}
                >
                    {message}
                </Typography>
                {subtitle && (
                    <Typography
                        variant="body2"
                        color="text.secondary"
                        sx={{
                            mt: 0.5,
                            whiteSpace: 'normal',
                            overflow: 'visible',
                            opacity: 0.9
                        }}
                    >
                        {subtitle}
                    </Typography>
                )}
            </Box>
        </Box>
    );
});

PageLoadingMessage.displayName = 'PageLoadingMessage';
