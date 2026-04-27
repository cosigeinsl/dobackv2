/**
 * AdminIdeasPage - Nuevas características en desarrollo
 * Listado de ideas y funcionalidades que se están implementando.
 */
import LightbulbIcon from '@mui/icons-material/Lightbulb';
import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Chip from '@mui/material/Chip';
import Container from '@mui/material/Container';
import List from '@mui/material/List';
import ListItem from '@mui/material/ListItem';
import ListItemIcon from '@mui/material/ListItemIcon';
import ListItemText from '@mui/material/ListItemText';
import Typography from '@mui/material/Typography';
import { useTheme } from '@mui/material/styles';
import useMediaQuery from '@mui/material/useMediaQuery';
import React from 'react';

interface IdeaItem {
    id: string;
    title: string;
    description: string;
    status: 'en-progreso' | 'planificado' | 'completado';
}

const IDEAS_INICIALES: IdeaItem[] = [
    {
        id: '1',
        title: 'Ingesta automática',
        description: 'Procesamiento automático de archivos desde FTP o carpetas monitoreadas.',
        status: 'en-progreso',
    },
    {
        id: '2',
        title: 'Página de test',
        description: 'Área de experimentación para desarrolladores.',
        status: 'completado',
    },
    {
        id: '3',
        title: 'Página de ideas',
        description: 'Centralizar el roadmap y características en desarrollo.',
        status: 'completado',
    },
];

const AdminIdeasPage: React.FC = () => {
    const theme = useTheme();
    const isMobile = useMediaQuery(theme.breakpoints.down('sm'));
    
    const getStatusLabel = (status: IdeaItem['status']) => {
        switch (status) {
            case 'en-progreso':
                return 'En progreso';
            case 'planificado':
                return 'Planificado';
            case 'completado':
                return 'Completado';
            default:
                return status;
        }
    };

    const getStatusColor = (status: IdeaItem['status']) => {
        switch (status) {
            case 'en-progreso':
                return 'primary';
            case 'planificado':
                return 'default';
            case 'completado':
                return 'success';
            default:
                return 'default';
        }
    };

    return (
        <Container maxWidth="md" sx={{ py: 4 }}>
            <Card elevation={2} sx={{ mb: 3 }}>
                <CardContent sx={{ p: 3 }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
                        <LightbulbIcon color="primary" sx={{ fontSize: 32 }} />
                        <Typography variant="h5" component="h1" fontWeight="bold">
                            Ideas
                        </Typography>
                    </Box>
                    <Typography variant="body2" color="text.secondary">
                        Nuevas características y mejoras que estamos implementando en DobackSoft.
                    </Typography>
                </CardContent>
            </Card>

            <List sx={{ width: '100%' }}>
                {IDEAS_INICIALES.map((idea) => (
                    <ListItem
                        key={idea.id}
                        component={Card}
                        sx={{
                            mb: 2,
                            borderRadius: 2,
                            boxShadow: 1,
                        }}
                    >
                        <ListItemIcon sx={{ minWidth: 40 }}>
                            <LightbulbIcon color="action" />
                        </ListItemIcon>
                        <ListItemText
                            primary={
                                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                                    <Typography variant="subtitle1" fontWeight="600">
                                        {idea.title}
                                    </Typography>
                                    <Chip
                                        label={getStatusLabel(idea.status)}
                                        color={getStatusColor(idea.status)}
                                        size="small"
                                        variant="outlined"
                                    />
                                </Box>
                            }
                            secondary={idea.description}
                        />
                    </ListItem>
                ))}
            </List>
        </Container>
    );
};

export default AdminIdeasPage;
