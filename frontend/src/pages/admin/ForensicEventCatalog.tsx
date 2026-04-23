/**
 * Forensic Event Catalog — ficha técnica navegable de TODOS los tipos de evento.
 *
 * Consume `GET /api/admin/forensics/event-catalog`: el backend compila en vivo
 * los umbrales desde `config/thresholds.ts` y la taxonomía desde
 * `utils/eventTypeCanonicalizer.ts`, así que lo que se ve acá siempre refleja
 * el código real (fuente única de verdad).
 */

import React, { useCallback, useEffect, useState } from 'react';
import Accordion from '@mui/material/Accordion';
import AccordionDetails from '@mui/material/AccordionDetails';
import AccordionSummary from '@mui/material/AccordionSummary';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import CircularProgress from '@mui/material/CircularProgress';
import Divider from '@mui/material/Divider';
import Paper from '@mui/material/Paper';
import Stack from '@mui/material/Stack';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import RefreshIcon from '@mui/icons-material/Refresh';
import { apiService } from '../../services/api';
import { FORENSICS_ENDPOINTS } from '../../config/api';
import { logger } from '../../utils/logger';

interface DetectionRule {
    type: string;
    label: string;
    condition: string;
    variables: string[];
    description: string;
    source: string;
}

interface EnumDefinition {
    name: string;
    values: string[];
    description: string;
    source: string;
}

interface SeverityBand {
    label: 'GRAVE' | 'MODERADA' | 'LEVE';
    condition: string;
    meaning: string;
}

interface ThresholdEntry {
    key: string;
    value: number | string;
    unit: string;
    description: string;
}

interface ThresholdGroup {
    title: string;
    source: string;
    entries: ThresholdEntry[];
}

interface AntiNoiseFilter {
    name: string;
    description: string;
    source: string;
}

interface LogicalInconsistency {
    id: string;
    title: string;
    explanation: string;
    triggeringTypes: string[][];
    reference: string;
}

interface EventCatalog {
    generatedAt: string;
    enums: EnumDefinition[];
    severity: {
        bands: SeverityBand[];
        sustainedSamplesRequired: number;
        note: string;
    };
    detectionRules: DetectionRule[];
    canonicalTypes: {
        types: Array<{ type: string; label: string; severity: number }>;
        families: Array<{ family: string; types: string[] }>;
        contradictions: Array<{ types: string[]; reason: string }>;
        source: string;
    };
    thresholds: ThresholdGroup[];
    antiNoiseFilters: AntiNoiseFilter[];
    inconsistencies: LogicalInconsistency[];
}

const severityColor = (label: SeverityBand['label']): 'error' | 'warning' | 'info' => {
    if (label === 'GRAVE') return 'error';
    if (label === 'MODERADA') return 'warning';
    return 'info';
};

const mono = { fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace' } as const;

const SectionTitle: React.FC<{ title: string; subtitle?: string }> = ({ title, subtitle }) => (
    <Box sx={{ mb: 2 }}>
        <Typography variant="h6" sx={{ fontWeight: 600 }}>{title}</Typography>
        {subtitle && (
            <Typography variant="body2" color="text.secondary">{subtitle}</Typography>
        )}
    </Box>
);

const SourceCaption: React.FC<{ source: string }> = ({ source }) => (
    <Typography variant="caption" sx={{ ...mono, color: 'text.secondary' }}>{source}</Typography>
);

const ForensicEventCatalog: React.FC = () => {
    const [catalog, setCatalog] = useState<EventCatalog | null>(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const load = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            const res = await apiService.get(FORENSICS_ENDPOINTS.EVENT_CATALOG);
            const payload = res as unknown as { success: boolean; catalog: EventCatalog };
            if (!payload?.success || !payload.catalog) {
                setError('Respuesta inválida del servidor');
                return;
            }
            setCatalog(payload.catalog);
        } catch (err) {
            const msg = err instanceof Error ? err.message : 'Error cargando catálogo';
            setError(msg);
            logger.error('[ForensicEventCatalog] load failed', { error: msg });
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        load();
    }, [load]);

    if (loading && !catalog) {
        return (
            <Box sx={{ display: 'flex', justifyContent: 'center', py: 6 }}>
                <CircularProgress size={32} />
            </Box>
        );
    }

    if (error) {
        return (
            <Box sx={{ p: 3 }}>
                <Alert severity="error" action={
                    <Button color="inherit" size="small" onClick={load} startIcon={<RefreshIcon />}>
                        Reintentar
                    </Button>
                }>
                    {error}
                </Alert>
            </Box>
        );
    }

    if (!catalog) return null;

    return (
        <Box sx={{ p: { xs: 2, md: 3 } }}>
            <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ mb: 3 }}>
                <Box>
                    <Typography variant="h5" sx={{ fontWeight: 700 }}>Catálogo de tipos de evento</Typography>
                    <Typography variant="body2" color="text.secondary">
                        Taxonomía completa, reglas de cálculo y umbrales — leídos en vivo desde el backend.
                    </Typography>
                    <Typography variant="caption" sx={{ ...mono, color: 'text.secondary' }}>
                        Generado: {new Date(catalog.generatedAt).toLocaleString()}
                    </Typography>
                </Box>
                <Button
                    variant="outlined"
                    size="small"
                    startIcon={<RefreshIcon />}
                    onClick={load}
                    disabled={loading}
                >
                    Recargar
                </Button>
            </Stack>

            {/* Severidad */}
            <Paper variant="outlined" sx={{ p: 3, mb: 3 }}>
                <SectionTitle
                    title="1. Clasificación por severidad (SI)"
                    subtitle={`Regla absoluta: SI ≥ 0.50 nunca genera evento. Requiere ${catalog.severity.sustainedSamplesRequired} muestras consecutivas.`}
                />
                <Stack direction={{ xs: 'column', md: 'row' }} spacing={2}>
                    {catalog.severity.bands.map((b) => (
                        <Paper key={b.label} variant="outlined" sx={{ p: 2, flex: 1 }}>
                            <Chip label={b.label} color={severityColor(b.label)} size="small" sx={{ fontWeight: 700 }} />
                            <Typography sx={{ ...mono, mt: 1, fontSize: '0.95rem' }}>{b.condition}</Typography>
                            <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>{b.meaning}</Typography>
                        </Paper>
                    ))}
                </Stack>
                <Typography variant="caption" color="text.secondary" sx={{ mt: 2, display: 'block' }}>
                    {catalog.severity.note}
                </Typography>
            </Paper>

            {/* Reglas de detección */}
            <Paper variant="outlined" sx={{ p: 3, mb: 3 }}>
                <SectionTitle
                    title="2. Reglas de detección (StabilityEventService)"
                    subtitle="El detector retorna el PRIMER tipo cuya condición se cumple. Si ninguna dispara, no hay evento."
                />
                <TableContainer>
                    <Table size="small">
                        <TableHead>
                            <TableRow>
                                <TableCell sx={{ fontWeight: 700 }}>Tipo</TableCell>
                                <TableCell sx={{ fontWeight: 700 }}>Condición</TableCell>
                                <TableCell sx={{ fontWeight: 700 }}>Variables</TableCell>
                                <TableCell sx={{ fontWeight: 700 }}>Descripción</TableCell>
                            </TableRow>
                        </TableHead>
                        <TableBody>
                            {catalog.detectionRules.map((rule, i) => (
                                <TableRow key={rule.type} sx={{ bgcolor: i % 2 ? 'action.hover' : 'background.paper' }}>
                                    <TableCell>
                                        <Tooltip title={rule.source} placement="top">
                                            <Box>
                                                <Typography sx={{ fontWeight: 600, fontSize: '0.875rem' }}>{rule.label}</Typography>
                                                <Typography variant="caption" sx={{ ...mono, color: 'text.secondary' }}>{rule.type}</Typography>
                                            </Box>
                                        </Tooltip>
                                    </TableCell>
                                    <TableCell sx={mono}>{rule.condition}</TableCell>
                                    <TableCell>
                                        <Stack direction="row" spacing={0.5} flexWrap="wrap" useFlexGap>
                                            {rule.variables.map((v) => (
                                                <Chip key={v} label={v} size="small" variant="outlined" />
                                            ))}
                                        </Stack>
                                    </TableCell>
                                    <TableCell>
                                        <Typography variant="body2">{rule.description}</Typography>
                                        <SourceCaption source={rule.source} />
                                    </TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </TableContainer>
            </Paper>

            {/* Filtros anti-ruido */}
            <Paper variant="outlined" sx={{ p: 3, mb: 3 }}>
                <SectionTitle
                    title="3. Filtros anti-ruido"
                    subtitle="Lo que evita que un glitch de sensor se registre como evento."
                />
                <Stack spacing={2}>
                    {catalog.antiNoiseFilters.map((f) => (
                        <Box key={f.name}>
                            <Typography sx={{ fontWeight: 600 }}>{f.name}</Typography>
                            <Typography variant="body2" color="text.secondary">{f.description}</Typography>
                            <SourceCaption source={f.source} />
                        </Box>
                    ))}
                </Stack>
            </Paper>

            {/* Taxonomía canónica */}
            <Paper variant="outlined" sx={{ p: 3, mb: 3 }}>
                <SectionTitle
                    title="4. Taxonomía canónica completa"
                    subtitle="Tipos emitidos por todos los detectores después de canonicalización."
                />
                <SourceCaption source={catalog.canonicalTypes.source} />

                <Accordion defaultExpanded sx={{ mt: 2 }}>
                    <AccordionSummary expandIcon={<ExpandMoreIcon />}>
                        <Typography sx={{ fontWeight: 600 }}>
                            Todos los tipos ({catalog.canonicalTypes.types.length})
                        </Typography>
                    </AccordionSummary>
                    <AccordionDetails>
                        <TableContainer>
                            <Table size="small">
                                <TableHead>
                                    <TableRow>
                                        <TableCell sx={{ fontWeight: 700 }}>Tipo</TableCell>
                                        <TableCell sx={{ fontWeight: 700 }}>Etiqueta</TableCell>
                                        <TableCell sx={{ fontWeight: 700 }} align="right">Severidad</TableCell>
                                    </TableRow>
                                </TableHead>
                                <TableBody>
                                    {[...catalog.canonicalTypes.types]
                                        .sort((a, b) => b.severity - a.severity)
                                        .map((t) => (
                                            <TableRow key={t.type}>
                                                <TableCell sx={mono}>{t.type}</TableCell>
                                                <TableCell>{t.label}</TableCell>
                                                <TableCell align="right" sx={mono}>{t.severity}</TableCell>
                                            </TableRow>
                                        ))}
                                </TableBody>
                            </Table>
                        </TableContainer>
                    </AccordionDetails>
                </Accordion>

                <Accordion>
                    <AccordionSummary expandIcon={<ExpandMoreIcon />}>
                        <Typography sx={{ fontWeight: 600 }}>
                            Familias ({catalog.canonicalTypes.families.length}) — solo el de mayor nivel coexiste
                        </Typography>
                    </AccordionSummary>
                    <AccordionDetails>
                        <Stack spacing={1.5}>
                            {catalog.canonicalTypes.families.map((fam) => (
                                <Box key={fam.family}>
                                    <Typography sx={{ fontWeight: 600, fontSize: '0.875rem' }}>{fam.family}</Typography>
                                    <Stack direction="row" spacing={0.5} flexWrap="wrap" useFlexGap sx={{ mt: 0.5 }}>
                                        {fam.types.map((t) => (
                                            <Chip key={t} label={t} size="small" variant="outlined" />
                                        ))}
                                    </Stack>
                                </Box>
                            ))}
                        </Stack>
                    </AccordionDetails>
                </Accordion>

                <Accordion>
                    <AccordionSummary expandIcon={<ExpandMoreIcon />}>
                        <Typography sx={{ fontWeight: 600 }}>
                            Grupos de contradicción ({catalog.canonicalTypes.contradictions.length}) — mutuamente excluyentes
                        </Typography>
                    </AccordionSummary>
                    <AccordionDetails>
                        <Stack spacing={1.5}>
                            {catalog.canonicalTypes.contradictions.map((c, i) => (
                                <Box key={i}>
                                    <Stack direction="row" spacing={0.5} flexWrap="wrap" useFlexGap alignItems="center">
                                        {c.types.map((t, j) => (
                                            <React.Fragment key={t}>
                                                <Chip label={t} size="small" color="error" variant="outlined" />
                                                {j < c.types.length - 1 && <Typography color="text.secondary">✕</Typography>}
                                            </React.Fragment>
                                        ))}
                                    </Stack>
                                    <Typography variant="caption" color="text.secondary">{c.reason}</Typography>
                                </Box>
                            ))}
                        </Stack>
                    </AccordionDetails>
                </Accordion>
            </Paper>

            {/* Umbrales */}
            <Paper variant="outlined" sx={{ p: 3, mb: 3 }}>
                <SectionTitle
                    title="5. Umbrales físicos (config/thresholds.ts)"
                    subtitle="Fuente única de verdad de todos los umbrales del sistema."
                />
                {catalog.thresholds.map((grp) => (
                    <Accordion key={grp.title} defaultExpanded={grp.title.startsWith('SIF')}>
                        <AccordionSummary expandIcon={<ExpandMoreIcon />}>
                            <Box>
                                <Typography sx={{ fontWeight: 600 }}>{grp.title}</Typography>
                                <SourceCaption source={grp.source} />
                            </Box>
                        </AccordionSummary>
                        <AccordionDetails>
                            <TableContainer>
                                <Table size="small">
                                    <TableHead>
                                        <TableRow>
                                            <TableCell sx={{ fontWeight: 700 }}>Clave</TableCell>
                                            <TableCell sx={{ fontWeight: 700 }} align="right">Valor</TableCell>
                                            <TableCell sx={{ fontWeight: 700 }}>Unidad</TableCell>
                                            <TableCell sx={{ fontWeight: 700 }}>Descripción</TableCell>
                                        </TableRow>
                                    </TableHead>
                                    <TableBody>
                                        {grp.entries.map((e) => (
                                            <TableRow key={e.key}>
                                                <TableCell sx={mono}>{e.key}</TableCell>
                                                <TableCell align="right" sx={{ ...mono, fontWeight: 600 }}>{e.value}</TableCell>
                                                <TableCell sx={mono}>{e.unit || '—'}</TableCell>
                                                <TableCell>{e.description || '—'}</TableCell>
                                            </TableRow>
                                        ))}
                                    </TableBody>
                                </Table>
                            </TableContainer>
                        </AccordionDetails>
                    </Accordion>
                ))}
            </Paper>

            {/* Enums globales */}
            <Paper variant="outlined" sx={{ p: 3, mb: 3 }}>
                <SectionTitle
                    title="6. Enums globales (Prisma schema)"
                    subtitle="Categorías transversales usadas en toda la plataforma."
                />
                <Stack spacing={2}>
                    {catalog.enums.map((e) => (
                        <Box key={e.name}>
                            <Stack direction="row" alignItems="baseline" spacing={1}>
                                <Typography sx={{ ...mono, fontWeight: 700 }}>{e.name}</Typography>
                                <SourceCaption source={e.source} />
                            </Stack>
                            <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>{e.description}</Typography>
                            <Stack direction="row" spacing={0.5} flexWrap="wrap" useFlexGap>
                                {e.values.map((v) => (
                                    <Chip key={v} label={v} size="small" sx={mono} />
                                ))}
                            </Stack>
                            <Divider sx={{ mt: 2 }} />
                        </Box>
                    ))}
                </Stack>
            </Paper>

            {/* Inconsistencias */}
            <Paper variant="outlined" sx={{ p: 3, mb: 3 }}>
                <SectionTitle
                    title="7. Inconsistencias conocidas (taxonomías previas)"
                    subtitle="Combinaciones físicamente imposibles o umbrales mal calibrados detectados en la taxonomía legacy. Afectan a eventos históricos en BD; en la taxonomía final (4 eventos operativos) ya no se producen."
                />
                <Stack spacing={2}>
                    {catalog.inconsistencies.map((inc) => (
                        <Alert key={inc.id} severity="warning" sx={{ '& .MuiAlert-message': { width: '100%' } }}>
                            <Stack direction="row" alignItems="center" spacing={1} sx={{ mb: 0.5 }}>
                                <Chip label={inc.id} size="small" color="warning" sx={{ ...mono, fontWeight: 700 }} />
                                <Typography sx={{ fontWeight: 600 }}>{inc.title}</Typography>
                            </Stack>
                            <Typography variant="body2" sx={{ mb: 1 }}>{inc.explanation}</Typography>
                            {inc.triggeringTypes.length > 0 && (
                                <Box sx={{ mb: 1 }}>
                                    <Typography variant="caption" sx={{ fontWeight: 600 }}>
                                        Combinaciones que lo disparan:
                                    </Typography>
                                    <Stack spacing={0.5} sx={{ mt: 0.5 }}>
                                        {inc.triggeringTypes.map((combo, i) => (
                                            <Stack key={i} direction="row" spacing={0.5} flexWrap="wrap" useFlexGap>
                                                {combo.map((t, j) => (
                                                    <React.Fragment key={t}>
                                                        <Chip label={t} size="small" variant="outlined" />
                                                        {j < combo.length - 1 && <Typography color="text.secondary">+</Typography>}
                                                    </React.Fragment>
                                                ))}
                                            </Stack>
                                        ))}
                                    </Stack>
                                </Box>
                            )}
                            <SourceCaption source={inc.reference} />
                        </Alert>
                    ))}
                </Stack>
            </Paper>
        </Box>
    );
};

export default ForensicEventCatalog;
