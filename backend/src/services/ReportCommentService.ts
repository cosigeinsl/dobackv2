/**
 * Servicio compartido de comentarios automáticos para reportes
 * Adaptado de doback_comments.py para TypeScript
 * 
 * Funcionalidades:
 * - Generar comentarios automáticos para diferentes tipos de datos
 * - Aplicar plantillas de comentarios según tipo de análisis
 * - Incluir explicaciones didácticas y recomendaciones
 */

export type RiskLevel = 'bajo' | 'moderado' | 'alto' | 'critico';

export interface EventMetrics {
    roll_max_abs?: number;
    roll_max_signed?: number;
    ay_max_abs_g?: number;
    roll_rate_max_abs?: number;
    pitch_max_abs?: number;
    az_max?: number;
    accmag_max?: number;
    si_min?: number;
    [key: string]: number | undefined;
}

export interface CommentOptions {
    includeDiagnosis?: boolean;
    includeExplanation?: boolean;
    includeReading?: boolean;
    includeTechnical?: boolean;
    includeRisk?: boolean;
    includeRecovery?: boolean;
    includeRecommendations?: boolean;
}

/**
 * Clasifica el nivel de riesgo según el SI mínimo
 */
export function classifyRiskLevel(siMin: number): RiskLevel {
    if (siMin >= 0.85) {
        return 'bajo';
    } else if (siMin >= 0.70) {
        return 'moderado';
    } else if (siMin >= 0.40) {
        return 'alto';
    } else {
        return 'critico';
    }
}

/**
 * Formatea un valor numérico de forma segura
 */
export function safeFormat(
    value: number | null | undefined,
    decimals: number = 1,
    defaultStr: string = '—'
): string {
    if (value === null || value === undefined || isNaN(value)) {
        return defaultStr;
    }
    return value.toFixed(decimals);
}

/**
 * Genera comentario completo y didáctico sobre un evento
 */
export function generateEventComment(
    category: string,
    eventType: string,
    probableCause: string,
    siMin: number,
    metrics: EventMetrics,
    options: CommentOptions = {}
): string {
    const {
        includeDiagnosis = true,
        includeExplanation = true,
        includeReading = true,
        includeTechnical = true,
        includeRisk = true,
        includeRecovery = true,
        includeRecommendations = true
    } = options;

    const rollMaxAbs = metrics.roll_max_abs || 0;
    const rollMaxSigned = metrics.roll_max_signed || 0;
    const ayMaxAbsG = metrics.ay_max_abs_g || 0;
    const rollRateMaxAbs = metrics.roll_rate_max_abs || 0;
    const pitchMaxAbs = metrics.pitch_max_abs || 0;
    const azMax = metrics.az_max;
    const accmagMax = metrics.accmag_max;

    // Determinar dirección de inclinación
    const rollDirection = rollMaxSigned >= 0 ? 'derecha' : 'izquierda';

    // SI en porcentaje
    const siMinPct = siMin * 100;

    // Nivel de riesgo
    const riskLevel = classifyRiskLevel(siMin);

    const sections: string[] = [];

    // 1. DIAGNÓSTICO
    if (includeDiagnosis) {
        sections.push(
            `**Diagnóstico**: ${eventType}\n` +
            `**Causa probable**: ${probableCause}\n`
        );
    }

    // 2. EXPLICACIÓN SENCILLA
    if (includeExplanation) {
        sections.push(
            `**Explicación sencilla**: La línea **azul** es el *Índice de Estabilidad (SI)*: ` +
            `cuanto más alto, más margen tiene el vehículo para no volcarse. ` +
            `La línea **roja** (roll) muestra la inclinación lateral de la carrocería, ` +
            `y la **verde punteada** indica la velocidad angular de balanceo. ` +
            `En este evento, el SI **descendió** hasta ${safeFormat(siMinPct, 0)}%, ` +
            `mientras la carrocería se inclinó hacia la **${rollDirection}** con un máximo de ` +
            `${safeFormat(rollMaxAbs, 1)}°. La velocidad angular alcanzó aproximadamente ` +
            `${safeFormat(rollRateMaxAbs, 1)} °/s.\n`
        );
    }

    // 3. LECTURA DE LA GRÁFICA
    if (includeReading) {
        sections.push(
            `**Lectura de la gráfica**: Se observa una **caída del SI** alrededor del instante ` +
            `marcado con línea sólida, acompañada de un aumento de la inclinación lateral y ` +
            `picos en las velocidades angulares. Tras el mínimo, el SI comienza a recuperarse hacia valores más seguros.\n`
        );
    }

    // 4. INTERPRETACIÓN TÉCNICA
    if (includeTechnical) {
        let technicalText = '';
        
        if (category.includes('Grave') || category.includes('🔴')) {
            technicalText = (
                `**Interpretación técnica (🔴 RIESGO GRAVE)**: Situación crítica con SI descendiendo hasta ${safeFormat(siMinPct, 0)}%. ` +
                `La carrocería alcanzó una inclinación lateral de ${safeFormat(rollMaxAbs, 1)}° hacia la ${rollDirection}, ` +
                `con velocidades angulares de hasta ${safeFormat(rollRateMaxAbs, 1)} °/s. ` +
                `Este nivel de estabilidad indica que el vehículo estaba muy cerca del límite de vuelco. ` +
                `La combinación de baja estabilidad con inclinación significativa representa el escenario más peligroso. ` +
                `Se requiere acción correctiva inmediata (reducción de velocidad, enderezamiento de trayectoria).\n`
            );
        } else if (category.includes('Moderado') || category.includes('🟡')) {
            technicalText = (
                `**Interpretación técnica (🟡 RIESGO MODERADO)**: Evento significativo con SI en rango ${safeFormat(siMinPct, 0)}%. ` +
                `La inclinación lateral alcanzó ${safeFormat(rollMaxAbs, 1)}° hacia la ${rollDirection}, ` +
                `con picos de velocidad angular de ${safeFormat(rollRateMaxAbs, 1)} °/s. ` +
                `Aunque el vehículo mantuvo margen de seguridad, el evento requiere atención. ` +
                `La estabilidad se vio comprometida por la combinación de maniobra (curva/corrección) y posibles irregularidades del terreno. ` +
                `Se recomienda anticipar estas situaciones y moderar la velocidad en zonas críticas.\n`
            );
        } else if (category.includes('Leve') || category.includes('🟢')) {
            technicalText = (
                `**Interpretación técnica (🟢 RIESGO LEVE)**: Evento transitorio con SI descendiendo a ${safeFormat(siMinPct, 0)}%. ` +
                `La inclinación lateral fue moderada (${safeFormat(rollMaxAbs, 1)}° hacia la ${rollDirection}), ` +
                `y las velocidades angulares controladas (${safeFormat(rollRateMaxAbs, 1)} °/s). ` +
                `El sistema mostró comportamiento estable con recuperación natural. ` +
                `Representa una situación normal de conducción con maniobras típicas (curvas suaves, correcciones menores). ` +
                `No requiere acción correctiva, pero sirve como referencia de los límites operacionales seguros.\n`
            );
        } else {
            technicalText = (
                `**Interpretación técnica**: Caída del SI hasta ${safeFormat(siMinPct, 0)}% ` +
                `con inclinación lateral de ${safeFormat(rollMaxAbs, 1)}° y dinamismo moderado. ` +
                `El patrón es compatible con maniobra exigente y/o irregularidad de la calzada.\n`
            );
        }
        
        sections.push(technicalText);
    }

    // 5. NIVEL DE RIESGO + MÉTRICAS
    if (includeRisk) {
        let riskSection = (
            `**Nivel de riesgo estimado**: **${riskLevel.toUpperCase()}** (SI mínimo ≈ ${safeFormat(siMinPct, 0)}%)\n` +
            `**Métricas clave**:\n` +
            `- Inclinación lateral máx: ${safeFormat(rollMaxAbs, 1)}°\n` +
            `- Aceleración lateral máx: ${safeFormat(ayMaxAbsG, 2)}g\n` +
            `- Velocidad angular máx (yaw): ${safeFormat(rollRateMaxAbs, 1)} °/s\n` +
            `- Cabeceo máx: ${safeFormat(pitchMaxAbs, 1)}°\n`
        );

        if (azMax !== undefined && azMax !== null) {
            riskSection += `- Aceleración vertical máx: ${safeFormat(azMax, 0)} mg\n`;
        }

        if (accmagMax !== undefined && accmagMax !== null) {
            riskSection += `- Magnitud de aceleración máx: ${safeFormat(accmagMax, 0)} mg\n`;
        }

        sections.push(riskSection);
    }

    // 6. ¿POR QUÉ NO SE VOLCÓ?
    if (includeRecovery) {
        const recoveryReasons = [
            'se observa tendencia clara de recuperación del SI tras el mínimo',
            'la inclinación lateral disminuye después del pico de apoyo',
            'probable reducción de velocidad y suavizado del volante tras el mínimo',
            'adherencia suficiente del firme y reparto de cargas dentro del límite del vehículo'
        ];

        sections.push(
            `**¿Por qué no se volcó el vehículo?**: ${recoveryReasons.join('; ')}.\n`
        );
    }

    // 7. RECOMENDACIONES
    if (includeRecommendations) {
        sections.push(
            `**Recomendaciones**: Reducir velocidad **antes** de la curva, trazar con **volante progresivo** ` +
            `evitando correcciones bruscas, mantener neumáticos en buen estado y prever baches o juntas ` +
            `que puedan coincidir con el máximo apoyo lateral.\n`
        );
    }

    return sections.join('\n');
}

/**
 * Genera comentario para análisis de velocidad
 */
export function generateSpeedComment(
    excessCount: number,
    maxExcess: number,
    avgSpeed: number,
    maxSpeed: number,
    justifiedCount?: number
): string {
    const sections: string[] = [];

    sections.push(
        `**Análisis de Velocidad**: Se detectaron **${excessCount} exceso(s) de velocidad** ` +
        `con un máximo de **${safeFormat(maxExcess, 1)} km/h** por encima del límite. ` +
        `La velocidad promedio fue de **${safeFormat(avgSpeed, 1)} km/h** ` +
        `y la máxima registrada de **${safeFormat(maxSpeed, 1)} km/h**.\n`
    );

    if (justifiedCount !== undefined && justifiedCount > 0) {
        sections.push(
            `**Excesos justificados**: ${justifiedCount} de ${excessCount} excesos fueron clasificados como justificados ` +
            `(emergencias, adelantamientos seguros, etc.).\n`
        );
    }

    if (excessCount > 10) {
        sections.push(
            `**Interpretación**: El número elevado de excesos indica un patrón de conducción que requiere atención. ` +
            `Se recomienda revisar las zonas donde se concentran los excesos y considerar medidas correctivas.\n`
        );
    } else if (excessCount > 0) {
        sections.push(
            `**Interpretación**: Los excesos detectados son esporádicos. Se recomienda mantener la atención ` +
            `en las zonas identificadas y respetar los límites de velocidad establecidos.\n`
        );
    } else {
        sections.push(
            `**Interpretación**: No se detectaron excesos de velocidad. La conducción se mantuvo dentro de los límites establecidos.\n`
        );
    }

    sections.push(
        `**Recomendaciones**: ` +
        `- Respetar siempre los límites de velocidad establecidos\n` +
        `- Anticipar reducciones de velocidad en zonas urbanas y escolares\n` +
        `- Considerar condiciones meteorológicas y del tráfico\n` +
        `- En emergencias, evaluar la justificación del exceso antes de realizarlo\n`
    );

    return sections.join('\n');
}

/**
 * Genera comentario para análisis de puntos negros
 */
export function generateBlackSpotsComment(
    totalSpots: number,
    totalEvents: number,
    graveSpots: number,
    location?: string
): string {
    const sections: string[] = [];

    sections.push(
        `**Análisis de Puntos Negros**: Se identificaron **${totalSpots} zona(s) crítica(s)** ` +
        `con un total de **${totalEvents} evento(s)** de inestabilidad. ` +
        `De estas zonas, **${graveSpots} presentan eventos graves** que requieren atención prioritaria.\n`
    );

    if (location) {
        sections.push(`**Ubicación**: ${location}\n`);
    }

    if (graveSpots > 0) {
        sections.push(
            `**Interpretación**: La presencia de zonas con eventos graves indica áreas de alto riesgo ` +
            `que requieren medidas correctivas inmediatas. Estas zonas pueden estar relacionadas con ` +
            `características del firme, geometría de la vía, o patrones de tráfico específicos.\n`
        );
    } else if (totalSpots > 5) {
        sections.push(
            `**Interpretación**: El número de zonas críticas identificadas es moderado. ` +
            `Se recomienda un análisis detallado de cada zona para identificar causas comunes.\n`
        );
    } else {
        sections.push(
            `**Interpretación**: El número de zonas críticas es bajo, lo que indica una operación ` +
            `generalmente segura. Las zonas identificadas pueden requerir atención preventiva.\n`
        );
    }

    sections.push(
        `**Recomendaciones**:\n` +
        `- Revisar las características del firme en las zonas identificadas\n` +
        `- Considerar señalización adicional o medidas de calmado de tráfico\n` +
        `- Formar a los conductores sobre las zonas de mayor riesgo\n` +
        `- Implementar monitoreo continuo de estas zonas\n`
    );

    return sections.join('\n');
}

/**
 * Genera comentario para análisis de recorridos
 */
export function generateRouteComment(
    distance: number,
    duration: number,
    avgSpeed: number,
    efficiency: number,
    eventsCount: number
): string {
    const sections: string[] = [];

    const durationHours = duration / 3600;
    const efficiencyPct = efficiency * 100;

    sections.push(
        `**Análisis del Recorrido**: El recorrido cubrió una distancia de **${safeFormat(distance, 2)} km** ` +
        `en un tiempo de **${safeFormat(durationHours, 2)} horas**, ` +
        `con una velocidad promedio de **${safeFormat(avgSpeed, 1)} km/h**. ` +
        `Se registraron **${eventsCount} evento(s)** de inestabilidad durante el recorrido.\n`
    );

    sections.push(
        `**Eficiencia**: La eficiencia del recorrido se estima en **${safeFormat(efficiencyPct, 1)}%**. ` +
        `Este valor considera la relación entre distancia recorrida, tiempo empleado y eventos registrados.\n`
    );

    if (efficiencyPct > 80) {
        sections.push(
            `**Interpretación**: El recorrido muestra una alta eficiencia, con buena relación entre ` +
            `distancia y tiempo, y pocos eventos de inestabilidad. La conducción fue eficiente y segura.\n`
        );
    } else if (efficiencyPct > 60) {
        sections.push(
            `**Interpretación**: El recorrido muestra una eficiencia moderada. Se recomienda revisar ` +
            `los patrones de conducción y las rutas utilizadas para mejorar la eficiencia.\n`
        );
    } else {
        sections.push(
            `**Interpretación**: El recorrido muestra una eficiencia baja. Se recomienda un análisis ` +
            `detallado de los factores que afectan la eficiencia, como rutas, velocidad y eventos de inestabilidad.\n`
        );
    }

    if (eventsCount > 5) {
        sections.push(
            `**Atención**: El número de eventos registrados es elevado. Se recomienda revisar ` +
            `las condiciones de conducción y considerar medidas correctivas.\n`
        );
    }

    sections.push(
        `**Recomendaciones**:\n` +
        `- Optimizar rutas para reducir tiempo y distancia innecesarios\n` +
        `- Mantener velocidades adecuadas según condiciones del tráfico y la vía\n` +
        `- Anticipar y evitar zonas con alto número de eventos\n` +
        `- Revisar patrones de conducción para mejorar eficiencia y seguridad\n`
    );

    return sections.join('\n');
}

/**
 * Servicio principal exportado
 */
export const ReportCommentService = {
    classifyRiskLevel,
    safeFormat,
    generateEventComment,
    generateSpeedComment,
    generateBlackSpotsComment,
    generateRouteComment
};

