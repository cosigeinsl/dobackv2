/**
 * AdminTestPage - Página de prueba para desarrolladores
 * Área de experimentación y validación rápida.
 */
import ScienceIcon from '@mui/icons-material/Science';
import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Container from '@mui/material/Container';
import Paper from '@mui/material/Paper';
import Typography from '@mui/material/Typography';
import React from 'react';

const AdminTestPage: React.FC = () => {
    return (
        <Container maxWidth="md" sx={{ py: 4 }}>
            <Card
                elevation={2}
                sx={{
                    background: 'linear-gradient(135deg, #1e3a8a 0%, #3b82f6 100%)',
                    color: 'white',
                    borderRadius: 2,
                }}
            >
                <CardContent sx={{ p: 4, textAlign: 'center' }}>
                    <ScienceIcon sx={{ fontSize: 64, mb: 2, opacity: 0.9 }} />
                    <Typography variant="h4" component="h1" gutterBottom fontWeight="bold">
                        Hola mundo
                    </Typography>
                    <Typography variant="body1" sx={{ opacity: 0.95 }}>
                        Página de test — área de experimentación para desarrolladores.test vpn2 vpn3 vpn4
                    </Typography>
                </CardContent>
            </Card>
            <Paper sx={{ mt: 3, p: 3 }}>
                <Typography variant="body2" color="text.secondary">
                    Esta página está disponible para pruebas rápidas, validaciones de UI o pruebas de integración.
                </Typography>
            </Paper>
        </Container>
    );
};

export default AdminTestPage;
