import Analytics from '@mui/icons-material/Analytics';
import CheckCircle from '@mui/icons-material/CheckCircle';
import Error from '@mui/icons-material/Error';
import Info from '@mui/icons-material/Info';
import Psychology from '@mui/icons-material/Psychology';
import TrendingUp from '@mui/icons-material/TrendingUp';
import Warning from '@mui/icons-material/Warning';
import Alert from '@mui/material/Alert';
import type { AlertProps } from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Chip from '@mui/material/Chip';
import type { ChipProps } from '@mui/material/Chip';
import Grid from '@mui/material/Grid';
import LinearProgress from '@mui/material/LinearProgress';
import Typography from '@mui/material/Typography';
import type { SvgIconProps } from '@mui/material/SvgIcon';
import React, { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { apiService } from '../../services/api';
import { logger } from '../../utils/logger';

interface AIExplanation {
    id: string;
    orgId: string;
    module: string;
    context: string;
    explanation: string;
    confidence: number;
    references: string[];
    suggestions: string[];
    createdAt: string;
    expiresAt: string;
    metadata: {
        model: string;
        version: string;
        processingTime: number;
        tokensUsed: number;
        contextSize: number;
        dataPoints: number;
        analysisDepth: string;
        language: string;
    };
}

interface AIInsight {
    id: string;
    type: string;
    title: string;
    description: string;
    severity: 'low' | 'medium' | 'high' | 'critical';
    confidence: number;
    data?: Record<string, unknown>;
}

interface AIRecommendation {
    id: string;
    type: string;
    title: string;
    description: string;
    priority: 'low' | 'medium' | 'high' | 'critical';
    actionable: boolean;
    confidence: number;
    reasoning: string[];
    estimatedImpact: Array<{
        metric: string;
        change: number;
        direction: 'increase' | 'decrease';
    }>;
    steps: string[];
}

interface RiskAssessment {
    overallRisk: 'low' | 'medium' | 'high' | 'critical';
    riskFactors: string[];
    mitigationStrategies: string[];
}

/** Payload devuelto por POST /api/ai/explanation/contextual (campos usados en UI) */
interface ContextualExplanationApiPayload {
    explanation: AIExplanation;
    insights?: AIInsight[];
    recommendations?: AIRecommendation[];
    riskAssessment?: RiskAssessment | null;
    statistics?: Record<string, unknown> | null;
}

interface RealAIExplanationProps {
    module: string;
    context: string;
    analysisType?: string;
    depth?: string;
    language?: string;
    onExplanationGenerated?: (payload: ContextualExplanationApiPayload) => void;
}

type SvgIconColor = NonNullable<SvgIconProps['color']>;
type ChipColor = NonNullable<ChipProps['color']>;
type AlertSeverity = NonNullable<AlertProps['severity']>;

function riskToIconColor(risk: string): SvgIconColor {
    switch (risk) {
        case 'critical': return 'error';
        case 'high': return 'warning';
        case 'medium': return 'info';
        case 'low': return 'success';
        default: return 'inherit';
    }
}

function riskToChipColor(risk: string): ChipColor {
    switch (risk) {
        case 'critical': return 'error';
        case 'high': return 'warning';
        case 'medium': return 'info';
        case 'low': return 'success';
        default: return 'default';
    }
}

function insightToAlertSeverity(severity: string): AlertSeverity {
    const c = (() => {
        switch (severity) {
            case 'critical': return 'error';
            case 'high': return 'warning';
            case 'medium': return 'info';
            case 'low': return 'success';
            default: return 'default';
        }
    })();
    return c === 'default' ? 'info' : c;
}

export const RealAIExplanation: React.FC<RealAIExplanationProps> = ({
    module,
    context,
    analysisType = 'comprehensive',
    depth = 'medium',
    language = 'es',
    onExplanationGenerated
}) => {
    const { user } = useAuth();
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [explanation, setExplanation] = useState<AIExplanation | null>(null);
    const [insights, setInsights] = useState<AIInsight[]>([]);
    const [recommendations, setRecommendations] = useState<AIRecommendation[]>([]);
    const [riskAssessment, setRiskAssessment] = useState<RiskAssessment | null>(null);
    const [statistics, setStatistics] = useState<Record<string, unknown> | null>(null);

    const generateExplanation = useCallback(async () => {
        if (!user?.organizationId) return;

        setLoading(true);
        setError(null);

        try {
            logger.info('Generando explicación real de IA', { module, context, analysisType, depth });

            const response = await apiService.post('/api/ai/explanation/contextual', {
                module,
                context,
                analysisType,
                depth,
                language
            });

            if (response.success && response.data) {
                const data = response.data as ContextualExplanationApiPayload;

                setExplanation(data.explanation);
                setInsights(data.insights || []);
                setRecommendations(data.recommendations || []);
                setRiskAssessment(data.riskAssessment || null);
                setStatistics(data.statistics || null);

                onExplanationGenerated?.(data);

                logger.info('Explicación de IA generada exitosamente', {
                    explanationId: data.explanation?.id,
                    confidence: data.explanation?.confidence,
                    insightsCount: data.insights?.length || 0,
                    recommendationsCount: data.recommendations?.length || 0
                });
            } else {
                const errorMsg = typeof response === 'object' && response !== null && 'message' in response
                    ? (response as { message?: string }).message
                    : 'Error generando explicación';
                throw new globalThis.Error(errorMsg || 'Error generando explicación');
            }

        } catch (err: unknown) {
            const errorMessage = (() => {
                if (err instanceof Error) return (err as Error).message;
                if (err && typeof err === 'object' && 'message' in err) {
                    const o = err as Record<string, unknown>;
                    return String(o.message ?? '');
                }
                return 'Error desconocido';
            })();
            const fallback = errorMessage && errorMessage !== '' ? errorMessage : 'Error desconocido';
            setError(fallback);
            logger.error('Error generando explicación de IA', fallback);
        } finally {
            setLoading(false);
        }
    }, [user?.organizationId, module, context, analysisType, depth, language, onExplanationGenerated]);

    useEffect(() => {
        generateExplanation();
    }, [generateExplanation]);

    const getSeverityIcon = (severity: string) => {
        switch (severity) {
            case 'critical': return <Error color="error" />;
            case 'high': return <Warning color="warning" />;
            case 'medium': return <Info color="info" />;
            case 'low': return <CheckCircle color="success" />;
            default: return <Info />;
        }
    };

    if (loading) {
        return (
            <Card>
                <CardContent>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, mb: 2 }}>
                        <Psychology color="primary" />
                        <Typography variant="h6">Generando Análisis de IA</Typography>
                    </Box>
                    <LinearProgress />
                    <Typography variant="body2" color="text.secondary" sx={{ mt: 2 }}>
                        Analizando datos reales del sistema...
                    </Typography>
                </CardContent>
            </Card>
        );
    }

    if (error) {
        return (
            <Card>
                <CardContent>
                    <Alert severity="error">
                        <Typography variant="h6">Error en Análisis de IA</Typography>
                        <Typography variant="body2">{error}</Typography>
                    </Alert>
                </CardContent>
            </Card>
        );
    }

    if (!explanation) {
        return (
            <Card>
                <CardContent>
                    <Typography variant="body2" color="text.secondary">
                        No se pudo generar la explicación de IA.
                    </Typography>
                </CardContent>
            </Card>
        );
    }

    return (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
            {/* Explicación Principal */}
            <Card>
                <CardContent>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, mb: 3 }}>
                        <Psychology color="primary" />
                        <Typography variant="h6">Análisis de IA - {context}</Typography>
                        <Chip
                            label={`${explanation.confidence}% confianza`}
                            color={explanation.confidence > 80 ? 'success' : explanation.confidence > 60 ? 'warning' : 'error'}
                            size="small"
                        />
                    </Box>

                    <Typography variant="body1" sx={{ mb: 3, lineHeight: 1.6 }}>
                        {explanation.explanation}
                    </Typography>

                    {/* Metadatos */}
                    <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap', mb: 2 }}>
                        <Chip
                            icon={<Analytics />}
                            label={`${explanation.metadata.dataPoints} puntos de datos`}
                            size="small"
                            variant="outlined"
                        />
                        <Chip
                            label={`Modelo: ${explanation.metadata.model} v${explanation.metadata.version}`}
                            size="small"
                            variant="outlined"
                        />
                        <Chip
                            label={`Procesado en ${explanation.metadata.processingTime}ms`}
                            size="small"
                            variant="outlined"
                        />
                    </Box>

                    {/* Referencias */}
                    {explanation.references.length > 0 && (
                        <Box sx={{ mb: 2 }}>
                            <Typography variant="subtitle2" sx={{ mb: 1 }}>
                                Referencias del análisis:
                            </Typography>
                            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5 }}>
                                {explanation.references.map((ref, index) => (
                                    <Typography key={index} variant="body2" color="text.secondary">
                                        • {ref}
                                    </Typography>
                                ))}
                            </Box>
                        </Box>
                    )}
                </CardContent>
            </Card>

            {/* Evaluación de Riesgo */}
            {riskAssessment && (
                <Card>
                    <CardContent>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, mb: 2 }}>
                            <Warning color={riskToIconColor(riskAssessment.overallRisk)} />
                            <Typography variant="h6">Evaluación de Riesgo</Typography>
                            <Chip
                                label={riskAssessment.overallRisk.toUpperCase()}
                                color={riskToChipColor(riskAssessment.overallRisk)}
                                size="small"
                            />
                        </Box>

                        {riskAssessment.riskFactors.length > 0 && (
                            <Box sx={{ mb: 2 }}>
                                <Typography variant="subtitle2" sx={{ mb: 1 }}>
                                    Factores de Riesgo:
                                </Typography>
                                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5 }}>
                                    {riskAssessment.riskFactors.map((factor, index) => (
                                        <Typography key={index} variant="body2" color="text.secondary">
                                            • {factor}
                                        </Typography>
                                    ))}
                                </Box>
                            </Box>
                        )}

                        {riskAssessment.mitigationStrategies.length > 0 && (
                            <Box>
                                <Typography variant="subtitle2" sx={{ mb: 1 }}>
                                    Estrategias de Mitigación:
                                </Typography>
                                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5 }}>
                                    {riskAssessment.mitigationStrategies.map((strategy, index) => (
                                        <Typography key={index} variant="body2" color="text.secondary">
                                            • {strategy}
                                        </Typography>
                                    ))}
                                </Box>
                            </Box>
                        )}
                    </CardContent>
                </Card>
            )}

            {/* Insights */}
            {insights.length > 0 && (
                <Card>
                    <CardContent>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, mb: 2 }}>
                            <TrendingUp color="primary" />
                            <Typography variant="h6">Insights Detectados</Typography>
                        </Box>

                        <Grid container spacing={2}>
                            {insights.map((insight) => (
                                <Grid item xs={12} md={6} key={insight.id}>
                                    <Alert
                                        severity={insightToAlertSeverity(insight.severity)}
                                        icon={getSeverityIcon(insight.severity)}
                                        sx={{ height: '100%' }}
                                    >
                                        <Typography variant="subtitle2" sx={{ fontWeight: 'bold' }}>
                                            {insight.title}
                                        </Typography>
                                        <Typography variant="body2">
                                            {insight.description}
                                        </Typography>
                                        <Box sx={{ mt: 1 }}>
                                            <Chip
                                                label={`${insight.confidence}% confianza`}
                                                size="small"
                                                variant="outlined"
                                            />
                                        </Box>
                                    </Alert>
                                </Grid>
                            ))}
                        </Grid>
                    </CardContent>
                </Card>
            )}

            {/* Recomendaciones */}
            {recommendations.length > 0 && (
                <Card>
                    <CardContent>
                        <Typography variant="h6" sx={{ mb: 2 }}>
                            Recomendaciones Accionables
                        </Typography>

                        <Grid container spacing={2}>
                            {recommendations.map((rec) => (
                                <Grid item xs={12} key={rec.id}>
                                    <Alert
                                        severity={insightToAlertSeverity(rec.priority)}
                                        sx={{ mb: 2 }}
                                    >
                                        <Typography variant="subtitle2" sx={{ fontWeight: 'bold' }}>
                                            {rec.title}
                                        </Typography>
                                        <Typography variant="body2" sx={{ mb: 1 }}>
                                            {rec.description}
                                        </Typography>

                                        {rec.reasoning.length > 0 && (
                                            <Box sx={{ mb: 1 }}>
                                                <Typography variant="caption" sx={{ fontWeight: 'bold' }}>
                                                    Justificación:
                                                </Typography>
                                                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5 }}>
                                                    {rec.reasoning.map((reason, index) => (
                                                        <Typography key={index} variant="caption">
                                                            • {reason}
                                                        </Typography>
                                                    ))}
                                                </Box>
                                            </Box>
                                        )}

                                        {rec.steps.length > 0 && (
                                            <Box sx={{ mb: 1 }}>
                                                <Typography variant="caption" sx={{ fontWeight: 'bold' }}>
                                                    Pasos a seguir:
                                                </Typography>
                                                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5 }}>
                                                    {rec.steps.map((step, index) => (
                                                        <Typography key={index} variant="caption">
                                                            {index + 1}. {step}
                                                        </Typography>
                                                    ))}
                                                </Box>
                                            </Box>
                                        )}

                                        <Box sx={{ display: 'flex', gap: 1, mt: 1 }}>
                                            <Chip
                                                label={`${rec.confidence}% confianza`}
                                                size="small"
                                                variant="outlined"
                                            />
                                            {rec.actionable && (
                                                <Chip
                                                    label="Accionable"
                                                    size="small"
                                                    color="success"
                                                />
                                            )}
                                        </Box>
                                    </Alert>
                                </Grid>
                            ))}
                        </Grid>
                    </CardContent>
                </Card>
            )}

            {/* Estadísticas */}
            {statistics && (
                <Card>
                    <CardContent>
                        <Typography variant="h6" sx={{ mb: 2 }}>
                            Estadísticas del Análisis
                        </Typography>

                        <Grid container spacing={2}>
                            {Object.entries(statistics).map(([key, value]) => (
                                <Grid item xs={6} md={3} key={key}>
                                    <Box sx={{ textAlign: 'center' }}>
                                        <Typography variant="h4" color="primary">
                                            {typeof value === 'number' ? value.toLocaleString() : String(value)}
                                        </Typography>
                                        <Typography variant="caption" color="text.secondary">
                                            {key.replace(/([A-Z])/g, ' $1').toLowerCase()}
                                        </Typography>
                                    </Box>
                                </Grid>
                            ))}
                        </Grid>
                    </CardContent>
                </Card>
            )}
        </Box>
    );
};
