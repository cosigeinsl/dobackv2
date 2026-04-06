import Box from '@mui/material/Box';
import Container from '@mui/material/Container';
import Typography from '@mui/material/Typography';
import useMediaQuery from '@mui/material/useMediaQuery';
import { useTheme } from '@mui/material/styles';
import React from 'react';

const IngestionStatusPage: React.FC = () => {
    const theme = useTheme();
    const isMobile = useMediaQuery(theme.breakpoints.down('sm'));
    
    return (
        <Container maxWidth="xl" sx={{ mt: isMobile ? 2 : 4, mb: isMobile ? 2 : 4, px: isMobile ? 1 : 3 }}>
            <Box sx={{ mb: isMobile ? 2 : 4 }}>
                <Typography variant={isMobile ? "h5" : "h4"} fontWeight="bold" sx={{ color: 'primary.main', mb: 2 }}>
                    Estado del Sistema Original de Ingestion
                </Typography>
                <Typography variant="body1" color="text.secondary">
                    Vista de estado del sistema de ingestion que funcionaba correctamente.
                </Typography>
            </Box>

            <Box sx={{ p: isMobile ? 2 : 4, textAlign: 'center', bgcolor: 'grey.50', borderRadius: 2 }}>
                <Typography variant={isMobile ? "body1" : "h6"} color="text.secondary">
                    Estado del sistema de ingestion original
                </Typography>
                <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
                    Esta vista muestra el estado de archivos y sesiones del sistema original.
                </Typography>
            </Box>
        </Container>
    );
};

export default IngestionStatusPage;