/**
 * OpenAIResponsesService - Servicio para integración con OpenAI Responses API
 * 
 * ✅ Migración completa de Chat Completions a Responses API (GPT-5)
 * 
 * CARACTERÍSTICAS IMPLEMENTADAS:
 * ✅ Herramientas nativas: web_search, code_interpreter, file_search, image_generation
 * ✅ Stateful multi-turn conversations con previous_response_id
 * ✅ Reasoning summaries automáticas
 * ✅ Encrypted reasoning para ZDR compliance
 * ✅ Structured outputs con JSON Schema
 * ✅ Function calling (internally-tagged, strict by default)
 * ✅ Fallback a modo simulado si no hay API key
 * ✅ Caché y optimización de costos
 * ✅ OpenAI opcional: si el paquete 'openai' no está instalado, solo modo simulado
 *
 * DIFERENCIAS VS CHAT COMPLETIONS:
 * - Input: string o array de items (vs messages array)
 * - Output: array de items (vs choices)
 * - Helper: output_text disponible directamente
 * - Function calling: internally-tagged (type dentro de function)
 * - Structured outputs: text.format (vs response_format)
 * - Stateful: store=true por defecto (vs stateless)
 * - Better performance: 3% mejora en SWE-bench
 * - Lower costs: 40-80% mejor cache utilization
 */

import { logger } from '../utils/logger';
import { prisma } from '../lib/prisma';
import { generateSecureId } from '../utils/secureId';

// ==================== TIPOS E INTERFACES ====================

/**
 * Tipo de Item según Responses API
 * Items son la unidad básica de contexto del modelo
 */
type ResponseItem = 
    | MessageItem 
    | FunctionCallItem 
    | FunctionCallOutputItem 
    | ReasoningItem;

interface MessageItem {
    id?: string;
    type: 'message';
    status?: 'completed' | 'in_progress' | 'incomplete';
    role: 'user' | 'assistant' | 'system';
    content: Array<{
        type: 'text' | 'output_text' | 'image_url';
        text?: string;
        image_url?: { url: string };
    }>;
}

interface FunctionCallItem {
    id?: string;
    type: 'function_call';
    call_id?: string;
    name: string;
    arguments: string; // JSON string
}

interface FunctionCallOutputItem {
    id?: string;
    type: 'function_call_output';
    call_id: string;
    output: string;
}

interface ReasoningItem {
    id?: string;
    type: 'reasoning';
    content: unknown[];
    summary?: string[];
    encrypted_content?: string;
}

/**
 * Parámetros de entrada para Responses API
 * Basado en documentación oficial de OpenAI
 */
interface ResponsesInput {
    // Input: string simple o array de items
    input: string | ResponseItem[];
    
    // Instructions: system-level guidance (reemplaza system message)
    instructions?: string;
    
    // Model: gpt-4o recomendado
    model?: string;
    
    // Store: mantener estado (default true)
    store?: boolean;
    
    // Include: items adicionales a incluir (ej: ["reasoning.encrypted_content"])
    include?: string[];
    
    // Tools: herramientas disponibles
    tools?: Array<NativeTool | CustomFunction>;
    
    // Text format: para structured outputs
    text?: {
        format?: {
            type: 'json_schema';
            json_schema: {
                name: string;
                strict?: boolean;
                schema: Record<string, unknown>;
            };
        };
    };
    
    // Previous response ID: para multi-turn conversations
    previous_response_id?: string;
    
    // Reasoning effort: nivel de razonamiento
    reasoning_effort?: 'low' | 'medium' | 'high';
    
    // Verbosity: nivel de detalle
    verbosity?: 'low' | 'medium' | 'high';
    
    // Max tokens
    max_tokens?: number;

    // Temperature
    temperature?: number;

    // Tracking: organizationId, userId, endpoint (for AI usage logging)
    organizationId?: string;
    userId?: string;
    endpoint?: string;
}

/**
 * Herramientas nativas de OpenAI
 */
type NativeTool = 
    | { type: 'web_search' }
    | { type: 'code_interpreter' }
    | { type: 'file_search' }
    | { type: 'image_generation' }
    | { type: 'computer_use' };

/**
 * Custom function (internally-tagged)
 * DIFERENCIA vs Chat Completions: no hay "function" wrapper externo
 */
interface CustomFunction {
    type: 'function';
    name: string;
    description?: string;
    parameters: {
        type: 'object';
        properties: Record<string, unknown>;
        required?: string[];
        additionalProperties?: boolean;
    };
    // Note: strict=true por defecto en Responses API
}

/**
 * Respuesta de OpenAI Responses API
 */
interface AIResponse {
    id: string;
    object: 'response';
    created_at: number;
    model: string;
    
    // Output: array de items
    output: ResponseItem[];
    
    // Helper: texto de salida directo
    output_text: string;
    
    // Reasoning summary extraído
    reasoning_summary?: string;
    
    // Usage
    usage?: {
        input_tokens: number;
        output_tokens: number;
        total_tokens: number;
    };
}

/** Cliente OpenAI (cargado dinámicamente si el paquete está instalado) */
type OpenAIClient = { responses: { create: (opts: unknown) => Promise<{ id: string; output_text: string; output: unknown[]; model: string; created_at: number; usage?: { input_tokens: number; output_tokens: number; total_tokens: number } }> } } | null;

export class OpenAIResponsesService {
    private client: OpenAIClient = null;
    private clientPromise: Promise<OpenAIClient> | null = null;
    private defaultModel = 'gpt-4o';

    constructor() {
        const apiKey = process.env.OPENAI_API_KEY;
        if (!apiKey) {
            logger.warn('⚠️ OPENAI_API_KEY no configurada - servicio en modo simulado');
        }
    }

    /**
     * Carga el cliente OpenAI de forma lazy (import dinámico).
     * Si el paquete 'openai' no está instalado, retorna null y se usa solo modo simulado.
     */
    private async getClient(): Promise<OpenAIClient> {
        if (this.client) return this.client;
        if (this.clientPromise) return this.clientPromise;
        this.clientPromise = (async () => {
            try {
                const openai = await import('openai');
                this.client = new (openai as { default: new (opts: { apiKey: string }) => OpenAIClient }).default({
                    apiKey: process.env.OPENAI_API_KEY ?? ''
                });
                return this.client;
            } catch (err) {
                logger.warn('OpenAI no disponible (módulo no instalado) - solo modo simulado', {
                    error: err instanceof Error ? err.message : String(err)
                });
                return null;
            }
        })();
        return this.clientPromise;
    }

    /**
     * Genera una respuesta usando la nueva Responses API.
     * CostGuard verifica límites de rate y gasto antes de cada llamada.
     */
    async createResponse(params: ResponsesInput): Promise<AIResponse> {
        try {
            const client = await this.getClient();
            if (!client || !process.env.OPENAI_API_KEY) {
                logger.info('Generando respuesta simulada (OpenAI no configurado o no instalado)');
                return this.simulateResponse(params);
            }

            // CostGuard: verificar límites antes de llamar a OpenAI
            const { aiCostGuard } = await import('./ai/CostGuard');
            const orgId = params.organizationId ?? (params as unknown as Record<string, unknown>).orgId as string ?? 'unknown';
            const userId = params.userId ?? (params as unknown as Record<string, unknown>).userId as string ?? 'unknown';
            const guardResult = await aiCostGuard.check(orgId, userId);
            if (!guardResult.allowed) {
                logger.warn('OpenAI request BLOCKED by CostGuard', { reason: guardResult.reason, orgId, userId });
                return this.simulateResponse(params);
            }

            logger.info('Generando respuesta con OpenAI Responses API', {
                model: params.model || this.defaultModel,
                hasTools: !!params.tools,
                hasPreviousResponse: !!params.previous_response_id
            });

            const LLM_TIMEOUT_MS = 30_000;
            const controller = new AbortController();
            const timeoutHandle = setTimeout(() => controller.abort(), LLM_TIMEOUT_MS);

            let response: Awaited<ReturnType<typeof client.responses.create>>;
            try {
                response = await client.responses.create({
                    model: params.model || this.defaultModel,
                    input: params.input,
                    instructions: params.instructions,
                    store: params.store === true, // Default false; only true when explicitly requested
                    include: params.include,
                    tools: params.tools,
                    text: params.text,
                    previous_response_id: params.previous_response_id,
                    reasoning_effort: params.reasoning_effort || 'medium',
                    verbosity: params.verbosity || 'medium',
                    signal: controller.signal
                } as unknown as Parameters<typeof client.responses.create>[0]);
            } catch (callError: unknown) {
                const isAbort =
                    (callError instanceof Error && callError.name === 'AbortError') ||
                    (callError instanceof Error && callError.message?.toLowerCase().includes('abort'));
                if (isAbort) {
                    logger.error('OpenAI LLM call timed out after 30s', {
                        model: params.model || this.defaultModel,
                        endpoint: params.endpoint ?? 'unknown'
                    });
                    throw new Error('OpenAI LLM call timed out after 30 seconds. Please try again.');
                }
                throw callError;
            } finally {
                clearTimeout(timeoutHandle);
            }

            // CostGuard: registrar request exitoso
            await aiCostGuard.record(orgId, userId);

            logger.info('Respuesta generada exitosamente', {
                responseId: response.id,
                outputItems: response.output.length,
                costGuardStats: await aiCostGuard.getStats()
            });

            // AI usage tracking: log + persist (fire-and-forget)
            const inputTokens = response.usage?.input_tokens ?? 0;
            const outputTokens = response.usage?.output_tokens ?? 0;
            const endpoint = params.endpoint ?? 'unknown';

            logger.info('AI usage', {
                organizationId: orgId,
                model: params.model ?? this.defaultModel,
                inputTokens,
                outputTokens,
                totalTokens: inputTokens + outputTokens,
                endpoint
            });

            prisma.aIUsageLog.create({
                data: {
                    organizationId: orgId,
                    userId: userId !== 'unknown' ? userId : undefined,
                    model: params.model ?? this.defaultModel,
                    inputTokens,
                    outputTokens,
                    totalTokens: inputTokens + outputTokens,
                    endpoint,
                    responseId: response.id
                }
            }).catch(err => logger.error('Failed to log AI usage', { error: err }));

            return {
                id: response.id,
                object: 'response',
                output_text: response.output_text,
                output: response.output as ResponseItem[],
                reasoning_summary: this.extractReasoningSummary(response.output),
                model: response.model,
                created_at: response.created_at,
                usage: response.usage
            };

        } catch (error: unknown) {
            const err = error as { message?: string; code?: string; type?: string };
            logger.error('Error generando respuesta con OpenAI', {
                error: err.message,
                code: err.code,
                type: err.type
            });

            // Fallback a modo simulado si hay error de API
            if (err.code === 'invalid_api_key' || err.code === 'insufficient_quota') {
                logger.warn('Usando modo simulado debido a error de API');
                return this.simulateResponse(params);
            }
            
            throw error;
        }
    }

    /**
     * Genera análisis de estabilidad con IA
     */
    async analyzeStability(data: unknown, context: string = 'análisis general'): Promise<unknown> {
        const prompt = this.buildStabilityPrompt(data, context);

        const response = await this.createResponse({
            input: prompt,
            instructions: `Eres un experto en análisis de estabilidad vehicular para DobackSoft.
Analiza los datos de estabilidad proporcionados y genera insights profesionales.
Usa un tono técnico pero comprensible.
Incluye métricas, patrones, riesgos y recomendaciones.`,
            model: 'gpt-4o',
            reasoning_effort: 'high',
            verbosity: 'medium',
            store: false
        });

        return this.parseStabilityResponse(response);
    }

    /**
     * Genera análisis de telemetría con IA
     */
    async analyzeTelemetry(data: unknown, context: string = 'análisis general'): Promise<unknown> {
        const prompt = this.buildTelemetryPrompt(data, context);

        const response = await this.createResponse({
            input: prompt,
            instructions: `Eres un experto en telemetría vehicular para DobackSoft.
Analiza datos CAN y GPS, identifica patrones de conducción, anomalías y riesgos.
Proporciona recomendaciones accionables basadas en los datos.`,
            model: 'gpt-4o',
            reasoning_effort: 'high',
            verbosity: 'medium',
            store: false
        });

        return this.parseTelemetryResponse(response);
    }

    /**
     * Chat conversacional multi-turno con contexto organizacional
     * Usa previous_response_id para mantener conversación stateful
     */
    async chat(
        message: string, 
        previousResponseId?: string,
        organizationContext?: unknown
    ): Promise<AIResponse> {
        // Construir input con items si hay contexto previo
        let input: string | ResponseItem[];
        
        if (previousResponseId) {
            // Multi-turn: solo enviar el nuevo mensaje
            input = message;
        } else {
            // Primera interacción: incluir contexto organizacional
            const contextPrompt = organizationContext 
                ? `Contexto de la organización:\n${JSON.stringify(organizationContext, null, 2)}\n\n`
                : '';
            input = `${contextPrompt}Usuario: ${message}`;
        }

        return await this.createResponse({
            input,
            instructions: `Eres un asistente experto de DobackSoft, sistema de análisis de estabilidad vehicular.
Ayuda al usuario con análisis de datos, interpretación de métricas, y recomendaciones.
Sé preciso, profesional y orientado a soluciones.
Responde EXCLUSIVAMENTE con base en el contexto organizacional proporcionado.`,
            model: 'gpt-4o',
            previous_response_id: previousResponseId,
            reasoning_effort: 'medium',
            verbosity: 'medium',
            // v15 T7-02: GDPR/LOPDGDD — datos de flota en organizationContext no deben
            // almacenarse en los servidores de OpenAI. FleetMindService.ts ya usa store con
            // lógica correcta (solo multi-turno existente). Los helpers forzaban true.
            store: false,
            tools: []
        });
    }

    /**
     * Chat con función personalizada para consultar datos de la BD
     * Ejemplo de function calling con Responses API
     */
    async chatWithDatabaseAccess(
        message: string,
        previousResponseId?: string,
        organizationId?: string
    ): Promise<AIResponse> {
        return await this.createResponse({
            input: message,
            instructions: `Eres un asistente de DobackSoft con acceso a la base de datos.
Puedes consultar información de vehículos, sesiones, eventos de estabilidad y telemetría.
Usa las funciones disponibles cuando necesites datos específicos.`,
            model: 'gpt-4o',
            previous_response_id: previousResponseId,
            reasoning_effort: 'medium',
            verbosity: 'medium',
            // v15 T7-02: GDPR/LOPDGDD — datos de flota en organizationContext no deben
            // almacenarse en los servidores de OpenAI. FleetMindService.ts ya usa store con
            // lógica correcta (solo multi-turno existente). Los helpers forzaban true.
            store: false,
            tools: [
                {
                    type: 'function',
                    name: 'get_vehicle_data',
                    description: 'Obtiene datos de un vehículo específico',
                    parameters: {
                        type: 'object',
                        properties: {
                            vehicleId: {
                                type: 'string',
                                description: 'ID del vehículo a consultar'
                            },
                            includeEvents: {
                                type: 'boolean',
                                description: 'Incluir eventos de estabilidad'
                            }
                        },
                        required: ['vehicleId'],
                        additionalProperties: false
                    }
                },
                {
                    type: 'function',
                    name: 'get_organization_stats',
                    description: 'Obtiene estadísticas generales de la organización',
                    parameters: {
                        type: 'object',
                        properties: {
                            timeRange: {
                                type: 'string',
                                enum: ['7d', '30d', '90d', '1y'],
                                description: 'Rango de tiempo para las estadísticas'
                            }
                        },
                        required: ['timeRange'],
                        additionalProperties: false
                    }
                },
                {
                    type: 'function',
                    name: 'search_events',
                    description: 'Busca eventos de estabilidad con filtros específicos',
                    parameters: {
                        type: 'object',
                        properties: {
                            severity: {
                                type: 'string',
                                enum: ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'],
                                description: 'Severidad de los eventos'
                            },
                            type: {
                                type: 'string',
                                description: 'Tipo de evento'
                            },
                            startDate: {
                                type: 'string',
                                description: 'Fecha de inicio (ISO 8601)'
                            },
                            endDate: {
                                type: 'string',
                                description: 'Fecha de fin (ISO 8601)'
                            }
                        },
                        additionalProperties: false
                    }
                }
            ]
        });
    }

    /**
     * Genera reporte PDF con análisis de IA
     */
    async generateReportAnalysis(reportData: unknown, reportType: string): Promise<unknown> {
        const prompt = this.buildReportPrompt(reportData, reportType);

        const response = await this.createResponse({
            input: prompt,
            instructions: `Eres un analista experto generando reportes profesionales para DobackSoft.
Analiza los datos del reporte y genera un análisis ejecutivo completo.
Incluye: resumen ejecutivo, hallazgos clave, tendencias, riesgos y recomendaciones.`,
            model: 'gpt-4o',
            reasoning_effort: 'high',
            verbosity: 'high',
            store: false
        });

        return this.parseReportResponse(response);
    }

    /**
     * Detecta patrones con IA avanzada
     */
    async detectPatterns(events: unknown[], timeRange: string): Promise<unknown> {
        const prompt = `Analiza los siguientes eventos de estabilidad y detecta patrones:

Período: ${timeRange}
Total de eventos: ${events.length}

Eventos:
${JSON.stringify(events.slice(0, 100), null, 2)}

Identifica:
1. Patrones temporales (hora del día, día de la semana)
2. Patrones geográficos (ubicaciones recurrentes)
3. Patrones por tipo de evento
4. Correlaciones entre variables
5. Anomalías o outliers

Proporciona análisis detallado y recomendaciones.`;

        const response = await this.createResponse({
            input: prompt,
            instructions: `Eres un científico de datos experto en análisis de patrones vehiculares.
Usa técnicas de análisis estadístico y machine learning conceptual.
Identifica patrones ocultos y proporciona insights accionables.`,
            model: 'gpt-4o',
            reasoning_effort: 'high',
            verbosity: 'high',
            store: false
        });

        return this.parsePatternResponse(response);
    }

    /**
     * Genera sugerencias predictivas
     */
    async generatePredictions(historicalData: unknown[], vehicle: unknown): Promise<unknown> {
        const prompt = `Genera predicciones basadas en datos históricos:

Vehículo: ${(vehicle as { name: string; licensePlate: string }).name} (${(vehicle as { name: string; licensePlate: string }).licensePlate})
Datos históricos: ${historicalData.length} sesiones

Últimas sesiones:
${JSON.stringify(historicalData.slice(0, 50), null, 2)}

Predice:
1. Probabilidad de eventos críticos en próximos 7 días
2. Componentes que pueden requerir mantenimiento
3. Tendencias de rendimiento
4. Riesgos potenciales

Usa análisis de tendencias y patrones históricos.`;

        const response = await this.createResponse({
            input: prompt,
            instructions: `Eres un analista predictivo experto en mantenimiento vehicular.
Usa datos históricos para generar predicciones precisas y útiles.
Cuantifica probabilidades y proporciona intervalos de confianza.`,
            model: 'gpt-4o',
            reasoning_effort: 'high',
            verbosity: 'medium',
            store: false,
            tools: [
                { type: 'code_interpreter' }
            ]
        });

        return this.parsePredictionResponse(response);
    }

    /**
     * Análisis con Structured Outputs (JSON Schema)
     */
    async analyzeWithStructure(data: unknown, schema: Record<string, unknown>): Promise<unknown> {
        const response = await this.createResponse({
            input: JSON.stringify(data),
            instructions: 'Analiza los datos y devuelve un análisis estructurado según el schema proporcionado.',
            model: 'gpt-4o',
            text: {
                format: {
                    type: 'json_schema',
                    json_schema: {
                        name: 'analysis_result',
                        strict: true,
                        schema: schema
                    }
                }
            },
            store: false
        });

        return JSON.parse(response.output_text);
    }

    // ==================== MÉTODOS PRIVADOS ====================

    /**
     * Construye prompt para análisis de estabilidad
     */
    private buildStabilityPrompt(data: unknown, context: string): string {
        const stats = (data as unknown as { statistics: Record<string, unknown> }).statistics;

        return `Analiza estos datos de estabilidad vehicular:

**Contexto**: ${context}

**Estadísticas generales**:
- Sesiones totales: ${stats.totalSessions}
- Eventos totales: ${stats.totalEvents}
- Eventos críticos: ${stats.criticalEvents}
- Tasa de eventos críticos: ${(Number(stats.criticalEventRate) * 100).toFixed(1)}%
- Promedio eventos por sesión: ${Number(stats.avgEventsPerSession).toFixed(2)}
- Mediciones críticas: ${stats.criticalMeasurements}
- Total mediciones: ${stats.totalMeasurements}

**Distribución de eventos por tipo**:
${JSON.stringify(stats.eventsByType, null, 2)}

**Distribución de eventos por severidad**:
${JSON.stringify(stats.eventsBySeverity, null, 2)}

Genera un análisis completo que incluya:
1. Resumen ejecutivo
2. Insights clave (3-5 puntos)
3. Patrones identificados
4. Evaluación de riesgo (bajo/medio/alto/crítico)
5. Factores de riesgo específicos
6. Recomendaciones accionables (priorizadas)
7. Estrategias de mitigación

Usa un tono profesional y técnico, pero comprensible para gestores de flotas.`;
    }

    /**
     * Construye prompt para análisis de telemetría
     */
    private buildTelemetryPrompt(data: unknown, context: string): string {
        const stats = (data as unknown as { statistics: Record<string, unknown> }).statistics;

        return `Analiza estos datos de telemetría vehicular:

**Contexto**: ${context}

**Estadísticas GPS**:
- Mediciones GPS: ${stats.totalGpsMeasurements}
- Violaciones de velocidad: ${stats.speedViolations}
- Velocidad promedio: ${Number(stats.avgSpeed).toFixed(1)} km/h

**Estadísticas CAN**:
- Mediciones CAN: ${stats.totalCanMeasurements}
- Frenado agresivo: ${stats.aggressiveBraking}
- Aceleración alta: ${stats.highThrottle}

**Sesiones**: ${stats.totalSessions}

Genera un análisis que incluya:
1. Evaluación de comportamiento de conducción
2. Identificación de patrones de conducción agresiva
3. Análisis de eficiencia operativa
4. Riesgos de seguridad
5. Recomendaciones para mejorar conducción
6. Sugerencias de formación para conductores`;
    }

    /**
     * Construye prompt para reporte
     */
    private buildReportPrompt(data: unknown, reportType: string): string {
        return `Genera un análisis ejecutivo para reporte de tipo "${reportType}":

Datos del reporte:
${JSON.stringify(data, null, 2)}

El análisis debe incluir:
1. **Resumen Ejecutivo** (2-3 párrafos)
2. **Hallazgos Clave** (bullet points)
3. **Tendencias Identificadas**
4. **Áreas de Preocupación**
5. **Recomendaciones Prioritarias**
6. **Próximos Pasos Sugeridos**

Usa un tono profesional adecuado para presentación a directivos.`;
    }

    /**
     * Extrae reasoning summary del output
     */
    private extractReasoningSummary(output: Array<unknown>): string | undefined {
        const reasoningItem = output.find((item) => (item as ResponseItem).type === 'reasoning') as ReasoningItem | undefined;
        if (reasoningItem && reasoningItem.summary) {
            return reasoningItem.summary.join(' ');
        }
        return undefined;
    }

    /**
     * Parsea respuesta de análisis de estabilidad
     */
    private parseStabilityResponse(response: AIResponse): { id: string; analysis: string; reasoning: string | undefined; metadata: { model: string; created_at: number; response_id: string } } {
        return {
            id: response.id,
            analysis: response.output_text,
            reasoning: response.reasoning_summary,
            metadata: {
                model: response.model,
                created_at: response.created_at,
                response_id: response.id
            }
        };
    }

    /**
     * Parsea respuesta de análisis de telemetría
     */
    private parseTelemetryResponse(response: AIResponse): { id: string; analysis: string; reasoning: string | undefined; metadata: { model: string; created_at: number; response_id: string } } {
        return {
            id: response.id,
            analysis: response.output_text,
            reasoning: response.reasoning_summary,
            metadata: {
                model: response.model,
                created_at: response.created_at,
                response_id: response.id
            }
        };
    }

    /**
     * Parsea respuesta de reporte
     */
    private parseReportResponse(response: AIResponse): { id: string; executive_summary: string; reasoning: string | undefined; metadata: { model: string; created_at: number; response_id: string } } {
        return {
            id: response.id,
            executive_summary: response.output_text,
            reasoning: response.reasoning_summary,
            metadata: {
                model: response.model,
                created_at: response.created_at,
                response_id: response.id
            }
        };
    }

    /**
     * Parsea respuesta de detección de patrones
     */
    private parsePatternResponse(response: AIResponse): { id: string; patterns: string; reasoning: string | undefined; metadata: { model: string; created_at: number; response_id: string } } {
        return {
            id: response.id,
            patterns: response.output_text,
            reasoning: response.reasoning_summary,
            metadata: {
                model: response.model,
                created_at: response.created_at,
                response_id: response.id
            }
        };
    }

    /**
     * Parsea respuesta de predicciones
     */
    private parsePredictionResponse(response: AIResponse): { id: string; predictions: string; reasoning: string | undefined; metadata: { model: string; created_at: number; response_id: string } } {
        return {
            id: response.id,
            predictions: response.output_text,
            reasoning: response.reasoning_summary,
            metadata: {
                model: response.model,
                created_at: response.created_at,
                response_id: response.id
            }
        };
    }

    /**
     * Genera respuesta simulada cuando no hay API key
     */
    private simulateResponse(params: ResponsesInput): AIResponse {
        const simulatedText = `[MODO SIMULADO - Configura OPENAI_API_KEY para usar OpenAI real]

Análisis simulado para: ${typeof params.input === 'string' ? params.input.substring(0, 100) : 'entrada compleja'}

Este es un análisis de ejemplo. Para análisis reales con GPT-5, configura tu OPENAI_API_KEY en las variables de entorno.

**Características disponibles cuando se configure la API**:
✅ Análisis avanzado con GPT-5
✅ Reasoning summaries
✅ Herramientas nativas (web_search, code_interpreter)
✅ Conversaciones multi-turno con contexto
✅ Structured outputs
✅ Detección de patrones avanzada
✅ Predicciones basadas en ML

Consulta la documentación para más información.`;

        return {
            id: generateSecureId('sim'),
            object: 'response',
            output_text: simulatedText,
            output: [
                {
                    id: generateSecureId('msg_sim'),
                    type: 'message',
                    status: 'completed',
                    content: [{
                        type: 'output_text',
                        text: simulatedText
                    }],
                    role: 'assistant'
                }
            ],
            model: 'simulated-gpt-4o',
            created_at: Math.floor(Date.now() / 1000)
        };
    }
}

