/**
 * AlertsPage - Página de Alertas
 * Accesible por ADMIN y MANAGER desde /alerts
 */

import Box from '@mui/material/Box';
import Container from '@mui/material/Container';
import Typography from '@mui/material/Typography';
import useMediaQuery from '@mui/material/useMediaQuery';
import { useTheme } from '@mui/material/styles';
import React from 'react';
import AlertSystemManager from '../components/alerts/AlertSystemManager';
import FilteredPageWrapper from '../components/filters/FilteredPageWrapper';

const AlertsPage: React.FC = () => {
    const theme = useTheme();
    const isMobile = useMediaQuery(theme.breakpoints.down('sm'));
    
    return (
        <FilteredPageWrapper>
            <Container maxWidth="xl">
                <Box sx={{ py: isMobile ? 2 : 3 }}>
                    <Typography variant={isMobile ? "h5" : "h4"} gutterBottom>
                        🚨 Sistema de Alertas
                    </Typography>
                    <Typography variant="body1" color="textSecondary" sx={{ mb: isMobile ? 2 : 3 }}>
                        Gestión de alertas de archivos faltantes
                    </Typography>

                    <AlertSystemManager />
                </Box>
            </Container>
        </FilteredPageWrapper>
    );
};

export default AlertsPage;

