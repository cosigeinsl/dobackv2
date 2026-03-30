/**
 * Configuración de umbrales de examen (estilo autoescuela).
 * Config por defecto de la org y opcional por ruta.
 */
import React, { useCallback, useEffect, useState } from 'react';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import CircularProgress from '@mui/material/CircularProgress';
import FormControl from '@mui/material/FormControl';
import InputLabel from '@mui/material/InputLabel';
import MenuItem from '@mui/material/MenuItem';
import Select from '@mui/material/Select';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { toast } from 'react-hot-toast';
import { useTrainingAuth } from '../../../contexts/TrainingAuthContext';
import { TRAINING_ENDPOINTS, createTrainingAuthHeaders, API_CONFIG, trainingFetch } from '../../../config/api';
import { designTokens } from '../designTokens';
import { PageHeader } from '../components/PageHeader';

interface ExamConfig {
    maxStabilityLeve: number;
    maxStabilityModerada: number;
    maxStabilityGrave: number;
    maxSpeedLeveSeconds: number;
    maxSpeedModeradaSeconds: number;
    maxSpeedGraveSeconds: number;
}

interface Route {
    id: string;
    code: string;
    name: string;
}

export const AdminExamConfigPage: React.FC = () => {
    const { token } = useTrainingAuth();

    const [routes, setRoutes] = useState<Route[]>([]);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [selectedRouteId, setSelectedRouteId] = useState<string | null>(null);
    const [config, setConfig] = useState<ExamConfig>({
        maxStabilityLeve: 10,
        maxStabilityModerada: 3,
        maxStabilityGrave: 1,
        maxSpeedLeveSeconds: 60,
        maxSpeedModeradaSeconds: 30,
        maxSpeedGraveSeconds: 10,
    });

    const fetchConfig = useCallback(async () => {
        if (!token) return;
        setLoading(true);
        try {
            const url = selectedRouteId
                ? `${TRAINING_ENDPOINTS.ADMIN_EXAM_CONFIG}?routeId=${encodeURIComponent(selectedRouteId)}`
                : TRAINING_ENDPOINTS.ADMIN_EXAM_CONFIG;
            const res = await trainingFetch(url, { headers: createTrainingAuthHeaders(token), timeout: API_CONFIG.TIMEOUTS.REQUEST });
            if (res.ok) {
                const d = await res.json();
                setConfig({
                    maxStabilityLeve: d.maxStabilityLeve ?? 10,
                    maxStabilityModerada: d.maxStabilityModerada ?? 3,
                    maxStabilityGrave: d.maxStabilityGrave ?? 1,
                    maxSpeedLeveSeconds: d.maxSpeedLeveSeconds ?? 60,
                    maxSpeedModeradaSeconds: d.maxSpeedModeradaSeconds ?? 30,
                    maxSpeedGraveSeconds: d.maxSpeedGraveSeconds ?? 10,
                });
            }
        } catch {
            toast.error('Error al cargar config');
        } finally {
            setLoading(false);
        }
    }, [token, selectedRouteId]);

    const fetchRoutes = useCallback(async () => {
        if (!token) return;
        try {
            const res = await trainingFetch(TRAINING_ENDPOINTS.ADMIN_ROUTES, { headers: createTrainingAuthHeaders(token), timeout: API_CONFIG.TIMEOUTS.REQUEST });
            if (res.ok) {
                const d = await res.json();
                setRoutes((d.routes || []).map((r: { id: string; code: string; name: string }) => ({ id: r.id, code: r.code, name: r.name })));
            }
        } catch {
            setRoutes([]);
        }
    }, [token]);

    useEffect(() => {
        let cancelled = false;
        fetchRoutes().then(() => {
            if (cancelled) return;
        });
        return () => { cancelled = true; };
    }, [fetchRoutes]);

    useEffect(() => {
        let cancelled = false;
        fetchConfig().then(() => {
            if (cancelled) return;
        });
        return () => { cancelled = true; };
    }, [fetchConfig]);

    const handleSave = useCallback(async () => {
        if (!token) return;
        setSaving(true);
        try {
            const res = await trainingFetch(TRAINING_ENDPOINTS.ADMIN_EXAM_CONFIG, {
                method: 'PUT',
                headers: { ...createTrainingAuthHeaders(token), 'Content-Type': 'application/json' },
                timeout: API_CONFIG.TIMEOUTS.REQUEST,
                body: JSON.stringify({
                    trainingRouteId: selectedRouteId,
                    ...config,
                }),
            });
            if (res.ok) {
                toast.success('Configuración guardada');
            } else {
                const d = await res.json();
                toast.error(d.error || 'Error al guardar');
            }
        } catch {
            toast.error('Error de conexión');
        } finally {
            setSaving(false);
        }
    }, [token, selectedRouteId, config]);

    if (loading && routes.length === 0) {
        return (
            <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}>
                <CircularProgress sx={{ color: '#0d47a1' }} />
            </Box>
        );
    }

    return (
        <Box sx={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0, overflow: 'hidden', width: '100%' }}>
            <PageHeader title="Config. examen" backTo="/training/instructor/students" hideBack />
            <Box className="training-body-full" sx={{ flex: 1, minHeight: 0, overflow: 'auto', p: 2 }}>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                Umbrales por defecto (organización) o por ruta. Si se superan, la sesión se califica SUSPENSO.
            </Typography>

            <FormControl size="small" fullWidth sx={{ mb: 2 }}>
                <InputLabel>Ámbito</InputLabel>
                <Select
                    value={selectedRouteId ?? ''}
                    onChange={(e) => setSelectedRouteId(e.target.value || null)}
                    label="Ámbito"
                >
                    <MenuItem value="">Por defecto (organización)</MenuItem>
                    {routes.map((r) => (
                        <MenuItem key={r.id} value={r.id}>
                            {r.code} — {r.name}
                        </MenuItem>
                    ))}
                </Select>
            </FormControl>

            <Card variant="outlined" sx={{ mb: 2, ...designTokens.contentCard }}>
                <CardContent>
                    <Typography variant="subtitle2" sx={{ mb: 1.5 }}>
                        Estabilidad (máx. eventos por severidad)
                    </Typography>
                    <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap', mb: 2 }}>
                        <TextField
                            size="small"
                            type="number"
                            label="Leve"
                            value={config.maxStabilityLeve}
                            onChange={(e) => setConfig((c) => ({ ...c, maxStabilityLeve: parseInt(e.target.value, 10) || 0 }))}
                            inputProps={{ min: 0 }}
                            sx={{ width: 80 }}
                        />
                        <TextField
                            size="small"
                            type="number"
                            label="Moderada"
                            value={config.maxStabilityModerada}
                            onChange={(e) => setConfig((c) => ({ ...c, maxStabilityModerada: parseInt(e.target.value, 10) || 0 }))}
                            inputProps={{ min: 0 }}
                            sx={{ width: 80 }}
                        />
                        <TextField
                            size="small"
                            type="number"
                            label="Grave"
                            value={config.maxStabilityGrave}
                            onChange={(e) => setConfig((c) => ({ ...c, maxStabilityGrave: parseInt(e.target.value, 10) || 0 }))}
                            inputProps={{ min: 0 }}
                            sx={{ width: 80 }}
                        />
                    </Box>
                    <Typography variant="subtitle2" sx={{ mb: 1.5 }}>
                        Velocidad (máx. segundos con exceso por severidad)
                    </Typography>
                    <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap' }}>
                        <TextField
                            size="small"
                            type="number"
                            label="Leve (0–10 km/h)"
                            value={config.maxSpeedLeveSeconds}
                            onChange={(e) => setConfig((c) => ({ ...c, maxSpeedLeveSeconds: parseInt(e.target.value, 10) || 0 }))}
                            inputProps={{ min: 0 }}
                            sx={{ width: 100 }}
                        />
                        <TextField
                            size="small"
                            type="number"
                            label="Moderada (10–20 km/h)"
                            value={config.maxSpeedModeradaSeconds}
                            onChange={(e) => setConfig((c) => ({ ...c, maxSpeedModeradaSeconds: parseInt(e.target.value, 10) || 0 }))}
                            inputProps={{ min: 0 }}
                            sx={{ width: 120 }}
                        />
                        <TextField
                            size="small"
                            type="number"
                            label="Grave (>20 km/h)"
                            value={config.maxSpeedGraveSeconds}
                            onChange={(e) => setConfig((c) => ({ ...c, maxSpeedGraveSeconds: parseInt(e.target.value, 10) || 0 }))}
                            inputProps={{ min: 0 }}
                            sx={{ width: 100 }}
                        />
                    </Box>
                </CardContent>
            </Card>

            <Button variant="contained" onClick={handleSave} disabled={saving} sx={{ ...designTokens.btnPrimary, fontWeight: 600 }}>
                {saving ? 'Guardando...' : 'Guardar'}
            </Button>
            </Box>
        </Box>
    );
};
