import BusinessIcon from '@mui/icons-material/Business';
import CalendarIcon from '@mui/icons-material/CalendarToday';
import RefreshIcon from '@mui/icons-material/Refresh';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import FormControl from '@mui/material/FormControl';
import InputLabel from '@mui/material/InputLabel';
import MenuItem from '@mui/material/MenuItem';
import Select from '@mui/material/Select';
import TextField from '@mui/material/TextField';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import React from 'react';
import TimelineIcon from '@mui/icons-material/Timeline';
import type { OrgOption } from './Ingestion.types';

interface IngestionHeaderProps {
    selectedOrgId: string | null;
    selectedOrgName: string;
    organizations: OrgOption[];
    selectedDate: string;
    userRole: string | undefined;
    userOrgName: string | undefined;
    loading: boolean;
    autoFindData: boolean;
    onOrgChange: (orgId: string) => void;
    onDateChange: (date: string) => void;
    onRefresh: () => void;
    onFindData: () => void;
}

export const IngestionHeader: React.FC<IngestionHeaderProps> = ({
    selectedOrgId,
    selectedOrgName,
    organizations,
    selectedDate,
    userRole,
    userOrgName,
    loading,
    autoFindData,
    onOrgChange,
    onDateChange,
    onRefresh,
    onFindData,
}) => {
    const ALL_ORGS = '__ALL_ORGS__';
    const isAdmin = userRole === 'ADMIN';

    return (
        <Box sx={{ mb: 2 }}>
            <Box sx={{ display: 'flex', alignItems: 'center', mb: 1 }}>
                <TimelineIcon sx={{ fontSize: 32, color: 'primary.main', mr: 1.5 }} />
                <Box>
                    <Typography variant="h5" fontWeight="bold" sx={{ color: 'primary.main', mb: 0.5 }}>
                        Panel Completo de Ingesta
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                        Resumen diario de subidas y gestión completa de ingesta automática
                    </Typography>
                </Box>
            </Box>

            <Alert
                severity="info"
                icon={<BusinessIcon />}
                sx={{
                    mb: 2,
                    py: 1,
                    '& .MuiAlert-message': { width: '100%' }
                }}
            >
                <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 2 }}>
                    <Typography variant="subtitle1" fontWeight="600">
                        Viendo datos de: <strong>{selectedOrgName || userOrgName || 'Seleccionar organización'}</strong>
                    </Typography>
                    {isAdmin && organizations.length > 0 && (
                        <FormControl size="small" sx={{ minWidth: 260 }}>
                            <InputLabel id="ingestion-org-select-label">Cambiar organización</InputLabel>
                            <Select
                                labelId="ingestion-org-select-label"
                                value={selectedOrgId || ''}
                                label="Cambiar organización"
                                onChange={(e) => onOrgChange(e.target.value)}
                            >
                                <MenuItem value={ALL_ORGS}>
                                    Todas las organizaciones
                                </MenuItem>
                                {organizations.map((org) => (
                                    <MenuItem key={org.id} value={org.id}>
                                        {org.name}
                                    </MenuItem>
                                ))}
                            </Select>
                        </FormControl>
                    )}
                </Box>
            </Alert>

            <Box sx={{ bgcolor: 'background.paper', borderRadius: 1, p: 1.5, mb: 2 }}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                    <CalendarIcon />
                    <TextField
                        label="Fecha del resumen diario"
                        type="date"
                        value={selectedDate}
                        onChange={(e) => onDateChange(e.target.value)}
                        InputLabelProps={{ shrink: true }}
                        sx={{ minWidth: 200 }}
                    />
                    <Button
                        variant="outlined"
                        startIcon={<RefreshIcon />}
                        onClick={onRefresh}
                        disabled={loading}
                    >
                        Actualizar
                    </Button>
                    <Button
                        variant="contained"
                        color="secondary"
                        onClick={onFindData}
                        disabled={loading}
                    >
                        Encontrar Datos
                    </Button>
                </Box>
            </Box>
        </Box>
    );
};
