import Box from '@mui/material/Box';
import Container from '@mui/material/Container';
import Typography from '@mui/material/Typography';
import React from 'react';

interface Props {
    organizationId: string;
}

const SingleSessionUpload: React.FC<Props> = ({ organizationId }) => {
    return (
        <Container maxWidth="xl" sx={{ mt: 4, mb: 4 }}>
            <Box sx={{ mb: 4 }}>
                <Typography variant="h4" fontWeight="bold" sx={{ color: 'primary.main', mb: 2 }}>
                    Subida Manual de Archivos (Sistema Original)
                </Typography>
                <Typography variant="body1" color="text.secondary">
                    Componente de subida manual del sistema original. Organization ID: {organizationId}
                </Typography>
            </Box>

            <Box sx={{ p: 4, textAlign: 'center', bgcolor: 'grey.50', borderRadius: 2 }}>
                <Typography variant="h6" color="text.secondary">
                    Subida manual de archivos
                </Typography>
                <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
                    Esta vista permite subir archivos manualmente según el sistema original.
                </Typography>
            </Box>
        </Container>
    );
};

export { SingleSessionUpload };
