/**
 * EditCaseStudyModal - Modal para editar un caso de estudio existente
 *
 * Permite editar título, descripción, tipo, puntuación y etiquetas.
 * Usa PUT /api/case-studies/:id. Mismo estilo que SaveCaseStudyModal (system.md).
 *
 * @version 1.0
 * @date 2026-02-08
 */

import CheckIcon from '@mui/icons-material/CheckCircle';
import CloseIcon from '@mui/icons-material/Close';
import EditIcon from '@mui/icons-material/Edit';
import ErrorIcon from '@mui/icons-material/Error';
import WarningIcon from '@mui/icons-material/Warning';
import Alert from '@mui/material/Alert';
import Autocomplete from '@mui/material/Autocomplete';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import CircularProgress from '@mui/material/CircularProgress';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import FormControl from '@mui/material/FormControl';
import InputLabel from '@mui/material/InputLabel';
import MenuItem from '@mui/material/MenuItem';
import Select from '@mui/material/Select';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { isAxiosError } from 'axios';
import React, { useEffect, useState } from 'react';
import { apiService } from '../../services/api';
import { logger } from '../../utils/logger';

const TOKENS = {
    headerBg: '#1e3a8a',
    surface: '#ffffff',
    border: '#f1f5f9',
    spacing: 2
} as const;

const typeOptions = [
    { value: 'buena-practica' as const, label: 'Buena Práctica', icon: <CheckIcon />, color: '#22c55e' },
    { value: 'error-comun' as const, label: 'Error Común', icon: <WarningIcon />, color: '#f59e0b' },
    { value: 'caso-critico' as const, label: 'Caso Crítico', icon: <ErrorIcon />, color: '#ef4444' }
];

const commonTags = [
    'respuesta-rapida', 'estabilidad', 'conduccion-ejemplar', 'exceso-velocidad', 'frenada-brusca',
    'curva-peligrosa', 'nocturno', 'lluvia', 'nieve', 'trafico-denso', 'emergencia-real', 'practica',
    'critico', 'mejora-necesaria', 'visibilidad-reducida', 'zona-urbana', 'zona-rural', 'autopista'
];

export interface CaseStudyForEdit {
    id: string;
    title: string;
    description?: string;
    type: 'buena-practica' | 'error-comun' | 'caso-critico';
    tags: string[];
    score?: number;
    vehicleName?: string;
    vehicleId?: string;
    sessionDate?: string;
}

type CaseStudyType = CaseStudyForEdit['type'];

function isCaseStudyType(v: string): v is CaseStudyType {
    return v === 'buena-practica' || v === 'error-comun' || v === 'caso-critico';
}

interface EditCaseStudyModalProps {
    open: boolean;
    onClose: () => void;
    caseData: CaseStudyForEdit | null;
    onSuccess?: () => void;
}

export const EditCaseStudyModal: React.FC<EditCaseStudyModalProps> = ({
    open,
    onClose,
    caseData,
    onSuccess
}) => {
    const [title, setTitle] = useState('');
    const [description, setDescription] = useState('');
    const [type, setType] = useState<CaseStudyType>('buena-practica');
    const [tags, setTags] = useState<string[]>([]);
    const [score, setScore] = useState<number>(75);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        if (caseData) {
            setTitle(caseData.title);
            setDescription(caseData.description ?? '');
            setType(caseData.type);
            setTags(caseData.tags ?? []);
            setScore(caseData.score ?? 75);
            setError(null);
        }
    }, [caseData]);

    const handleSave = async () => {
        if (!caseData) return;
        if (!title.trim()) {
            setError('El título es obligatorio');
            return;
        }

        setSaving(true);
        setError(null);
        try {
            const payload = {
                title: title.trim(),
                description: description || undefined,
                type,
                tags,
                score
            };
            logger.info('💾 Actualizando caso de estudio:', { id: caseData.id, ...payload });
            const response = await apiService.put(`/api/case-studies/${caseData.id}`, payload);

            if (response.success) {
                logger.info('✅ Caso actualizado:', response.data);
                onSuccess?.();
                onClose();
            } else {
                throw new Error(response.error || 'Error desconocido');
            }
        } catch (err: unknown) {
            logger.error('❌ Error actualizando caso:', err);
            let errorMessage = err instanceof Error ? err.message : 'Error al actualizar el caso';
            if (isAxiosError(err)) {
                const d = err.response?.data as { error?: string; details?: string } | undefined;
                if (d?.error) errorMessage = d.error;
                else if (d?.details) errorMessage = d.details;
            }
            setError(errorMessage);
        } finally {
            setSaving(false);
        }
    };

    const selectedTypeConfig = typeOptions.find(t => t.value === type);

    if (!caseData) return null;

    return (
        <Dialog
            open={open}
            onClose={onClose}
            maxWidth="md"
            fullWidth
            PaperProps={{
                sx: {
                    borderRadius: 0,
                    boxShadow: '0 4px 20px rgba(0,0,0,0.08)',
                    border: `1px solid ${TOKENS.border}`,
                    overflow: 'hidden'
                }
            }}
        >
            <DialogTitle
                sx={{
                    bgcolor: TOKENS.headerBg,
                    color: '#ffffff',
                    py: 1.5,
                    px: 3,
                    display: 'flex',
                    alignItems: 'center',
                    gap: 1.5,
                    fontSize: '0.9375rem',
                    fontWeight: 600,
                    textTransform: 'uppercase',
                    letterSpacing: '0.05em'
                }}
            >
                <EditIcon sx={{ fontSize: '1.25rem', color: '#ffffff', opacity: 0.95 }} />
                <span style={{ color: '#ffffff' }}>Editar caso de estudio</span>
            </DialogTitle>

            <DialogContent sx={{ mt: 0, p: 3, bgcolor: '#f8fafc', '&:first-of-type': { paddingTop: 3 } }}>
                {/* Info de sesión (solo lectura) */}
                <Box
                    sx={{
                        mb: 3,
                        p: 2,
                        borderRadius: 0,
                        border: `1px solid ${TOKENS.border}`,
                        borderLeft: `3px solid ${TOKENS.headerBg}`,
                        bgcolor: TOKENS.surface,
                        boxShadow: '0 1px 3px rgba(0,0,0,0.06)'
                    }}
                >
                    <Typography variant="caption" sx={{ fontWeight: 600, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.04em', display: 'block', mb: 1 }}>
                        Caso
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                        {caseData.vehicleName || caseData.vehicleId}
                        {caseData.sessionDate && ` · ${new Date(caseData.sessionDate).toLocaleDateString('es-ES')}`}
                    </Typography>
                </Box>

                {error && (
                    <Alert severity="error" onClose={() => setError(null)} sx={{ mb: TOKENS.spacing, borderRadius: 0, border: '1px solid #fecaca', bgcolor: '#fef2f2' }}>
                        {error}
                    </Alert>
                )}

                <TextField
                    label="Título del caso *"
                    fullWidth
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Ej: Intervención modelo en accidente de tráfico"
                    sx={{
                        mb: TOKENS.spacing,
                        '& .MuiOutlinedInput-root': {
                            bgcolor: TOKENS.surface,
                            borderRadius: 0,
                            '& fieldset': { borderColor: TOKENS.border },
                            '&:hover fieldset': { borderColor: '#cbd5e1' },
                            '&.Mui-focused fieldset': { borderColor: TOKENS.headerBg, borderWidth: 1 }
                        },
                        '& .MuiFormHelperText-root': { color: '#64748b' }
                    }}
                    inputProps={{ maxLength: 200 }}
                    helperText={`${title.length}/200 caracteres`}
                />

                <TextField
                    label="Descripción"
                    fullWidth
                    multiline
                    rows={4}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Describe qué hace especial esta sesión..."
                    sx={{
                        mb: TOKENS.spacing,
                        '& .MuiOutlinedInput-root': {
                            bgcolor: TOKENS.surface,
                            borderRadius: 0,
                            '& fieldset': { borderColor: TOKENS.border },
                            '&:hover fieldset': { borderColor: '#cbd5e1' },
                            '&.Mui-focused fieldset': { borderColor: TOKENS.headerBg, borderWidth: 1 }
                        },
                        '& .MuiFormHelperText-root': { color: '#64748b' }
                    }}
                    inputProps={{ maxLength: 500 }}
                    helperText={`${description.length}/500 caracteres`}
                />

                <FormControl
                    fullWidth
                    sx={{
                        mb: TOKENS.spacing,
                        '& .MuiOutlinedInput-root': {
                            bgcolor: TOKENS.surface,
                            borderRadius: 0,
                            '& fieldset': { borderColor: TOKENS.border },
                            '&:hover fieldset': { borderColor: '#cbd5e1' },
                            '&.Mui-focused fieldset': { borderColor: TOKENS.headerBg, borderWidth: 1 }
                        }
                    }}
                >
                    <InputLabel>Tipo de caso *</InputLabel>
                    <Select
                        value={type}
                        onChange={(e) => {
                            const v = e.target.value;
                            if (isCaseStudyType(v)) setType(v);
                        }}
                        label="Tipo de caso *"
                    >
                        {typeOptions.map((option) => (
                            <MenuItem key={option.value} value={option.value}>
                                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                                    <Box sx={{ color: option.color, display: 'flex' }}>{option.icon}</Box>
                                    {option.label}
                                </Box>
                            </MenuItem>
                        ))}
                    </Select>
                </FormControl>

                <Box sx={{ mb: 3 }}>
                    <Typography variant="caption" sx={{ fontWeight: 600, color: '#64748b', display: 'block', mb: 1 }}>
                        Puntuación (0-100)
                    </Typography>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                        <TextField
                            type="number"
                            value={score}
                            onChange={(e) => {
                                const val = parseInt(e.target.value, 10);
                                if (!isNaN(val) && val >= 0 && val <= 100) setScore(val);
                            }}
                            inputProps={{ min: 0, max: 100 }}
                            size="small"
                            sx={{
                                width: 100,
                                '& .MuiOutlinedInput-root': { bgcolor: TOKENS.surface, borderRadius: 0, '& fieldset': { borderColor: TOKENS.border } }
                            }}
                        />
                        <Chip label={`${score} pts`} size="small" sx={{ bgcolor: selectedTypeConfig?.color, color: 'white', fontWeight: 600, borderRadius: 0 }} />
                    </Box>
                </Box>

                <Box sx={{ mb: 0 }}>
                    <Typography variant="caption" sx={{ fontWeight: 600, color: '#64748b', display: 'block', mb: 1 }}>
                        Etiquetas
                    </Typography>
                    <Autocomplete
                        multiple
                        freeSolo
                        options={commonTags}
                        value={tags}
                        onChange={(_, newValue) => setTags(newValue)}
                        renderTags={(value, getTagProps) =>
                            value.map((option, index) => {
                                const { key, ...tagProps } = getTagProps({ index });
                                return <Chip key={key ?? `tag-${index}`} {...tagProps} label={option} size="small" sx={{ borderRadius: 0, border: `1px solid ${TOKENS.border}` }} />;
                            })
                        }
                        renderInput={(params) => (
                            <TextField
                                {...params}
                                placeholder="Añade etiquetas..."
                                size="small"
                                sx={{
                                    '& .MuiOutlinedInput-root': {
                                        bgcolor: TOKENS.surface,
                                        borderRadius: 0,
                                        '& fieldset': { borderColor: TOKENS.border },
                                        '&:hover fieldset': { borderColor: '#cbd5e1' }
                                    }
                                }}
                            />
                        )}
                    />
                </Box>
            </DialogContent>

            <DialogActions sx={{ px: 3, py: 2, gap: 1.5, borderTop: `1px solid ${TOKENS.border}`, bgcolor: TOKENS.surface }}>
                <Button
                    onClick={onClose}
                    disabled={saving}
                    startIcon={<CloseIcon />}
                    variant="outlined"
                    sx={{ borderColor: TOKENS.border, color: '#475569', '&:hover': { borderColor: '#cbd5e1', bgcolor: '#f8fafc' }, '&:disabled': { opacity: 0.6 } }}
                >
                    Cancelar
                </Button>
                <Button
                    onClick={handleSave}
                    variant="contained"
                    disabled={saving || !title.trim()}
                    startIcon={saving ? <CircularProgress size={18} color="inherit" /> : <EditIcon sx={{ fontSize: '1.1rem' }} />}
                    sx={{
                        bgcolor: selectedTypeConfig?.color ?? TOKENS.headerBg,
                        color: 'white',
                        boxShadow: 'none',
                        '&:hover': { boxShadow: 'none', filter: 'brightness(0.92)' },
                        '&:disabled': { opacity: 0.7 }
                    }}
                >
                    {saving ? 'Guardando...' : 'Guardar cambios'}
                </Button>
            </DialogActions>
        </Dialog>
    );
};

export default EditCaseStudyModal;
