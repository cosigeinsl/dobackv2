/**
 * Análisis IA para Reportes
 * 
 * Genera resúmenes ejecutivos, recomendaciones y análisis de patrones
 * usando análisis de datos sin necesidad de API externa (determinístico)
 */

import { logger } from '../logger';
import { AdvancedStatistics } from './advancedStatistics';

export interface ExecutiveSummary {
    overview: string;
    keyFindings: string[];
    riskAssessment: {
        level: 'low' | 'medium' | 'high' | 'critical';
        description: string;
        factors: string[];
    };
    performance: {
        score: number; // 0-100
        description: string;
        strengths: string[];
        weaknesses: string[];
    };
}

export interface AIRecommendations {
    priority: 'high' | 'medium' | 'low';
    category: 'safety' | 'efficiency' | 'training' | 'maintenance' | 'operational';
    title: string;
    description: string;
    impact: string;
    actionable: string[];
}

export interface PatternInsights {
    detected?: boolean;
    type?: 'temporal' | 'geographic' | 'behavioral' | 'operational';
    metric?: string;
    description: string;
    evidence?: string[];
    recommendation?: string;
}

/**
 * Genera resumen ejecutivo basado en estadísticas avanzadas
 */
export function generateExecutiveSummary(
    stats: AdvancedStatistics,
    metrics: Array<{
        totalDistanceKm: number;
        totalDurationSeconds: number;
        avgSpeed: number;
        maxSpeed: number;
        totalEvents: number;
        stabilityEvents: number;
        speedViolations: number;
    }>,
    vehicleName: string
): ExecutiveSummary {
    const totalEvents = stats.summary.totalEvents;
    const avgEventsPerHour = stats.summary.avgEventsPerHour;
    const riskLevel = stats.summary.riskLevel;

    // Calcular métricas agregadas
    const totalDistance = metrics.reduce((sum, m) => sum + m.totalDistanceKm, 0);
    const totalDuration = metrics.reduce((sum, m) => sum + m.totalDurationSeconds, 0);
    const totalStabilityEvents = metrics.reduce((sum, m) => sum + m.stabilityEvents, 0);
    const totalSpeedViolations = metrics.reduce((sum, m) => sum + m.speedViolations, 0);
    const avgSpeed = metrics.length > 0
        ? metrics.reduce((sum, m) => sum + m.avgSpeed, 0) / metrics.length
        : 0;

    // Generar overview
    const durationHours = totalDuration / 3600;
    const overview = `Análisis de operación del vehículo ${vehicleName} durante ${durationHours.toFixed(1)} horas ` +
        `recorriendo ${totalDistance.toFixed(1)} km. Se registraron ${totalEvents} eventos en total, ` +
        `con una frecuencia promedio de ${avgEventsPerHour.toFixed(1)} eventos por hora. ` +
        `El nivel de riesgo general es ${riskLevel === 'critical' ? 'crítico' : 
            riskLevel === 'high' ? 'alto' : 
            riskLevel === 'medium' ? 'medio' : 'bajo'}.`;

    // Key findings
    const keyFindings: string[] = [];

    if (totalStabilityEvents > 0) {
        const stabilityPct = (totalStabilityEvents / totalEvents) * 100;
        keyFindings.push(
            `Se detectaron ${totalStabilityEvents} eventos de estabilidad (${stabilityPct.toFixed(1)}% del total), ` +
            `indicando posibles áreas de mejora en técnicas de conducción.`
        );
    }

    if (totalSpeedViolations > 0) {
        const speedPct = (totalSpeedViolations / totalEvents) * 100;
        keyFindings.push(
            `Se registraron ${totalSpeedViolations} violaciones de velocidad (${speedPct.toFixed(1)}% del total), ` +
            `requiriendo atención en cumplimiento de límites.`
        );
    }

    if (stats.temporal.peakHours.length > 0) {
        const peakHour = stats.temporal.peakHours[0];
        keyFindings.push(
            `La hora de mayor actividad fue las ${peakHour.hour}:00 con ${peakHour.count} eventos, ` +
            `sugiriendo posibles factores temporales en la operación.`
        );
    }

    if (stats.patterns.clusters.length > 0) {
        keyFindings.push(
            `Se identificaron ${stats.patterns.clusters.length} zonas de riesgo con concentración de eventos, ` +
            `indicando áreas geográficas que requieren atención especial.`
        );
    }

    if (stats.patterns.trends.length > 0) {
        const increasingTrends = stats.patterns.trends.filter(t => t.direction === 'increasing');
        if (increasingTrends.length > 0) {
            keyFindings.push(
                `Se detectó una tendencia creciente en ${increasingTrends[0].metric.toLowerCase()}, ` +
                `requiriendo intervención preventiva.`
            );
        }
    }

    // Risk assessment
    const riskFactors: string[] = [];
    if (riskLevel === 'critical' || riskLevel === 'high') {
        if (totalStabilityEvents > totalEvents * 0.3) {
            riskFactors.push('Alta frecuencia de eventos de estabilidad');
        }
        if (totalSpeedViolations > totalEvents * 0.2) {
            riskFactors.push('Múltiples violaciones de velocidad');
        }
        if (avgEventsPerHour > 5) {
            riskFactors.push('Frecuencia de eventos superior a lo normal');
        }
        if (stats.patterns.clusters.length > 3) {
            riskFactors.push('Múltiples zonas de riesgo identificadas');
        }
    }

    const riskDescription = riskLevel === 'critical'
        ? 'El nivel de riesgo es crítico. Se requiere intervención inmediata y revisión exhaustiva de las prácticas operativas.'
        : riskLevel === 'high'
        ? 'El nivel de riesgo es alto. Se recomienda implementar medidas correctivas y seguimiento cercano.'
        : riskLevel === 'medium'
        ? 'El nivel de riesgo es medio. Se sugiere monitoreo continuo y mejoras preventivas.'
        : 'El nivel de riesgo es bajo. La operación muestra buenas prácticas generales.';

    // Performance score (0-100)
    let performanceScore = 100;
    
    // Penalizar por eventos
    performanceScore -= Math.min(totalEvents * 2, 40);
    
    // Penalizar por eventos graves
    const graveEvents = stats.byVehicle.reduce((sum, v) => sum + v.bySeverity.grave, 0);
    performanceScore -= Math.min(graveEvents * 5, 30);
    
    // Penalizar por violaciones de velocidad
    performanceScore -= Math.min(totalSpeedViolations * 1.5, 20);
    
    // Bonificar por baja frecuencia
    if (avgEventsPerHour < 1) {
        performanceScore += 10;
    }

    performanceScore = Math.max(0, Math.min(100, performanceScore));

    const performanceDescription = performanceScore >= 80
        ? 'Excelente desempeño operativo con buenas prácticas de conducción y cumplimiento normativo.'
        : performanceScore >= 60
        ? 'Buen desempeño con áreas de mejora identificadas.'
        : performanceScore >= 40
        ? 'Desempeño moderado que requiere atención en múltiples aspectos.'
        : 'Desempeño por debajo del estándar, requiere intervención inmediata.';

    const strengths: string[] = [];
    const weaknesses: string[] = [];

    if (avgEventsPerHour < 2) {
        strengths.push('Baja frecuencia de eventos');
    }
    if (graveEvents === 0) {
        strengths.push('Sin eventos graves registrados');
    }
    if (totalSpeedViolations === 0) {
        strengths.push('Cumplimiento total de límites de velocidad');
    }
    if (avgSpeed > 0 && avgSpeed < 60) {
        strengths.push('Velocidades moderadas y seguras');
    }

    if (totalStabilityEvents > totalEvents * 0.4) {
        weaknesses.push('Alta proporción de eventos de estabilidad');
    }
    if (totalSpeedViolations > 0) {
        weaknesses.push('Violaciones de velocidad detectadas');
    }
    if (avgEventsPerHour > 3) {
        weaknesses.push('Frecuencia de eventos elevada');
    }
    if (stats.patterns.clusters.length > 0) {
        weaknesses.push('Zonas de riesgo geográficas identificadas');
    }

    return {
        overview,
        keyFindings: keyFindings.length > 0 ? keyFindings : ['No se detectaron hallazgos significativos.'],
        riskAssessment: {
            level: riskLevel,
            description: riskDescription,
            factors: riskFactors.length > 0 ? riskFactors : ['No se identificaron factores de riesgo críticos.']
        },
        performance: {
            score: Math.round(performanceScore),
            description: performanceDescription,
            strengths: strengths.length > 0 ? strengths : ['Operación dentro de parámetros normales.'],
            weaknesses: weaknesses.length > 0 ? weaknesses : ['No se identificaron debilidades significativas.']
        }
    };
}

/**
 * Genera recomendaciones basadas en análisis
 */
export function generateAIRecommendations(
    stats: AdvancedStatistics,
    metrics: Array<{
        totalEvents: number;
        stabilityEvents: number;
        speedViolations: number;
        avgSpeed: number;
    }>,
    executiveSummary: ExecutiveSummary
): AIRecommendations[] {
    const recommendations: AIRecommendations[] = [];

    const totalStabilityEvents = metrics.reduce((sum, m) => sum + m.stabilityEvents, 0);
    const totalSpeedViolations = metrics.reduce((sum, m) => sum + m.speedViolations, 0);
    const totalEvents = stats.summary.totalEvents;

    // Recomendaciones de seguridad
    if (totalStabilityEvents > totalEvents * 0.3) {
        recommendations.push({
            priority: 'high',
            category: 'safety',
            title: 'Mejorar Técnicas de Conducción',
            description: `Se detectaron ${totalStabilityEvents} eventos de estabilidad, representando más del 30% del total. ` +
                `Esto indica necesidad de mejorar técnicas de conducción, especialmente en curvas y maniobras.`,
            impact: 'Reducción significativa de eventos de estabilidad y mejora en seguridad operativa.',
            actionable: [
                'Implementar formación específica en conducción defensiva',
                'Revisar técnicas de frenado y aceleración',
                'Analizar eventos específicos para identificar patrones de comportamiento'
            ]
        });
    }

    if (totalSpeedViolations > 0) {
        recommendations.push({
            priority: totalSpeedViolations > totalEvents * 0.2 ? 'high' : 'medium',
            category: 'safety',
            title: 'Cumplimiento de Límites de Velocidad',
            description: `Se registraron ${totalSpeedViolations} violaciones de velocidad. ` +
                `El cumplimiento de límites es fundamental para la seguridad y el cumplimiento normativo.`,
            impact: 'Reducción de riesgos legales y mejora en seguridad vial.',
            actionable: [
                'Revisar y reforzar políticas de cumplimiento de límites',
                'Implementar alertas de velocidad en tiempo real',
                'Analizar rutas para identificar zonas problemáticas'
            ]
        });
    }

    // Recomendaciones basadas en patrones temporales
    if (stats.temporal.peakHours.length > 0) {
        const peakHour = stats.temporal.peakHours[0];
        if (peakHour.count > totalEvents * 0.2) {
            recommendations.push({
                priority: 'medium',
                category: 'operational',
                title: 'Optimizar Operación en Horas Pico',
                description: `Las ${peakHour.hour}:00 concentran ${peakHour.count} eventos (${((peakHour.count / totalEvents) * 100).toFixed(1)}% del total). ` +
                    `Se recomienda analizar factores específicos de esta franja horaria.`,
                impact: 'Mejora en eficiencia operativa y reducción de eventos en horas críticas.',
                actionable: [
                    'Analizar condiciones de tráfico en horas pico',
                    'Considerar redistribución de recursos si es posible',
                    'Implementar medidas preventivas específicas para esta franja horaria'
                ]
            });
        }
    }

    // Recomendaciones basadas en clusters geográficos
    if (stats.patterns.clusters.length > 0) {
        const criticalClusters = stats.patterns.clusters.filter(c => c.severity === 'grave');
        if (criticalClusters.length > 0) {
            recommendations.push({
                priority: 'high',
                category: 'safety',
                title: 'Atención a Zonas de Riesgo Geográficas',
                description: `Se identificaron ${criticalClusters.length} zonas críticas con concentración de eventos graves. ` +
                    `Estas áreas requieren atención especial y posiblemente revisión de rutas.`,
                impact: 'Reducción de eventos en zonas de alto riesgo y mejora en planificación de rutas.',
                actionable: [
                    'Identificar ubicaciones exactas de las zonas de riesgo',
                    'Evaluar alternativas de ruta si es posible',
                    'Implementar alertas específicas para estas zonas',
                    'Considerar formación específica para estas áreas'
                ]
            });
        }
    }

    // Recomendaciones basadas en tendencias
    if (stats.patterns.trends.length > 0) {
        const increasingTrends = stats.patterns.trends.filter(t => t.direction === 'increasing');
        if (increasingTrends.length > 0) {
            recommendations.push({
                priority: 'high',
                category: 'safety',
                title: 'Intervención Preventiva Requerida',
                description: `Se detectó una tendencia creciente en ${increasingTrends[0].metric.toLowerCase()}. ` +
                    `Es necesario implementar medidas preventivas antes de que la situación se agrave.`,
                impact: 'Prevención de deterioro en métricas de seguridad y operación.',
                actionable: [
                    'Implementar medidas correctivas inmediatas',
                    'Aumentar frecuencia de monitoreo',
                    'Revisar causas raíz de la tendencia',
                    'Establecer objetivos de mejora específicos'
                ]
            });
        }
    }

    // Recomendaciones de formación
    if (executiveSummary.performance.score < 60) {
        recommendations.push({
            priority: 'high',
            category: 'training',
            title: 'Programa de Formación Intensivo',
            description: `El desempeño general (${executiveSummary.performance.score}/100) indica necesidad de formación adicional. ` +
                `Se recomienda implementar un programa estructurado de mejora.`,
            impact: 'Mejora significativa en desempeño operativo y seguridad.',
            actionable: [
                'Diseñar programa de formación personalizado',
                'Establecer sesiones de seguimiento regulares',
                'Implementar sistema de evaluación continua',
                'Definir objetivos de mejora medibles'
            ]
        });
    }

    // Recomendaciones de eficiencia
    const avgSpeed = metrics.length > 0
        ? metrics.reduce((sum, m) => sum + m.avgSpeed, 0) / metrics.length
        : 0;
    
    if (avgSpeed > 80 && totalStabilityEvents > 0) {
        recommendations.push({
            priority: 'medium',
            category: 'efficiency',
            title: 'Balancear Velocidad y Seguridad',
            description: `Velocidades promedio altas (${avgSpeed.toFixed(1)} km/h) combinadas con eventos de estabilidad ` +
                `sugieren necesidad de balancear eficiencia con seguridad.`,
            impact: 'Mejora en seguridad sin comprometer significativamente la eficiencia operativa.',
            actionable: [
                'Revisar políticas de velocidad operativa',
                'Analizar trade-offs entre velocidad y estabilidad',
                'Identificar rutas que permitan mayor velocidad de forma segura'
            ]
        });
    }

    // Si no hay recomendaciones específicas, añadir una general
    if (recommendations.length === 0) {
        recommendations.push({
            priority: 'low',
            category: 'operational',
            title: 'Mantenimiento de Buenas Prácticas',
            description: 'La operación muestra buenas prácticas generales. Se recomienda mantener el nivel actual y continuar con el monitoreo.',
            impact: 'Consolidación de buenas prácticas y prevención de deterioro.',
            actionable: [
                'Continuar con monitoreo regular',
                'Mantener estándares actuales',
                'Documentar buenas prácticas para replicación'
            ]
        });
    }

    return recommendations;
}

/**
 * Detecta insights de patrones
 */
export function detectPatternInsights(stats: AdvancedStatistics): PatternInsights[] {
    const insights: PatternInsights[] = [];

    // Patrones temporales
    if (stats.temporal.peakHours.length > 0) {
        const peakHour = stats.temporal.peakHours[0];
        if (peakHour.count > stats.summary.totalEvents * 0.15) {
            insights.push({
                detected: true,
                type: 'temporal',
                description: `Concentración significativa de eventos en las ${peakHour.hour}:00`,
                evidence: [
                    `${peakHour.count} eventos en esta franja horaria`,
                    `Representa ${((peakHour.count / stats.summary.totalEvents) * 100).toFixed(1)}% del total`
                ],
                recommendation: 'Analizar factores específicos de esta hora (tráfico, condiciones, tipo de operación)'
            });
        }
    }

    // Patrones geográficos
    if (stats.patterns.clusters.length > 0) {
        insights.push({
            detected: true,
            type: 'geographic',
            description: `${stats.patterns.clusters.length} zonas de riesgo identificadas con concentración de eventos`,
            evidence: stats.patterns.clusters.map(c => 
                `Zona con ${c.eventCount} eventos (${c.severity})`
            ),
            recommendation: 'Revisar rutas y considerar alternativas para evitar estas zonas de alto riesgo'
        });
    }

    // Patrones de comportamiento
    const vehicleWithMostEvents = stats.byVehicle[0];
    if (vehicleWithMostEvents && vehicleWithMostEvents.percentage > 30) {
        insights.push({
            detected: true,
            type: 'behavioral',
            description: `El vehículo ${vehicleWithMostEvents.vehicleName} concentra ${vehicleWithMostEvents.percentage.toFixed(1)}% de los eventos`,
            evidence: [
                `${vehicleWithMostEvents.totalEvents} eventos totales`,
                `${vehicleWithMostEvents.bySeverity.grave} eventos graves`
            ],
            recommendation: 'Revisar específicamente las operaciones de este vehículo y considerar formación adicional'
        });
    }

    // Patrones operacionales
    if (stats.patterns.trends.length > 0) {
        const trend = stats.patterns.trends[0];
        insights.push({
            detected: true,
            type: 'operational',
            description: `Tendencia ${trend.direction === 'increasing' ? 'creciente' : 'decreciente'} detectada en ${trend.metric.toLowerCase()}`,
            evidence: [
                `Cambio del ${trend.change.toFixed(1)}%`,
                trend.description
            ],
            recommendation: trend.direction === 'increasing'
                ? 'Implementar medidas correctivas para revertir la tendencia'
                : 'Mantener las prácticas actuales que están generando mejora'
        });
    }

    return insights;
}
