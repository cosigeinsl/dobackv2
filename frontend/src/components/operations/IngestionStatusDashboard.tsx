import Box from '@mui/material/Box';
import Container from '@mui/material/Container';
import Typography from '@mui/material/Typography';
import React from 'react';

interface Props {
    organizationId: string;
}

export const IngestionStatusDashboard: React.FC<Props> = ({ organizationId }) => {
    return (
        <Container maxWidth="xl" sx={{ mt: 4, mb: 4 }}>
            <Box sx={{ mb: 4 }}>
                <Typography variant="h4" fontWeight="bold" sx={{ color: 'primary.main', mb: 2 }}>
                    Estado de Ingestion (Sistema Original)
                </Typography>
                <Typography variant="body1" color="text.secondary">
                    Dashboard del sistema de ingestion original. Organization ID: {organizationId}
                </Typography>
            </Box>

            <Box sx={{ p: 4, textAlign: 'center', bgcolor: 'grey.50', borderRadius: 2 }}>
                <Typography variant="h6" color="text.secondary">
                    Vista del estado del sistema original
                </Typography>
                <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
                    Esta vista muestra datos del sistema de ingestion sin automatización.
                </Typography>
            </Box>
        </Container>
    );
};

export default IngestionStatusDashboard;