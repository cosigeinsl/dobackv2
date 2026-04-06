import { logger } from '@/utils/logger';
import EmailIcon from '@mui/icons-material/Email';
import Box from '@mui/material/Box';
import Container from '@mui/material/Container';
import Typography from '@mui/material/Typography';
import useMediaQuery from '@mui/material/useMediaQuery';
import { useTheme } from '@mui/material/styles';
import React from 'react';
import AutomatedReportsManagement from '../components/admin/AutomatedReportsManagement';

/**
 * Página de Reportes Ejecutivos Automatizados
 *
 * Esta página permite a los administradores configurar y gestionar
 * el envío automático de reportes ejecutivos por email.
 *
 * Accesible desde el menú de usuario → "Reportes Automatizados"
 */
const AutomatedReportsPage: React.FC = () => {
    const theme = useTheme();
    const isMobile = useMediaQuery(theme.breakpoints.down('sm'));
    
    // Logs de debug solo en desarrollo
    if (process.env.NODE_ENV === 'development') {
        logger.info('🚀 AutomatedReportsPage se está renderizando');
        logger.info('📍 Ubicación actual:', window.location.href);
        logger.info('🔗 Ruta actual:', window.location.pathname);
    }

    return (
        <Container maxWidth="xl" sx={{ py: 3 }}>
            {/* Debug Info */}
            <Box sx={{ mb: 2, p: 2, bgcolor: 'info.main', color: 'white', borderRadius: 1 }}>
                <Typography variant="body2">
                    🔍 DEBUG: AutomatedReportsPage se ha cargado correctamente
                </Typography>
            </Box>

            {/* Header */}
            <Box sx={{ mb: 4 }}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, mb: 2 }}>
                    <EmailIcon sx={{ fontSize: 32, color: 'primary.main' }} />
                    <Typography variant="h4" component="h1" sx={{ fontWeight: 'bold' }}>
                        Reportes Ejecutivos Automatizados
                    </Typography>
                </Box>

                <Typography variant="body1" color="text.secondary" sx={{ maxWidth: 600 }}>
                    Configure el envío automático de reportes ejecutivos semanales o mensuales
                    a los stakeholders de su organización. Los reportes incluyen análisis de KPIs,
                    estabilidad, actividad y recomendaciones automáticas.
                </Typography>

                <Box sx={{ mt: 2, p: 2, bgcolor: 'info.main', color: 'white', borderRadius: 1 }}>
                    <Typography variant="body2" sx={{ fontWeight: 'bold', mb: 1 }}>
                        🚀 Sistema Automático Activo
                    </Typography>
                    <Typography variant="body2">
                        Una vez configurado, el sistema enviará reportes automáticamente sin intervención manual.
                        Use &quot;Probar Automático&quot; para verificar que funciona correctamente con su configuración actual.
                    </Typography>
                </Box>
            </Box>

            {/* Componente principal */}
            <AutomatedReportsManagement />
        </Container>
    );
};

export default AutomatedReportsPage;