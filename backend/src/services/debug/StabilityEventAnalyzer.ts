/**
 * 🔍 StabilityEventAnalyzer - Análisis de eventos de estabilidad
 * 
 * Extrae la lógica de detección de eventos de estabilidad del analizador diario.
 * 
 * @version 1.0
 * @date 2025-12-09
 */

import { clasificarSeveridadPorSI } from '../../utils/severity';
import { logger } from '../../utils/logger';

interface StabilityMeasurementInput {
    timestamp: Date;
    si?: number | null;
    ax?: number | null;
    ay?: number | null;
    az?: number | null;
    gx?: number | null;
    gy?: number | null;
    gz?: number | null;
    roll?: number | null;
    pitch?: number | null;
}

/**
 * Normaliza el SI a rango [0, 1]
 */
function normalizeSI(rawSi: unknown): number {
    if (rawSi === null || rawSi === undefined) return 0;
    const value = Number(rawSi);
    if (!Number.isFinite(value)) return 0;
    if (value > 1 && value <= 120) return Math.min(Math.max(value / 100, 0), 1);
    if (value > 120) return 1;
    if (value >= 0 && value <= 1) return value;
    if (value < 0) return 0;
    return Math.min(Math.max(value, 0), 1);
}

/**
 * Tipos de eventos de estabilidad
 */
export type TipoEventoEstabilidad =
    | 'RIESGO_VUELCO'
    | 'VUELCO_INMINENTE'
    | 'DERIVA_PELIGROSA'
    | 'MANIOBRA_BRUSCA'
    | 'CURVA_INESTABLE'
    | 'CAMBIO_CARGA';

export interface EventoDetectado {
    tipo: TipoEventoEstabilidad;
    severidad: string;
    timestamp: Date;
    valores: {
        si: number;
        ax?: number;
        ay?: number;
        az?: number;
        gx?: number;
        gy?: number;
        gz?: number;
        roll?: number;
        pitch?: number;
        velocity?: number;
        cambioGx?: number;
    };
    descripcion: string;
    lat?: number;
    lon?: number;
}

/**
 * Detecta RIESGO_VUELCO
 */
function detectarRiesgoVuelco(m: StabilityMeasurementInput): EventoDetectado | null {
    const si = normalizeSI(m.si);
    const severidad = clasificarSeveridadPorSI(si);
    if (!severidad) return null;

    return {
        tipo: 'RIESGO_VUELCO',
        severidad,
        timestamp: m.timestamp,
        valores: { si, roll: m.roll ?? undefined, gx: m.gx ?? undefined },
        descripcion: `Pérdida de estabilidad (SI=${(si * 100).toFixed(1)}%)`
    };
}

/**
 * Detecta VUELCO_INMINENTE
 */
function detectarVuelcoInminente(m: StabilityMeasurementInput): EventoDetectado | null {
    const si = normalizeSI(m.si);
    const roll = m.roll || 0;
    const gx = m.gx || 0;

    if (si < 0.10 && (Math.abs(roll) > 10 || Math.abs(gx) > 30)) {
        return {
            tipo: 'VUELCO_INMINENTE',
            severidad: 'GRAVE',
            timestamp: m.timestamp,
            valores: { si, roll, gx },
            descripcion: `⚠️ VUELCO INMINENTE: SI=${(si * 100).toFixed(1)}%, Roll=${roll.toFixed(1)}°, gx=${gx.toFixed(1)}°/s`
        };
    }
    return null;
}

/**
 * Detecta DERIVA_PELIGROSA
 */
function detectarDerivaPeligrosa(m: StabilityMeasurementInput): EventoDetectado | null {
    const gx = m.gx || 0;
    const si = normalizeSI(m.si);

    if (Math.abs(gx) > 45) {
        const severidad = clasificarSeveridadPorSI(si);
        if (!severidad) return null;

        return {
            tipo: 'DERIVA_PELIGROSA',
            severidad,
            timestamp: m.timestamp,
            valores: { gx, si },
            descripcion: `Sobreviraje: gx=${gx.toFixed(1)}°/s, SI=${(si * 100).toFixed(1)}%`
        };
    }
    return null;
}

/**
 * Detecta MANIOBRA_BRUSCA
 */
function detectarManiobraBrusca(m: StabilityMeasurementInput, gxAnterior?: number): EventoDetectado | null {
    const ay = m.ay || 0;
    const gx = m.gx || 0;
    const si = normalizeSI(m.si);

    const cambioGx = gxAnterior !== undefined ? Math.abs(gx - gxAnterior) : 0;
    const aceleracionAlta = Math.abs(ay) > 3.0; // 3.0 m/s²

    if (cambioGx > 100 || aceleracionAlta) {
        const severidad = clasificarSeveridadPorSI(si);
        if (!severidad) return null;

        return {
            tipo: 'MANIOBRA_BRUSCA',
            severidad,
            timestamp: m.timestamp,
            valores: { ay, gx, si, cambioGx },
            descripcion: `Maniobra brusca: ay=${ay.toFixed(2)}m/s², cambioGx=${cambioGx.toFixed(1)}°/s`
        };
    }
    return null;
}

/**
 * Detecta CURVA_INESTABLE
 */
function detectarCurvaInestable(m: StabilityMeasurementInput): EventoDetectado | null {
    const gx = m.gx || 0;
    const roll = m.roll || 0;
    const si = normalizeSI(m.si);

    // Curva pronunciada con roll significativo
    if (Math.abs(gx) > 25 && Math.abs(roll) > 5 && si < 0.50) {
        const severidad = clasificarSeveridadPorSI(si);
        if (!severidad) return null;

        return {
            tipo: 'CURVA_INESTABLE',
            severidad,
            timestamp: m.timestamp,
            valores: { gx, roll, si },
            descripcion: `Curva inestable: gx=${gx.toFixed(1)}°/s, roll=${roll.toFixed(1)}°`
        };
    }
    return null;
}

/**
 * Valida que una medición tenga valores razonables
 */
function esMedicionValida(m: StabilityMeasurementInput): boolean {
    const ax = Math.abs(m.ax || 0);
    const ay = Math.abs(m.ay || 0);
    const gx = Math.abs(m.gx || 0);
    const roll = Math.abs(m.roll || 0);

    // Valores razonables: ax/ay < 20 m/s², gx < 10000°/s, roll < 90°
    return ax < 20 && ay < 20 && gx < 10000 && roll < 90;
}

/**
 * Filtra outliers de mediciones de estabilidad
 */
function filtrarOutliers(mediciones: StabilityMeasurementInput[]): StabilityMeasurementInput[] {
    // Agrupar mediciones por timestamp (mismo milisegundo)
    const medicionesPorTimestamp = new Map<number, any[]>();
    for (const m of mediciones) {
        const ts = m.timestamp.getTime();
        if (!medicionesPorTimestamp.has(ts)) {
            medicionesPorTimestamp.set(ts, []);
        }
        medicionesPorTimestamp.get(ts)!.push(m);
    }

    // Filtrar mediciones con valores anómalos
    const medicionesValidas: StabilityMeasurementInput[] = [];
    for (const [ts, grupo] of medicionesPorTimestamp.entries()) {
        if (grupo.length === 1) {
            // Si solo hay una medición, validar valores básicos
            const m = grupo[0];
            if (esMedicionValida(m)) {
                medicionesValidas.push(m);
            }
        } else {
            // Si hay múltiples mediciones en el mismo timestamp, detectar outliers
            const valores = grupo.map(m => ({
                ax: Math.abs(m.ax || 0),
                ay: Math.abs(m.ay || 0),
                gx: Math.abs(m.gx || 0),
                roll: Math.abs(m.roll || 0),
                si: m.si || 1.0
            }));

            // Calcular medianas para detectar outliers
            const medianas = {
                ax: valores.map(v => v.ax).sort((a, b) => a - b)[Math.floor(valores.length / 2)],
                ay: valores.map(v => v.ay).sort((a, b) => a - b)[Math.floor(valores.length / 2)],
                gx: valores.map(v => v.gx).sort((a, b) => a - b)[Math.floor(valores.length / 2)],
                roll: valores.map(v => v.roll).sort((a, b) => a - b)[Math.floor(valores.length / 2)]
            };

            // Descartar mediciones con valores > 3x la mediana (outliers claros)
            for (const m of grupo) {
                const ax = Math.abs(m.ax || 0);
                const ay = Math.abs(m.ay || 0);
                const gx = Math.abs(m.gx || 0);
                const roll = Math.abs(m.roll || 0);

                const esOutlier =
                    (medianas.ax > 0 && ax > medianas.ax * 3) ||
                    (medianas.ay > 0 && ay > medianas.ay * 3) ||
                    (medianas.gx > 0 && gx > medianas.gx * 3) ||
                    (medianas.roll > 0 && roll > medianas.roll * 3);

                if (!esOutlier && esMedicionValida(m)) {
                    medicionesValidas.push(m);
                }
            }
        }
    }

    return medicionesValidas;
}

/**
 * Analiza eventos de estabilidad desde mediciones
 */
export interface AnalisisEstabilidadResult {
    total: number;
    porTipo: Record<string, number>;
    porSeveridad: Record<string, number>;
    porSeveridadAgrupada: Record<string, number>;
    timestampsUnicos: number;
    eventos: Array<{
        tipo: string;
        severidad: string;
        timestamp: string;
        descripcion: string;
        valores: Record<string, number>;
        lat?: number;
        lon?: number;
        // ✅ NUEVO: Contexto de registros anteriores/posteriores para auditoría
        contexto?: {
            anterior?: {
                timestamp: string;
                si?: number;
                gx?: number;
                ay?: number;
                roll?: number;
            };
            posterior?: {
                timestamp: string;
                si?: number;
                gx?: number;
                ay?: number;
                roll?: number;
            };
        };
    }>;
    analisis_time_ms: number;
}

export class StabilityEventAnalyzer {
    /**
     * Analiza eventos de estabilidad desde mediciones
     */
    static analizar(
        mediciones: StabilityMeasurementInput[],
        gpsPuntos?: Array<{ timestamp: Date; latitude: number; longitude: number }>
    ): AnalisisEstabilidadResult {
        const startTime = Date.now();

        // Filtrar outliers antes de procesar eventos
        const medicionesValidas = filtrarOutliers(mediciones);

        const eventos: EventoDetectado[] = [];
        const porTipo: Record<string, number> = {};
        const porSeveridad: Record<string, number> = {};

        let gxAnterior: number | undefined;

        // ✅ OPTIMIZADO: Limitar procesamiento a máximo 1M de mediciones para evitar problemas de memoria
        const MAX_MEDICIONES = 1_000_000;
        const medicionesAProcesar = medicionesValidas.length > MAX_MEDICIONES
            ? medicionesValidas.slice(0, MAX_MEDICIONES)
            : medicionesValidas;

        if (medicionesValidas.length > MAX_MEDICIONES) {
            logger.warn(`  ⚠️ Limitando procesamiento a ${MAX_MEDICIONES} mediciones de ${medicionesValidas.length} totales`);
        }

        // ✅ CORRECCIÓN: Solo un evento por timestamp (el más grave), igual que producción
        // Prioridad: vuelco inminente > riesgo vuelco grave > deriva peligrosa > maniobra brusca > curva inestable
        const severidadOrden: Record<string, number> = { 'GRAVE': 0, 'MODERADA': 1, 'LEVE': 2, 'NORMAL': 3 };
        
        // Helper para deduplicar por timestamp (solo un evento por timestamp)
        const eventosPorTimestamp = new Map<string, EventoDetectado>();
        
        const agregarEventoPriorizado = (evento: EventoDetectado | null) => {
            if (!evento) return;
            
            const tsKey = evento.timestamp.toISOString();
            const eventoExistente = eventosPorTimestamp.get(tsKey);
            
            if (!eventoExistente) {
                // Primer evento para este timestamp
                eventosPorTimestamp.set(tsKey, evento);
            } else {
                // Ya hay un evento para este timestamp - mantener el más grave
                const ordenExistente = severidadOrden[eventoExistente.severidad] ?? 999;
                const ordenNuevo = severidadOrden[evento.severidad] ?? 999;
                
                // Prioridad especial: vuelco inminente siempre gana
                if (evento.tipo === 'VUELCO_INMINENTE' && eventoExistente.tipo !== 'VUELCO_INMINENTE') {
                    eventosPorTimestamp.set(tsKey, evento);
                } else if (ordenNuevo < ordenExistente) {
                    // El nuevo es más grave
                    eventosPorTimestamp.set(tsKey, evento);
                } else if (ordenNuevo === ordenExistente) {
                    // Misma severidad - prioridad por tipo
                    const prioridadTipos: Record<string, number> = {
                        'VUELCO_INMINENTE': 0,
                        'RIESGO_VUELCO': 1,
                        'DERIVA_PELIGROSA': 2,
                        'MANIOBRA_BRUSCA': 3,
                        'CURVA_INESTABLE': 4
                    };
                    const prioridadExistente = prioridadTipos[eventoExistente.tipo] ?? 999;
                    const prioridadNuevo = prioridadTipos[evento.tipo] ?? 999;
                    
                    if (prioridadNuevo < prioridadExistente) {
                        eventosPorTimestamp.set(tsKey, evento);
                    }
                }
            }
        };

        // Procesar solo mediciones válidas (sin outliers)
        for (const m of medicionesAProcesar) {
            // Detectar todos los tipos de eventos
            const riesgoVuelco = detectarRiesgoVuelco(m);
            const vuelcoInminente = detectarVuelcoInminente(m);
            const derivaPeligrosa = detectarDerivaPeligrosa(m);
            const maniobraBrusca = detectarManiobraBrusca(m, gxAnterior);
            const curvaInestable = detectarCurvaInestable(m);

            // ✅ CORRECCIÓN: Solo agregar el evento más grave/relevante por timestamp
            // Prioridad: vuelco inminente > riesgo vuelco grave > deriva peligrosa > maniobra brusca > curva inestable
            if (vuelcoInminente) {
                agregarEventoPriorizado(vuelcoInminente);
            } else if (riesgoVuelco && riesgoVuelco.severidad === 'GRAVE') {
                agregarEventoPriorizado(riesgoVuelco);
            } else if (derivaPeligrosa) {
                agregarEventoPriorizado(derivaPeligrosa);
            } else if (maniobraBrusca && maniobraBrusca.severidad !== 'NORMAL') {
                agregarEventoPriorizado(maniobraBrusca);
            } else if (curvaInestable) {
                agregarEventoPriorizado(curvaInestable);
            } else if (riesgoVuelco) {
                // Riesgo vuelco leve como último recurso
                agregarEventoPriorizado(riesgoVuelco);
            }

            gxAnterior = m.gx ?? undefined;
        }

        // Convertir mapa a array y aplicar deduplicación temporal adicional (10s)
        const eventosTemporales: EventoDetectado[] = Array.from(eventosPorTimestamp.values());
        eventosTemporales.sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime());
        
        for (const evento of eventosTemporales) {
            // Evitar eventos muy cercanos del mismo tipo (deduplicación temporal 10s)
            const duplicado = eventos.find(e =>
                e.tipo === evento.tipo &&
                Math.abs(e.timestamp.getTime() - evento.timestamp.getTime()) < 10000
            );

            if (!duplicado) {
                eventos.push(evento);
                porTipo[evento.tipo] = (porTipo[evento.tipo] || 0) + 1;
                porSeveridad[evento.severidad] = (porSeveridad[evento.severidad] || 0) + 1;
            }
        }

        // Contar eventos ÚNICOS por timestamp para matching con Dashboard
        // El Dashboard cuenta 1 evento por timestamp, aunque tenga múltiples tipos
        const timestampsUnicos = new Set<string>();
        const severidadPorTimestamp = new Map<string, string>(); // timestamp -> severidad más grave

        for (const evento of eventos) {
            const tsKey = evento.timestamp.toISOString();
            const severidadActual = severidadPorTimestamp.get(tsKey);

            // Mantener la severidad más grave para ese timestamp
            if (!severidadActual ||
                (evento.severidad === 'GRAVE') ||
                (evento.severidad === 'MODERADA' && severidadActual === 'LEVE')) {
                severidadPorTimestamp.set(tsKey, evento.severidad);
            }
            timestampsUnicos.add(tsKey);
        }

        // Calcular severidades ÚNICAS (como Dashboard)
        const severidadUnica: Record<string, number> = { GRAVE: 0, MODERADA: 0, LEVE: 0 };
        for (const [_, sev] of severidadPorTimestamp) {
            severidadUnica[sev] = (severidadUnica[sev] || 0) + 1;
        }

        logger.info(`  📊 Eventos totales: ${eventos.length}, Timestamps únicos: ${timestampsUnicos.size}`);
        logger.info(`  📊 Severidad (agrupada como Dashboard): G=${severidadUnica.GRAVE}, M=${severidadUnica.MODERADA}, L=${severidadUnica.LEVE}`);

        // Correlacionar eventos con GPS para obtener coordenadas y agregar contexto
        if (gpsPuntos) {
            for (const evento of eventos) {
                const gpsMatch = gpsPuntos.find(p =>
                    Math.abs(p.timestamp.getTime() - evento.timestamp.getTime()) < 30000
                );
                if (gpsMatch) {
                    evento.lat = gpsMatch.latitude;
                    evento.lon = gpsMatch.longitude;
                }
            }
        }

        // ✅ NUEVO: Agregar contexto de registros anteriores/posteriores para auditoría
        for (const evento of eventos) {
            const eventoIndex = medicionesAProcesar.findIndex(m => {
                const mTimestamp = m.timestamp instanceof Date ? m.timestamp : new Date(m.timestamp);
                return Math.abs(mTimestamp.getTime() - evento.timestamp.getTime()) < 100;
            });
            
            if (eventoIndex >= 0) {
                type ContextoItem = { timestamp: string; si?: number | null; gx?: number | null; ay?: number | null; roll?: number | null };
                const contexto: { anterior?: ContextoItem; posterior?: ContextoItem } = {};
                
                // Buscar registro anterior (hasta 5 segundos antes)
                for (let i = eventoIndex - 1; i >= Math.max(0, eventoIndex - 50); i--) {
                    const m = medicionesAProcesar[i];
                    const mTimestamp = m.timestamp instanceof Date ? m.timestamp : new Date(m.timestamp);
                    const diffMs = Math.abs(mTimestamp.getTime() - evento.timestamp.getTime());
                    if (diffMs <= 5000 && diffMs > 0) {
                        contexto.anterior = {
                            timestamp: mTimestamp.toISOString(),
                            si: m.si,
                            gx: m.gx,
                            ay: m.ay,
                            roll: m.roll
                        };
                        break;
                    }
                }
                
                // Buscar registro posterior (hasta 5 segundos después)
                for (let i = eventoIndex + 1; i < Math.min(medicionesAProcesar.length, eventoIndex + 50); i++) {
                    const m = medicionesAProcesar[i];
                    const mTimestamp = m.timestamp instanceof Date ? m.timestamp : new Date(m.timestamp);
                    const diffMs = Math.abs(mTimestamp.getTime() - evento.timestamp.getTime());
                    if (diffMs <= 5000 && diffMs > 0) {
                        contexto.posterior = {
                            timestamp: mTimestamp.toISOString(),
                            si: m.si,
                            gx: m.gx,
                            ay: m.ay,
                            roll: m.roll
                        };
                        break;
                    }
                }
                
                (evento as unknown as { contexto?: unknown }).contexto = Object.keys(contexto).length > 0 ? contexto : undefined;
            }
        }

        // Ordenar por severidad y timestamp para mejor visualización
        const eventosOrdenados = eventos
            .sort((a, b) => {
                const severidadOrden: Record<string, number> = { 'GRAVE': 0, 'MODERADA': 1, 'LEVE': 2 };
                const severidadDiff = (severidadOrden[a.severidad] || 3) - (severidadOrden[b.severidad] || 3);
                if (severidadDiff !== 0) return severidadDiff;
                return a.timestamp.getTime() - b.timestamp.getTime();
            });

        return {
            total: eventos.length,
            porTipo,
            porSeveridad,
            porSeveridadAgrupada: severidadUnica,
            timestampsUnicos: timestampsUnicos.size,
            eventos: eventosOrdenados.map(e => ({
                tipo: e.tipo,
                severidad: e.severidad,
                timestamp: e.timestamp.toISOString(),
                descripcion: e.descripcion,
                valores: e.valores as Record<string, number>,
                lat: e.lat,
                lon: e.lon,
                contexto: (e as unknown as { contexto?: AnalisisEstabilidadResult['eventos'][number]['contexto'] }).contexto
            })),
            analisis_time_ms: Date.now() - startTime
        };
    }
}

