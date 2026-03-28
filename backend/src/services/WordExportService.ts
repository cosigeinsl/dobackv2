/**
 * Servicio de Exportación a Word (.docx)
 * 
 * Genera reportes en formato Word con gráficas embebidas
 * Basado en el GENERADOR INFORMES (app.py)
 */

import { Document, FileChild, HeadingLevel, ImageRun, Packer, Paragraph, Table, TableCell, TableRow, TextRun, WidthType } from 'docx';
import * as fs from 'fs/promises';
import * as path from 'path';
import { logger } from '../utils/logger';
import { formatFullDate, generateReportId, getSystemVersion } from '../utils/report/getSystemVersion';

export interface WordReportConfig {
    title: string;
    client?: string;
    vehicle?: string;
    author?: string;
    date?: Date;
    organizationId: string;
    sessionId?: string;
    vehicleIds?: string[];
    dateRange?: { from: Date; to: Date };
}

export interface OperationalMetrics {
    totalDistanceKm: number;
    totalDurationSeconds: number;
    avgSpeed: number;
    maxSpeed: number;
    rotativoTimeSeconds: number;
    rotativoPercentage: number;
    segments?: Array<Record<string, unknown>>;
}

export interface WordReportData {
    summary: {
        totalSamples: number;
        minStability: number;
        avgStability: number;
        totalEvents: number;
        criticalEvents: number;
        operationalMetrics?: OperationalMetrics;
    };
    criticalPoints?: Array<{
        timestamp: Date;
        stability: number;
        lat?: number;
        lon?: number;
        type?: string;
    }>;
    charts?: Array<{
        path: string;
        title: string;
        description?: string;
    }>;
    maps?: Array<{
        path: string;
        title: string;
        description?: string;
    }>;
    narratives?: Array<{
        sessionId: string;
        narratives: Array<{
            timestamp: string;
            text: string;
            type: string;
        }>;
    }>;
    // ✅ NUEVO: Análisis IA
    aiAnalysis?: {
        executiveSummary: {
            overview: string;
            keyFindings: string[];
            riskAssessment: {
                level: string;
                description: string;
                factors: string[];
            };
            performance: {
                score: number;
                description: string;
                strengths: string[];
                weaknesses: string[];
            };
        };
        recommendations: Array<{
            priority: string;
            category: string;
            title: string;
            description: string;
            impact: string;
            actionable: string[];
        }>;
        patternInsights: Array<{
            detected: boolean;
            type: string;
            description: string;
            evidence: string[];
            recommendation: string;
        }>;
    };
}

export class WordExportService {
    /**
     * Genera un reporte Word (.docx) con gráficas
     */
    static async generateWordReport(
        config: WordReportConfig,
        data: WordReportData
    ): Promise<{ filePath: string; size: number }> {
        try {
            logger.info('Iniciando generación de reporte Word', {
                title: config.title,
                sessionId: config.sessionId
            });

            // Crear directorio de reportes si no existe
            const reportsDir = process.env.REPORTS_DIR || path.resolve('./reports');
            await fs.mkdir(reportsDir, { recursive: true });

            // Construir gráficas (async)
            const chartsElements = data.charts && data.charts.length > 0
                ? await this.buildCharts(data.charts)
                : [];

            // Construir mapas (async)
            const mapsElements = data.maps && data.maps.length > 0
                ? await this.buildMaps(data.maps)
                : [];

            // Construir narrativas
            const narrativesElements = data.narratives && data.narratives.length > 0
                ? this.buildNarratives(data.narratives)
                : [];

            // ✅ NUEVO: Obtener metadatos del sistema
            const systemVersion = getSystemVersion();
            const reportId = config.sessionId ? generateReportId() : generateReportId();
            const generatedAt = config.date || new Date();
            const fullDate = formatFullDate(generatedAt);

            // Construir documento Word
            const doc = new Document({
                sections: [
                    {
                        children: ([
                            // ✅ MEJORA: Portada profesional
                            new Paragraph({
                                text: config.title,
                                heading: HeadingLevel.TITLE,
                                spacing: { after: 200 }
                            }),

                            // ✅ NUEVO: Metadatos del sistema
                            new Paragraph({
                                text: 'INFORMACIÓN DEL REPORTE',
                                heading: HeadingLevel.HEADING_2,
                                spacing: { before: 200, after: 100 }
                            }),
                            new Paragraph({
                                children: [
                                    new TextRun({ text: 'Versión del Software: ', bold: true }),
                                    new TextRun({ text: systemVersion.full })
                                ]
                            }),
                            new Paragraph({
                                children: [
                                    new TextRun({ text: 'Fecha de Generación: ', bold: true }),
                                    new TextRun({ text: fullDate })
                                ]
                            }),
                            new Paragraph({
                                children: [
                                    new TextRun({ text: 'ID del Reporte: ', bold: true }),
                                    new TextRun({ text: reportId })
                                ]
                            }),

                            // Metadatos originales
                            ...this.buildMetadata(config),

                            // Resumen
                            new Paragraph({
                                text: 'Resumen',
                                heading: HeadingLevel.HEADING_1,
                                spacing: { before: 400, after: 200 }
                            }),

                            ...this.buildSummary(data.summary),

                            // Puntos críticos (si existen)
                            ...(data.criticalPoints && data.criticalPoints.length > 0
                                ? [
                                    new Paragraph({
                                        text: 'Puntos Críticos (Menor Estabilidad)',
                                        heading: HeadingLevel.HEADING_1,
                                        spacing: { before: 400, after: 200 }
                                    }),
                                    ...this.buildCriticalPointsTable(data.criticalPoints)
                                ]
                                : []),

                            // Gráficas (si existen)
                            ...(chartsElements.length > 0
                                ? [
                                    new Paragraph({
                                        text: 'Gráficas',
                                        heading: HeadingLevel.HEADING_1,
                                        spacing: { before: 400, after: 200 }
                                    }),
                                    ...chartsElements
                                ]
                                : []),

                            // Mapas (si existen)
                            ...(mapsElements.length > 0
                                ? [
                                    new Paragraph({
                                        text: 'Mapas',
                                        heading: HeadingLevel.HEADING_1,
                                        spacing: { before: 400, after: 200 }
                                    }),
                                    ...mapsElements
                                ]
                                : []),

                            // ✅ NUEVO: Análisis IA (si existe)
                            ...(data.aiAnalysis
                                ? this.buildAIAnalysis(data.aiAnalysis)
                                : []),

                            // Narrativas (si existen)
                            ...(narrativesElements.length > 0
                                ? [
                                    new Paragraph({
                                        text: 'Análisis Narrativo',
                                        heading: HeadingLevel.HEADING_1,
                                        spacing: { before: 400, after: 200 }
                                    }),
                                    ...narrativesElements
                                ]
                                : [])
                        ] as FileChild[])
                    }
                ]
            });

            // Generar archivo
            const fileName = `reporte-${config.sessionId || Date.now()}-${Date.now()}.docx`;
            const filePath = path.join(reportsDir, fileName);

            const buffer = await Packer.toBuffer(doc);
            await fs.writeFile(filePath, buffer);

            const stats = await fs.stat(filePath);

            logger.info('Reporte Word generado exitosamente', {
                filePath,
                size: stats.size,
                sessionId: config.sessionId
            });

            return { filePath, size: stats.size };
        } catch (error) {
            logger.error('Error generando reporte Word', {
                error: error instanceof Error ? error.message : String(error),
                config
            });
            throw error;
        }
    }

    /**
     * Construye sección de metadatos
     */
    private static buildMetadata(config: WordReportConfig): Paragraph[] {
        const paragraphs: Paragraph[] = [];

        if (config.client) {
            paragraphs.push(
                new Paragraph({
                    children: [
                        new TextRun({ text: 'Cliente/Proyecto: ', bold: true }),
                        new TextRun({ text: config.client })
                    ]
                })
            );
        }

        if (config.vehicle) {
            paragraphs.push(
                new Paragraph({
                    children: [
                        new TextRun({ text: 'Vehículo: ', bold: true }),
                        new TextRun({ text: config.vehicle })
                    ]
                })
            );
        }

        if (config.author) {
            paragraphs.push(
                new Paragraph({
                    children: [
                        new TextRun({ text: 'Autor: ', bold: true }),
                        new TextRun({ text: config.author })
                    ]
                })
            );
        }

        paragraphs.push(
            new Paragraph({
                children: [
                    new TextRun({ text: 'Fecha: ', bold: true }),
                    new TextRun({ text: (config.date || new Date()).toLocaleDateString('es-ES') })
                ],
                spacing: { after: 400 }
            })
        );

        return paragraphs;
    }

    /**
     * Construye sección de resumen
     */
    private static buildSummary(summary: WordReportData['summary']): Paragraph[] {
        const paragraphs: Paragraph[] = [
            new Paragraph({
                text: 'Métricas de Estabilidad',
                heading: HeadingLevel.HEADING_2,
                spacing: { before: 200, after: 100 }
            }),
            new Paragraph({
                children: [
                    new TextRun({ text: 'Muestras: ', bold: true }),
                    new TextRun({ text: summary.totalSamples.toString() })
                ]
            }),
            new Paragraph({
                children: [
                    new TextRun({ text: 'Índice de estabilidad (mínimo): ', bold: true }),
                    new TextRun({ text: summary.minStability.toFixed(3) })
                ]
            }),
            new Paragraph({
                children: [
                    new TextRun({ text: 'Índice de estabilidad (media): ', bold: true }),
                    new TextRun({ text: summary.avgStability.toFixed(3) })
                ]
            }),
            new Paragraph({
                children: [
                    new TextRun({ text: 'Total de eventos: ', bold: true }),
                    new TextRun({ text: summary.totalEvents.toString() })
                ]
            }),
            new Paragraph({
                children: [
                    new TextRun({ text: 'Eventos críticos: ', bold: true }),
                    new TextRun({ text: summary.criticalEvents.toString() })
                ],
                spacing: { after: 200 }
            })
        ];

        // ✅ NUEVO: Añadir métricas operativas si están disponibles
        if (summary.operationalMetrics) {
            const opMetrics = summary.operationalMetrics;
            paragraphs.push(
                new Paragraph({
                    text: 'Métricas Operativas',
                    heading: HeadingLevel.HEADING_2,
                    spacing: { before: 200, after: 100 }
                }),
                new Paragraph({
                    children: [
                        new TextRun({ text: 'Distancia total: ', bold: true }),
                        new TextRun({ text: `${opMetrics.totalDistanceKm.toFixed(2)} km` })
                    ]
                }),
                new Paragraph({
                    children: [
                        new TextRun({ text: 'Duración total: ', bold: true }),
                        new TextRun({ text: this.formatDuration(opMetrics.totalDurationSeconds) })
                    ]
                }),
                new Paragraph({
                    children: [
                        new TextRun({ text: 'Velocidad promedio: ', bold: true }),
                        new TextRun({ text: `${opMetrics.avgSpeed.toFixed(1)} km/h` })
                    ]
                }),
                new Paragraph({
                    children: [
                        new TextRun({ text: 'Velocidad máxima: ', bold: true }),
                        new TextRun({ text: `${opMetrics.maxSpeed.toFixed(1)} km/h` })
                    ]
                }),
                new Paragraph({
                    children: [
                        new TextRun({ text: 'Tiempo con rotativo: ', bold: true }),
                        new TextRun({ text: `${opMetrics.rotativoPercentage.toFixed(1)}%` })
                    ]
                })
            );

            // Añadir segmentos operativos si están disponibles
            if (opMetrics.segments && opMetrics.segments.length > 0) {
                paragraphs.push(
                    new Paragraph({
                        text: 'Distribución por Clave Operativa',
                        heading: HeadingLevel.HEADING_3,
                        spacing: { before: 200, after: 100 }
                    })
                );

                for (const segment of opMetrics.segments) {
                    const seg = segment as { nombre: string; duracionSegundos: number; percentage: number };
                    paragraphs.push(
                        new Paragraph({
                            children: [
                                new TextRun({ text: `${seg.nombre}: `, bold: true }),
                                new TextRun({ text: this.formatDuration(seg.duracionSegundos) }),
                                new TextRun({ text: ` (${seg.percentage.toFixed(1)}%)` })
                            ]
                        })
                    );
                }
            }
        }

        return paragraphs;
    }

    /**
     * Formatea duración en segundos a formato legible
     */
    private static formatDuration(seconds: number): string {
        const hours = Math.floor(seconds / 3600);
        const mins = Math.floor((seconds % 3600) / 60);
        const secs = Math.floor(seconds % 60);

        if (hours > 0) {
            return `${hours}h ${mins}m ${secs}s`;
        } else if (mins > 0) {
            return `${mins}m ${secs}s`;
        } else {
            return `${secs}s`;
        }
    }

    /**
     * ✅ MEJORA: Construye tablas de puntos críticos separadas por severidad
     */
    private static buildCriticalPointsTable(
        points: WordReportData['criticalPoints']
    ): (Paragraph | Table)[] {
        if (!points || points.length === 0) {
            return [];
        }

        const elements: (Paragraph | Table)[] = [];

        // Agrupar por severidad (si está disponible en los datos)
        // Nota: Los puntos críticos ya vienen filtrados, pero podemos agruparlos mejor
        const gravePoints = points.filter((p) => { const q = p as { severity?: string; severidad?: string }; return (q.severity || '').toUpperCase() === 'GRAVE' || (q.severidad || '').toUpperCase() === 'GRAVE'; });
        const moderadaPoints = points.filter((p) => { const q = p as { severity?: string; severidad?: string }; return (q.severity || '').toUpperCase() === 'MODERADA' || (q.severidad || '').toUpperCase() === 'MODERADA'; });
        const otherPoints = points.filter((p) => {
            const q = p as { severity?: string; severidad?: string };
            const sev = (q.severity || q.severidad || '').toUpperCase();
            return sev !== 'GRAVE' && sev !== 'MODERADA';
        });

        // Renderizar tabla de GRAVES
        if (gravePoints.length > 0) {
            elements.push(
                new Paragraph({
                    text: `Eventos Críticos - Graves (${gravePoints.length})`,
                    heading: HeadingLevel.HEADING_2,
                    spacing: { before: 200, after: 100 }
                }),
                ...this.buildEventsTable(gravePoints, 'Graves')
            );
        }

        // Renderizar tabla de MODERADAS
        if (moderadaPoints.length > 0) {
            elements.push(
                new Paragraph({
                    text: `Eventos Críticos - Moderados (${moderadaPoints.length})`,
                    heading: HeadingLevel.HEADING_2,
                    spacing: { before: 200, after: 100 }
                }),
                ...this.buildEventsTable(moderadaPoints, 'Moderadas')
            );
        }

        // Renderizar otros si existen
        if (otherPoints.length > 0) {
            elements.push(
                new Paragraph({
                    text: `Otros Eventos (${otherPoints.length})`,
                    heading: HeadingLevel.HEADING_2,
                    spacing: { before: 200, after: 100 }
                }),
                ...this.buildEventsTable(otherPoints, 'Otros')
            );
        }

        // Si no hay agrupación, usar tabla única
        if (elements.length === 0) {
            return this.buildEventsTable(points, 'Todos');
        }

        return elements;
    }

    /**
     * ✅ NUEVO: Construye tabla de eventos
     */
    private static buildEventsTable(
        points: WordReportData['criticalPoints'],
        title: string
    ): (Paragraph | Table)[] {
        if (!points || points.length === 0) {
            return [];
        }

        const rows = points.map((point, index) => {
            const cells = [
                new TableCell({
                    children: [new Paragraph(String(index + 1))],
                    width: { size: 8, type: WidthType.PERCENTAGE }
                }),
                new TableCell({
                    children: [new Paragraph(point.timestamp.toLocaleString('es-ES', {
                        day: '2-digit',
                        month: '2-digit',
                        year: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                        second: '2-digit'
                    }))],
                    width: { size: 25, type: WidthType.PERCENTAGE }
                }),
                new TableCell({
                    children: [new Paragraph(point.stability.toFixed(3))],
                    width: { size: 15, type: WidthType.PERCENTAGE }
                }),
                new TableCell({
                    children: [new Paragraph(point.type || 'N/A')],
                    width: { size: 20, type: WidthType.PERCENTAGE }
                }),
                new TableCell({
                    children: [
                        new Paragraph(
                            point.lat && point.lon
                                ? `${point.lat.toFixed(4)}, ${point.lon.toFixed(4)}`
                                : 'N/A'
                        )
                    ],
                    width: { size: 32, type: WidthType.PERCENTAGE }
                })
            ];

            return new TableRow({ children: cells });
        });

        const headerRow = new TableRow({
            children: [
                new TableCell({
                    children: [new Paragraph('#')],
                    width: { size: 8, type: WidthType.PERCENTAGE }
                }),
                new TableCell({
                    children: [new Paragraph('Fecha y Hora')],
                    width: { size: 25, type: WidthType.PERCENTAGE }
                }),
                new TableCell({
                    children: [new Paragraph('Estabilidad (SI)')],
                    width: { size: 15, type: WidthType.PERCENTAGE }
                }),
                new TableCell({
                    children: [new Paragraph('Tipo de Evento')],
                    width: { size: 20, type: WidthType.PERCENTAGE }
                }),
                new TableCell({
                    children: [new Paragraph('Ubicación (Lat, Lon)')],
                    width: { size: 32, type: WidthType.PERCENTAGE }
                })
            ]
        });

        return [
            new Table({
                rows: [headerRow, ...rows],
                width: { size: 100, type: WidthType.PERCENTAGE }
            })
        ];
    }

    /**
     * ✅ NUEVO: Construye sección de análisis IA
     */
    private static buildAIAnalysis(aiAnalysis: {
        executiveSummary: {
            overview: string;
            keyFindings: string[];
            riskAssessment: {
                level: string;
                description: string;
                factors: string[];
            };
            performance: {
                score: number;
                description: string;
                strengths: string[];
                weaknesses: string[];
            };
        };
        recommendations: Array<{
            priority: string;
            category: string;
            title: string;
            description: string;
            impact: string;
            actionable: string[];
        }>;
        patternInsights: Array<{
            detected: boolean;
            type: string;
            description: string;
            evidence: string[];
            recommendation: string;
        }>;
    }): Paragraph[] {
        const elements: Paragraph[] = [];

        // Título principal
        elements.push(
            new Paragraph({
                text: 'Análisis Inteligente',
                heading: HeadingLevel.HEADING_1,
                spacing: { before: 400, after: 200 }
            })
        );

        // Resumen Ejecutivo
        elements.push(
            new Paragraph({
                text: 'Resumen Ejecutivo',
                heading: HeadingLevel.HEADING_2,
                spacing: { before: 300, after: 100 }
            }),
            new Paragraph({
                text: aiAnalysis.executiveSummary.overview,
                spacing: { after: 200 }
            })
        );

        // Hallazgos Clave
        if (aiAnalysis.executiveSummary.keyFindings.length > 0) {
            elements.push(
                new Paragraph({
                    text: 'Hallazgos Clave',
                    heading: HeadingLevel.HEADING_3,
                    spacing: { before: 200, after: 100 }
                })
            );

            aiAnalysis.executiveSummary.keyFindings.forEach(finding => {
                elements.push(
                    new Paragraph({
                        children: [
                            new TextRun({ text: '• ', bold: true }),
                            new TextRun({ text: finding })
                        ],
                        spacing: { after: 100 }
                    })
                );
            });
        }

        // Evaluación de Riesgo
        elements.push(
            new Paragraph({
                text: 'Evaluación de Riesgo',
                heading: HeadingLevel.HEADING_3,
                spacing: { before: 200, after: 100 }
            }),
            new Paragraph({
                children: [
                    new TextRun({ text: 'Nivel: ', bold: true }),
                    new TextRun({
                        text: aiAnalysis.executiveSummary.riskAssessment.level.toUpperCase(),
                        color: aiAnalysis.executiveSummary.riskAssessment.level === 'critical' ? 'DC2626' :
                            aiAnalysis.executiveSummary.riskAssessment.level === 'high' ? 'FB923C' :
                                aiAnalysis.executiveSummary.riskAssessment.level === 'medium' ? 'EAB308' : '22C55E'
                    })
                ],
                spacing: { after: 100 }
            }),
            new Paragraph({
                text: aiAnalysis.executiveSummary.riskAssessment.description,
                spacing: { after: 200 }
            })
        );

        // Desempeño
        elements.push(
            new Paragraph({
                text: 'Desempeño',
                heading: HeadingLevel.HEADING_3,
                spacing: { before: 200, after: 100 }
            }),
            new Paragraph({
                children: [
                    new TextRun({ text: 'Puntuación: ', bold: true }),
                    new TextRun({ text: `${aiAnalysis.executiveSummary.performance.score}/100` })
                ],
                spacing: { after: 100 }
            }),
            new Paragraph({
                text: aiAnalysis.executiveSummary.performance.description,
                spacing: { after: 200 }
            })
        );

        // Recomendaciones
        if (aiAnalysis.recommendations.length > 0) {
            elements.push(
                new Paragraph({
                    text: 'Recomendaciones',
                    heading: HeadingLevel.HEADING_2,
                    spacing: { before: 400, after: 200 }
                })
            );

            aiAnalysis.recommendations.forEach(rec => {
                elements.push(
                    new Paragraph({
                        children: [
                            new TextRun({
                                text: `${rec.priority.toUpperCase()} - ${rec.category.toUpperCase()}: ${rec.title}`,
                                bold: true,
                                color: rec.priority === 'high' ? 'DC2626' :
                                    rec.priority === 'medium' ? 'FB923C' : 'EAB308'
                            })
                        ],
                        spacing: { after: 100 }
                    }),
                    new Paragraph({
                        text: rec.description,
                        spacing: { after: 100 }
                    }),
                    new Paragraph({
                        children: [
                            new TextRun({ text: 'Impacto: ', bold: true }),
                            new TextRun({ text: rec.impact })
                        ],
                        spacing: { after: 100 }
                    })
                );

                if (rec.actionable.length > 0) {
                    elements.push(
                        new Paragraph({
                            text: 'Acciones:',
                            heading: HeadingLevel.HEADING_4,
                            spacing: { before: 100, after: 100 }
                        })
                    );

                    rec.actionable.forEach(action => {
                        elements.push(
                            new Paragraph({
                                children: [
                                    new TextRun({ text: '• ', bold: true }),
                                    new TextRun({ text: action })
                                ],
                                spacing: { after: 50 }
                            })
                        );
                    });
                }

                elements.push(new Paragraph({ text: '', spacing: { after: 200 } }));
            });
        }

        // Insights de Patrones
        if (aiAnalysis.patternInsights.length > 0) {
            elements.push(
                new Paragraph({
                    text: 'Insights de Patrones Detectados',
                    heading: HeadingLevel.HEADING_2,
                    spacing: { before: 400, after: 200 }
                })
            );

            aiAnalysis.patternInsights.forEach(insight => {
                elements.push(
                    new Paragraph({
                        children: [
                            new TextRun({ text: `${insight.type.toUpperCase()}: `, bold: true }),
                            new TextRun({ text: insight.description })
                        ],
                        spacing: { after: 100 }
                    })
                );

                if (insight.evidence.length > 0) {
                    elements.push(
                        new Paragraph({
                            text: 'Evidencia:',
                            heading: HeadingLevel.HEADING_4,
                            spacing: { before: 100, after: 100 }
                        })
                    );

                    insight.evidence.forEach(evidence => {
                        elements.push(
                            new Paragraph({
                                children: [
                                    new TextRun({ text: '  • ', bold: true }),
                                    new TextRun({ text: evidence })
                                ],
                                spacing: { after: 50 }
                            })
                        );
                    });
                }

                elements.push(
                    new Paragraph({
                        children: [
                            new TextRun({ text: 'Recomendación: ', bold: true, italics: true }),
                            new TextRun({ text: insight.recommendation, italics: true })
                        ],
                        spacing: { after: 200 }
                    })
                );
            });
        }

        return elements;
    }

    /**
     * Construye sección de gráficas con imágenes embebidas
     */
    private static async buildCharts(charts: WordReportData['charts']): Promise<(Paragraph | ImageRun)[]> {
        if (!charts || charts.length === 0) {
            return [];
        }

        const elements: (Paragraph | ImageRun)[] = [];

        for (const chart of charts) {
            // Título
            if (chart.description) {
                elements.push(
                    new Paragraph({
                        text: chart.title,
                        heading: HeadingLevel.HEADING_2,
                        spacing: { before: 300, after: 100 }
                    }),
                    new Paragraph({
                        text: chart.description,
                        spacing: { after: 200 }
                    })
                );
            } else {
                elements.push(
                    new Paragraph({
                        text: chart.title,
                        heading: HeadingLevel.HEADING_2,
                        spacing: { before: 300, after: 200 }
                    })
                );
            }

            // Leer imagen y embebidas
            try {
                const imageBuffer = await fs.readFile(chart.path);
                elements.push(
                    new Paragraph({
                        children: [
                            new ImageRun({
                                data: imageBuffer,
                                transformation: {
                                    width: 600,
                                    height: 400
                                }
                            })
                        ],
                        spacing: { after: 200 }
                    })
                );
            } catch (error) {
                logger.warn('Error leyendo gráfica para Word', {
                    path: chart.path,
                    error: error instanceof Error ? error.message : String(error)
                });
                // Continuar sin la imagen si hay error
            }
        }

        return elements;
    }

    /**
     * Construye sección de mapas con imágenes embebidas
     */
    private static async buildMaps(maps: WordReportData['maps']): Promise<(Paragraph | ImageRun)[]> {
        if (!maps || maps.length === 0) {
            return [];
        }

        const elements: (Paragraph | ImageRun)[] = [];

        for (const map of maps) {
            // Título
            if (map.description) {
                elements.push(
                    new Paragraph({
                        text: map.title,
                        heading: HeadingLevel.HEADING_2,
                        spacing: { before: 300, after: 100 }
                    }),
                    new Paragraph({
                        text: map.description,
                        spacing: { after: 200 }
                    })
                );
            } else {
                elements.push(
                    new Paragraph({
                        text: map.title,
                        heading: HeadingLevel.HEADING_2,
                        spacing: { before: 300, after: 200 }
                    })
                );
            }

            // Leer imagen y embebidas
            try {
                const imageBuffer = await fs.readFile(map.path);
                elements.push(
                    new Paragraph({
                        children: [
                            new ImageRun({
                                data: imageBuffer,
                                transformation: {
                                    width: 600,
                                    height: 400
                                }
                            })
                        ],
                        spacing: { after: 200 }
                    })
                );
            } catch (error) {
                logger.warn('Error leyendo mapa para Word', {
                    path: map.path,
                    error: error instanceof Error ? error.message : String(error)
                });
                // Continuar sin la imagen si hay error
            }
        }

        return elements;
    }

    /**
     * Construye sección de narrativas
     */
    private static buildNarratives(narratives: WordReportData['narratives']): Paragraph[] {
        if (!narratives || narratives.length === 0) {
            return [];
        }

        const elements: Paragraph[] = [];

        for (const sessionNarratives of narratives) {
            for (const narrative of sessionNarratives.narratives) {
                elements.push(
                    new Paragraph({
                        text: narrative.text,
                        spacing: { after: 100 }
                    })
                );
            }
        }

        return elements;
    }
}
