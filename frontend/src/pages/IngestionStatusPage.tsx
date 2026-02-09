import Box from '@mui/material/Box';
import Container from '@mui/material/Container';
import Typography from '@mui/material/Typography';
import React from 'react';

const IngestionStatusPage: React.FC = () => {
    return (
        <Container maxWidth="xl" sx={{ mt: 4, mb: 4 }}>
            <Box sx={{ mb: 4 }}>
                <Typography variant="h4" fontWeight="bold" sx={{ color: 'primary.main', mb: 2 }}>
                    Estado del Sistema Original de Ingestion
                </Typography>
                <Typography variant="body1" color="text.secondary">
                    Vista de estado del sistema de ingestion que funcionaba correctamente.
                </Typography>
            </Box>

            <Box sx={{ p: 4, textAlign: 'center', bgcolor: 'grey.50', borderRadius: 2 }}>
                <Typography variant="h6" color="text.secondary">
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