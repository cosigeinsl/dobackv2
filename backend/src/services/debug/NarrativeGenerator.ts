/**
 * 📝 NarrativeGenerator - Generación de narrativas de salidas
 * 
 * Extrae la lógica de generación de narrativas del analizador diario.
 * 
 * @version 1.0
 * @date 2025-12-09
 */

import { haversineDistance } from '../parsers/gpsUtils';
import { logger } from '../../utils/logger';

export interface Intervencion {
    hora: string;
    ubicacion: string;
    duracionMinutos: number;
    timestamp?: Date; // ✅ NUEVO: timestamp real para cálculos precisos
}

export interface Segmento {
    tipo: 'departure' | 'arrival' | 'transfer' | 'return' | 'idle';
    tipoNombre: string;
    horaInicio: string;
    horaFin: string;
    duracionSegundos: number;
    distanciaMetros: number;
    rotativoOn: boolean;
    coordInicio: { lat: number; lng: number };
    coordFin: { lat: number; lng: number };
}

export interface Salida {
    numero: number;
    titulo: string;
    horaInicio: string;
    horaFin: string;
    duracionMinutos: number;
    distanciaKm: number;
    intervenciones: Intervencion[];
    segmentos: Segmento[];
    timeline: string[];
    rotativoInicio: boolean;
    rotativoFin: boolean;
    // ✅ NUEVO: Narrativa simplificada para bomberos
    narrativaSimple?: {
        ubicacionPrincipal: string;
        secuenciaEventos: Array<{
            hora: string;
            descripcion: string;
            esImportante: boolean;
        }>;
        tiemposOperativos: {
            tiempoRespuestaMinutos: number;
            tiempoEmergenciaMinutos: number;
            tiempoRegresoMinutos: number;
        };
        observaciones: string[];
    };
    // ✅ NUEVO: Estadísticas adicionales por salida
    estadisticas?: {
        velocidadMaxKmh: number;
        velocidadPromedioKmh: number;
        tiempoRotativoMinutos: number;
        tiempoSinRotativoMinutos: number;
        numeroIntervenciones: number;
        numeroSegmentos: number;
    };
}

export interface NarrativasResult {
    salidas: Salida[];
    resumenDia: string[];
    totalSalidas: number;
    totalIntervenciones: number;
}

type GeocodeFunction = (lat: number, lng: number) => Promise<string>;

export class NarrativeGenerator {
    /**
     * Genera narrativas de salidas desde sesiones correlacionadas
     */
    static async generar(
        correlatedSessions: Array<{
            startTime: string;
            endTime: string;
            durationSeconds: number;
        }>,
        gpsPuntos: Array<{
            timestamp: Date;
            latitude: number;
            longitude: number;
            speed?: number;
        }>,
        rotMediciones: Array<{
            timestamp: Date;
            state: string | number;
        }>,
        geocodificar?: boolean,
        geocodeFn?: GeocodeFunction
    ): Promise<NarrativasResult> {
        const salidas: Salida[] = [];
        let totalIntervenciones = 0;

        for (let sesionIdx = 0; sesionIdx < correlatedSessions.length; sesionIdx++) {
            const sesion = correlatedSessions[sesionIdx];
            const sesionStart = new Date(sesion.startTime);
            const sesionEnd = new Date(sesion.endTime);

            // Filtrar GPS y rotativo de esta sesión
            const gpsEnSesion = gpsPuntos.filter(p =>
                p.timestamp >= sesionStart && p.timestamp <= sesionEnd
            );
            const rotEnSesion = rotMediciones.filter(r =>
                r.timestamp >= sesionStart && r.timestamp <= sesionEnd
            );

            if (gpsEnSesion.length === 0) continue;

            // ✅ CORRECCIÓN 1: Filtrar salidas sin rotativo (no operativas)
            // Si no hay mediciones de rotativo o todas están apagadas, saltar esta sesión
            const tieneRotativoEncendido = rotEnSesion.some(r => 
                r.state === 'ON' || r.state === '1' || Number(r.state) === 1
            );
            
            if (!tieneRotativoEncendido) {
                logger.info(`Sesión ${sesionIdx + 1} sin rotativo encendido, clasificando como desplazamiento no operativo (omitiendo)`);
                continue;
            }

            // Determinar estado del rotativo
            const rotativoInicio = rotEnSesion.length > 0 &&
                (rotEnSesion[0].state === 'ON' || rotEnSesion[0].state === '1');
            const rotativoFin = rotEnSesion.length > 0 &&
                (rotEnSesion[rotEnSesion.length - 1].state === 'ON' || rotEnSesion[rotEnSesion.length - 1].state === '1');

            // Calcular distancia
            let distanciaMetros = 0;
            for (let i = 1; i < gpsEnSesion.length; i++) {
                const prev = gpsEnSesion[i - 1];
                const curr = gpsEnSesion[i];
                if (prev.latitude && prev.longitude && curr.latitude && curr.longitude) {
                    const dist = haversineDistance(
                        prev.latitude, prev.longitude,
                        curr.latitude, curr.longitude
                    );
                    if (dist < 10000) distanciaMetros += dist;
                }
            }

            // Detectar intervenciones (paradas con rotativo encendido)
            const intervencionesTemp: Array<{ hora: string; lat: number; lng: number; duracionMinutos: number; timestamp: Date }> = [];
            let enIntervencion = false;
            let inicioIntervencion: Date | null = null;
            let latIntervencion = 0;
            let lngIntervencion = 0;

            for (let i = 0; i < gpsEnSesion.length; i++) {
                const gps = gpsEnSesion[i];
                const speed = gps.speed || 0;

                // Buscar estado de rotativo más cercano
                const rotMasCercano = rotEnSesion.find(r =>
                    Math.abs(r.timestamp.getTime() - gps.timestamp.getTime()) < 60000
                );
                const rotativoOn = rotMasCercano &&
                    (rotMasCercano.state === 'ON' || rotMasCercano.state === '1');

                // Detectar intervenciones (paradas con rotativo encendido)
                // Intervención = velocidad < 5 km/h Y rotativo ON durante al menos 1 minuto
                if (speed < 5 && rotativoOn && !enIntervencion) {
                    enIntervencion = true;
                    inicioIntervencion = gps.timestamp;
                    latIntervencion = gps.latitude;
                    lngIntervencion = gps.longitude;
                } else if ((speed >= 5 || !rotativoOn) && enIntervencion && inicioIntervencion) {
                    const duracion = (gps.timestamp.getTime() - inicioIntervencion.getTime()) / 60000;
                    if (duracion >= 1) {
                        intervencionesTemp.push({
                            hora: inicioIntervencion.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' }),
                            lat: latIntervencion,
                            lng: lngIntervencion,
                            duracionMinutos: Math.round(duracion),
                            timestamp: inicioIntervencion // ✅ NUEVO: guardar timestamp real
                        });
                        totalIntervenciones++;
                    }
                    enIntervencion = false;
                    inicioIntervencion = null;
                }
            }

            // Cerrar última intervención si quedó abierta
            if (enIntervencion && inicioIntervencion && gpsEnSesion.length > 0) {
                const ultimoGps = gpsEnSesion[gpsEnSesion.length - 1];
                const duracion = (ultimoGps.timestamp.getTime() - inicioIntervencion.getTime()) / 60000;
                if (duracion >= 1) {
                    intervencionesTemp.push({
                        hora: inicioIntervencion.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' }),
                        lat: latIntervencion,
                        lng: lngIntervencion,
                        duracionMinutos: Math.round(duracion),
                        timestamp: inicioIntervencion // ✅ NUEVO: guardar timestamp real
                    });
                    totalIntervenciones++;
                }
            }

            // ✅ CORRECCIÓN 2: Consolidar intervenciones duplicadas/cercanas (gap aumentado a 15 min)
            const intervencionesConsolidadas = this.consolidarIntervenciones(intervencionesTemp);
            
            // Geocodificar intervenciones si está activado
            const intervenciones: Intervencion[] = [];
            for (const intTemp of intervencionesConsolidadas) {
                let ubicacion = `${intTemp.lat.toFixed(4)}, ${intTemp.lng.toFixed(4)}`;
                if (geocodificar && geocodeFn) {
                    try {
                        ubicacion = await geocodeFn(intTemp.lat, intTemp.lng);
                    } catch (e) {
                        // Mantener coordenadas si falla
                    }
                }
                intervenciones.push({
                    hora: intTemp.hora,
                    ubicacion,
                    duracionMinutos: intTemp.duracionMinutos,
                    timestamp: intTemp.timestamp // ✅ NUEVO: preservar timestamp
                });
            }

            // Detectar segmentos
            const segments = this.detectarSegmentos(gpsEnSesion, rotEnSesion);

            // Normalizar primer segmento a departure
            if (segments.length > 0 && (segments[0].type === 'return' || segments[0].type === 'idle')) {
                segments[0].type = 'departure';
            }

            // Geocodificar cambios de rotativo si está activado
            const cambiosRotativo = await this.geocodificarCambiosRotativo(
                segments,
                rotativoInicio,
                geocodificar,
                geocodeFn
            );

            // Generar narrativa
            const timeline = this.generarTimeline(
                sesionStart,
                sesionEnd,
                rotativoInicio,
                rotativoFin,
                segments,
                intervenciones,
                distanciaMetros,
                sesion.durationSeconds,
                cambiosRotativo
            );

            // ✅ CORRECCIÓN 3 y 4: Filtrar segmentos muy cortos (< 60 segundos) antes de formatear
            const MIN_SEGMENT_DURATION = 60; // ✅ MEJORADO: 60 segundos mínimo (antes 30s)
            const segmentosRelevantes = segments.filter(seg => seg.durationSeconds >= MIN_SEGMENT_DURATION);
            
            if (segmentosRelevantes.length < segments.length) {
                logger.info(`Filtrando segmentos cortos: ${segments.length} → ${segmentosRelevantes.length} (umbral: ${MIN_SEGMENT_DURATION}s)`);
            }
            
            // Convertir segmentos al formato de salida
            const segmentosFormateados: Segmento[] = segmentosRelevantes.map(seg => {
                const tipoNombre = {
                    'departure': 'Salida del parque',
                    'arrival': 'Llegada a emergencia',
                    'transfer': 'Traslado',
                    'return': 'Regreso al parque',
                    'idle': 'Parada'
                }[seg.type] || 'Segmento';

                return {
                    tipo: seg.type,
                    tipoNombre,
                    horaInicio: seg.startTime.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' }),
                    horaFin: seg.endTime.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' }),
                    duracionSegundos: Math.round(seg.durationSeconds),
                    distanciaMetros: Math.round(seg.distanceMeters),
                    rotativoOn: seg.rotativoOn,
                    coordInicio: seg.startCoord,
                    coordFin: seg.endCoord
                };
            });

            const ordinal = (n: number): string => {
                switch (n) {
                    case 1: return 'Primera';
                    case 2: return 'Segunda';
                    case 3: return 'Tercera';
                    case 4: return 'Cuarta';
                    case 5: return 'Quinta';
                    default: return `${n}ª`;
                }
            };

            // ✅ NUEVO: Calcular estadísticas adicionales por salida
            let velocidadMaxKmh = 0;
            let velocidadTotal = 0;
            let velocidadCount = 0;
            let tiempoRotativoSegundos = 0;
            let tiempoSinRotativoSegundos = 0;
            
            for (const gps of gpsEnSesion) {
                const speedKmh = gps.speed || 0;
                if (speedKmh > velocidadMaxKmh) {
                    velocidadMaxKmh = speedKmh;
                }
                if (speedKmh > 0) {
                    velocidadTotal += speedKmh;
                    velocidadCount++;
                }
            }
            
            for (const seg of segmentosRelevantes) {
                if (seg.rotativoOn) {
                    tiempoRotativoSegundos += seg.durationSeconds;
                } else {
                    tiempoSinRotativoSegundos += seg.durationSeconds;
                }
            }
            
            const velocidadPromedioKmh = velocidadCount > 0 ? velocidadTotal / velocidadCount : 0;

            // ✅ NUEVO: Generar narrativa simplificada para bomberos
            const narrativaSimple = this.generarNarrativaSimple(
                intervenciones,
                segmentosRelevantes,
                sesionStart,
                cambiosRotativo,
                velocidadMaxKmh,
                velocidadPromedioKmh,
                tiempoRotativoSegundos,
                tiempoSinRotativoSegundos,
                gpsEnSesion // ✅ NUEVO: pasar GPS para detectar excesos de velocidad
            );

            salidas.push({
                numero: sesionIdx + 1,
                titulo: `${ordinal(sesionIdx + 1)} salida`,
                horaInicio: sesionStart.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' }),
                horaFin: sesionEnd.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' }),
                duracionMinutos: Math.round(sesion.durationSeconds / 60),
                distanciaKm: Math.round(distanciaMetros / 100) / 10,
                intervenciones,
                segmentos: segmentosFormateados,
                timeline,
                rotativoInicio,
                rotativoFin,
                narrativaSimple, // ✅ NUEVO
                // ✅ NUEVO: Estadísticas adicionales
                estadisticas: {
                    velocidadMaxKmh: Math.round(velocidadMaxKmh),
                    velocidadPromedioKmh: Math.round(velocidadPromedioKmh),
                    tiempoRotativoMinutos: Math.round(tiempoRotativoSegundos / 60),
                    tiempoSinRotativoMinutos: Math.round(tiempoSinRotativoSegundos / 60),
                    numeroIntervenciones: intervenciones.length,
                    numeroSegmentos: segmentosFormateados.length
                }
            });
        }

        // Generar resumen del día
        const resumenDia = this.generarResumenDia(salidas, totalIntervenciones);

        logger.info(`  📝 NARRATIVAS: ${salidas.length} salidas, ${totalIntervenciones} intervenciones`);

        return {
            salidas,
            resumenDia,
            totalSalidas: salidas.length,
            totalIntervenciones
        };
    }

    /**
     * ✅ CORRECCIÓN 2 y 5: Consolida intervenciones cercanas en una sola
     * Si hay múltiples intervenciones en la misma ubicación (< 50m) y con poco tiempo entre ellas (< 15 min),
     * se consolidan en una intervención más larga
     */
    private static consolidarIntervenciones(
        intervenciones: Array<{ hora: string; lat: number; lng: number; duracionMinutos: number; timestamp: Date }>
    ): Array<{ hora: string; lat: number; lng: number; duracionMinutos: number; timestamp: Date }> {
        if (intervenciones.length === 0) return [];
        
        const consolidadas: Array<{ hora: string; lat: number; lng: number; duracionMinutos: number; timestamp: Date }> = [];
        let actual = { ...intervenciones[0] };
        
        for (let i = 1; i < intervenciones.length; i++) {
            const siguiente = intervenciones[i];
            
            // Calcular distancia entre intervenciones
            const distancia = haversineDistance(
                actual.lat, actual.lng,
                siguiente.lat, siguiente.lng
            );
            
            // ✅ MEJORADO: Calcular diferencia de tiempo usando timestamps reales
            const tiempoActualFin = actual.timestamp.getTime() + (actual.duracionMinutos * 60000);
            const tiempoSiguienteInicio = siguiente.timestamp.getTime();
            const diferenciaMinutos = Math.round((tiempoSiguienteInicio - tiempoActualFin) / 60000);
            
            // ✅ MEJORADO: Gap aumentado a 15 minutos (antes era 5 min)
            if (distancia < 50 && diferenciaMinutos >= 0 && diferenciaMinutos < 15) {
                // Consolidar: sumar duraciones y mantener ubicación original
                actual.duracionMinutos += siguiente.duracionMinutos + diferenciaMinutos;
                logger.info(`Consolidando intervenciones cercanas: ${distancia.toFixed(0)}m, ${diferenciaMinutos} min de gap`);
            } else {
                // Guardar la intervención actual y empezar una nueva
                consolidadas.push(actual);
                actual = { ...siguiente };
            }
        }
        
        // Agregar última intervención
        consolidadas.push(actual);
        
        if (consolidadas.length < intervenciones.length) {
            logger.info(`✅ Intervenciones consolidadas: ${intervenciones.length} → ${consolidadas.length}`);
        }
        
        return consolidadas;
    }

    /**
     * Detecta segmentos del recorrido
     */
    private static detectarSegmentos(
        gpsEnSesion: Array<{ timestamp: Date; latitude: number; longitude: number; speed?: number }>,
        rotEnSesion: Array<{ timestamp: Date; state: string | number }>
    ): Array<{
        type: 'departure' | 'arrival' | 'transfer' | 'return' | 'idle';
        startTime: Date;
        endTime: Date;
        durationSeconds: number;
        distanceMeters: number;
        rotativoOn: boolean;
        startCoord: { lat: number; lng: number };
        endCoord: { lat: number; lng: number };
    }> {
        const segments: Array<{
            type: 'departure' | 'arrival' | 'transfer' | 'return' | 'idle';
            startTime: Date;
            endTime: Date;
            durationSeconds: number;
            distanceMeters: number;
            rotativoOn: boolean;
            startCoord: { lat: number; lng: number };
            endCoord: { lat: number; lng: number };
        }> = [];

        const SPEED_STOP = 5; // km/h
        const STOP_DIST = 50; // metros
        const MIN_STOP_DUR = 120; // segundos

        // Función para encontrar estado de rotativo en un timestamp
        const findRotativoAt = (ts: Date): boolean => {
            let state = false;
            for (const r of rotEnSesion) {
                if (r.timestamp <= ts) {
                    state = r.state === 'ON' || r.state === '1' || Number(r.state) === 1;
                } else break;
            }
            return state;
        };

        // Detectar segmentos basado en cambios de velocidad y rotativo
        if (gpsEnSesion.length > 1) {
            let segStart = gpsEnSesion[0];
            let segPoints: typeof gpsEnSesion = [segStart];
            let segRotativo = findRotativoAt(segStart.timestamp);
            let segMoving = (segStart.speed || 0) >= SPEED_STOP;

            for (let i = 1; i < gpsEnSesion.length; i++) {
                const curr = gpsEnSesion[i];
                const currRotativo = findRotativoAt(curr.timestamp);
                const currMoving = (curr.speed || 0) >= SPEED_STOP;
                const timeDiff = (curr.timestamp.getTime() - gpsEnSesion[i - 1].timestamp.getTime()) / 1000;

                // Cambio de estado = nuevo segmento
                if (currRotativo !== segRotativo || currMoving !== segMoving || timeDiff > 600) {
                    // Guardar segmento anterior
                    if (segPoints.length >= 2) {
                        const segEnd = segPoints[segPoints.length - 1];
                        const dur = (segEnd.timestamp.getTime() - segStart.timestamp.getTime()) / 1000;
                        let dist = 0;
                        for (let j = 1; j < segPoints.length; j++) {
                            const d = haversineDistance(
                                segPoints[j - 1].latitude, segPoints[j - 1].longitude,
                                segPoints[j].latitude, segPoints[j].longitude
                            );
                            if (d < 1200) dist += d;
                        }

                        const avgSpeed = dur > 0 ? (dist / 1000) / (dur / 3600) : 0;
                        const isStopped = dist <= STOP_DIST && avgSpeed < SPEED_STOP && dur >= MIN_STOP_DUR;

                        let segType: 'departure' | 'arrival' | 'transfer' | 'return' | 'idle';
                        if (segRotativo && isStopped) segType = 'arrival';
                        else if (segRotativo && !isStopped) segType = 'transfer';
                        else if (!segRotativo && isStopped) segType = 'idle';
                        else if (!segRotativo && !isStopped) segType = 'return';
                        else segType = isStopped ? 'idle' : 'transfer';

                        segments.push({
                            type: segType,
                            startTime: segStart.timestamp,
                            endTime: segEnd.timestamp,
                            durationSeconds: dur,
                            distanceMeters: dist,
                            rotativoOn: segRotativo,
                            startCoord: { lat: segStart.latitude, lng: segStart.longitude },
                            endCoord: { lat: segEnd.latitude, lng: segEnd.longitude }
                        });
                    }

                    // Nuevo segmento
                    segStart = curr;
                    segPoints = [curr];
                    segRotativo = currRotativo;
                    segMoving = currMoving;
                } else {
                    segPoints.push(curr);
                }
            }

            // Segmento final
            if (segPoints.length >= 2) {
                const segEnd = segPoints[segPoints.length - 1];
                const dur = (segEnd.timestamp.getTime() - segStart.timestamp.getTime()) / 1000;
                let dist = 0;
                for (let j = 1; j < segPoints.length; j++) {
                    const d = haversineDistance(
                        segPoints[j - 1].latitude, segPoints[j - 1].longitude,
                        segPoints[j].latitude, segPoints[j].longitude
                    );
                    if (d < 1200) dist += d;
                }

                const avgSpeed = dur > 0 ? (dist / 1000) / (dur / 3600) : 0;
                const isStopped = dist <= STOP_DIST && avgSpeed < SPEED_STOP && dur >= MIN_STOP_DUR;

                let segType: 'departure' | 'arrival' | 'transfer' | 'return' | 'idle';
                if (segRotativo && isStopped) segType = 'arrival';
                else if (segRotativo && !isStopped) segType = 'transfer';
                else if (!segRotativo && isStopped) segType = 'idle';
                else if (!segRotativo && !isStopped) segType = 'return';
                else segType = isStopped ? 'idle' : 'transfer';

                segments.push({
                    type: segType,
                    startTime: segStart.timestamp,
                    endTime: segEnd.timestamp,
                    durationSeconds: dur,
                    distanceMeters: dist,
                    rotativoOn: segRotativo,
                    startCoord: { lat: segStart.latitude, lng: segStart.longitude },
                    endCoord: { lat: segEnd.latitude, lng: segEnd.longitude }
                });
            }
        }

        return segments;
    }

    /**
     * ✅ MEJORADO V2: Genera timeline narrativo simplificado y sin redundancia
     * Enfoque: Solo eventos clave, sin duplicación de información
     */
    private static generarTimeline(
        sesionStart: Date,
        sesionEnd: Date,
        rotativoInicio: boolean,
        rotativoFin: boolean,
        segments: Array<{
            type: 'departure' | 'arrival' | 'transfer' | 'return' | 'idle';
            startTime: Date;
            endTime: Date;
            durationSeconds: number;
            rotativoOn: boolean;
            startCoord?: { lat: number; lng: number };
            endCoord?: { lat: number; lng: number };
        }>,
        intervenciones: Intervencion[],
        distanciaMetros: number,
        duracionSegundos: number,
        cambiosRotativo: Array<{ hora: string; timestamp: Date; encendido: boolean; ubicacion: string }>
    ): string[] {
        const timeline: string[] = [];
        const timeFormatter = new Intl.DateTimeFormat('es-ES', {
            hour: '2-digit',
            minute: '2-digit',
        });

        const formatDur = (s: number) => {
            const min = Math.round(s / 60);
            if (min < 60) return `${min} min`;
            const horas = Math.floor(min / 60);
            const minutos = min % 60;
            return minutos > 0 ? `${horas}h ${minutos}min` : `${horas}h`;
        };

        // Calcular tiempo total con rotativo encendido/apagado
        let tiempoRotativoOn = 0;
        let tiempoRotativoOff = 0;

        for (const seg of segments) {
            const dur = seg.durationSeconds;
            if (seg.rotativoOn) {
                tiempoRotativoOn += dur;
            } else {
                tiempoRotativoOff += dur;
            }
        }

        // ✅ NUEVO: Timeline simplificado - SOLO cambios de rotativo (lo más importante)
        interface TimelineEvent {
            time: Date;
            text: string;
            priority: number; // 1 = alta, 2 = media, 3 = baja
        }

        const timelineEvents: TimelineEvent[] = [];

        // 1. Estado inicial del rotativo (solo si NO está encendido, lo cual es inusual)
        if (!rotativoInicio) {
            timelineEvents.push({
                time: sesionStart,
                text: '⚠️ Rotativo apagado al inicio de la sesión',
                priority: 2
            });
        }

        // 2. Cambios de estado del rotativo (EVENTOS CLAVE)
        for (const cambio of cambiosRotativo) {
            if (!cambio.timestamp || isNaN(cambio.timestamp.getTime())) {
                logger.warn(`Timestamp inválido para cambio de rotativo: ${cambio.hora}`);
                continue;
            }
            
            if (cambio.encendido) {
                timelineEvents.push({
                    time: cambio.timestamp,
                    text: `🚨 Encendió rotativo → ${cambio.ubicacion}`,
                    priority: 1
                });
            } else {
                timelineEvents.push({
                    time: cambio.timestamp,
                    text: `✅ Apagó rotativo → ${cambio.ubicacion}`,
                    priority: 1
                });
            }
        }

        // 3. Intervenciones (EVENTOS CLAVE - pero ya están en la narrativa simple)
        // NO duplicar aquí, solo si no hay cambios de rotativo suficientes
        if (cambiosRotativo.length === 0 && intervenciones.length > 0) {
            for (const int of intervenciones) {
                timelineEvents.push({
                    time: int.timestamp || sesionStart,
                    text: `🔥 Intervención en ${int.ubicacion} (${int.duracionMinutos} min)`,
                    priority: 1
                });
            }
        }

        // 4. Solo segmentos MUY significativos (> 5 min y > 2 km) o llegadas/salidas del parque
        for (const seg of segments) {
            const duracionMin = Math.round(seg.durationSeconds / 60);
            const distanceMeters = 'distanceMeters' in seg ? (seg as { distanceMeters?: number }).distanceMeters ?? 0 : 0;
            const distanciaKm = distanceMeters / 1000;
            
            // Solo incluir si:
            // - Es salida del parque (departure)
            // - Es llegada a emergencia (arrival) > 3 min
            // - Es regreso al parque (return)
            // - Es traslado largo (> 5 min Y > 2 km)
            if (seg.type === 'departure' || seg.type === 'return') {
                // Salida o regreso del parque (siempre relevante)
                const icono = seg.type === 'departure' ? '🚒' : '🏠';
                const accion = seg.type === 'departure' ? 'Salida del parque' : 'Regreso al parque';
                timelineEvents.push({
                    time: seg.startTime,
                    text: `${icono} ${accion}${distanciaKm > 0.5 ? ` (${distanciaKm.toFixed(1)} km, ${duracionMin} min)` : ''}`,
                    priority: 2
                });
            } else if (seg.type === 'arrival' && duracionMin >= 3) {
                // Llegada a emergencia (solo si es parada significativa > 3 min)
                timelineEvents.push({
                    time: seg.startTime,
                    text: `📍 Llegada a emergencia (parada de ${duracionMin} min)`,
                    priority: 2
                });
            } else if (seg.type === 'transfer' && duracionMin >= 5 && distanciaKm >= 2) {
                // Traslado significativo (> 5 min Y > 2 km)
                timelineEvents.push({
                    time: seg.startTime,
                    text: `🚑 Traslado importante (${distanciaKm.toFixed(1)} km, ${duracionMin} min)`,
                    priority: 3
                });
            }
        }

        // 5. Estado final del rotativo (solo si NO está apagado al final)
        if (rotativoFin) {
            timelineEvents.push({
                time: sesionEnd,
                text: '⚠️ Rotativo AÚN ENCENDIDO al final de la sesión',
                priority: 2
            });
        }

        // Ordenar cronológicamente
        timelineEvents.sort((a, b) => a.time.getTime() - b.time.getTime());

        // ✅ NUEVO: Limitar timeline a máximo 10 eventos (los más prioritarios)
        const MAX_EVENTS = 10;
        let eventosSeleccionados = timelineEvents;
        
        if (timelineEvents.length > MAX_EVENTS) {
            // Mantener eventos de prioridad 1 y 2, luego completar con prioridad 3
            const prioridad1y2 = timelineEvents.filter(e => e.priority <= 2);
            const prioridad3 = timelineEvents.filter(e => e.priority === 3).slice(0, MAX_EVENTS - prioridad1y2.length);
            eventosSeleccionados = [...prioridad1y2, ...prioridad3].sort((a, b) => a.time.getTime() - b.time.getTime());
            
            logger.info(`Timeline simplificado: ${timelineEvents.length} → ${eventosSeleccionados.length} eventos`);
        }

        // Convertir a líneas de texto
        if (eventosSeleccionados.length > 0) {
            timeline.push('📋 Cronología de eventos clave:');
            timeline.push('');
            eventosSeleccionados.forEach(event => {
                timeline.push(`${timeFormatter.format(event.time)} – ${event.text}`);
            });
        } else {
            timeline.push('📋 Sesión sin eventos significativos registrados');
        }

        // Agregar resumen de tiempos al final (SIEMPRE)
        timeline.push('');
        timeline.push('⏱️ Resumen de tiempos:');
        timeline.push(`  • Rotativo encendido: ${formatDur(tiempoRotativoOn)}`);
        timeline.push(`  • Rotativo apagado: ${formatDur(tiempoRotativoOff)}`);
        timeline.push(`  • Distancia total: ${(distanciaMetros / 1000).toFixed(1)} km`);
        timeline.push(`  • Duración total: ${formatDur(duracionSegundos)}`);

        // Intervenciones (solo si hay, no duplicar)
        if (intervenciones.length > 0) {
            timeline.push('');
            timeline.push('🔥 Intervenciones detectadas:');
            for (const int of intervenciones) {
                timeline.push(`  • ${int.hora} en ${int.ubicacion} (${int.duracionMinutos} min)`);
            }
        }

        return timeline;
    }

    /**
     * Geocodifica cambios de rotativo en segmentos
     * ✅ MEJORADO: Incluir timestamp completo para evitar errores de parsing
     * ✅ NUEVO: Filtrar cambios de rotativo < 1 minuto (pruebas de sistema o errores)
     */
    private static async geocodificarCambiosRotativo(
        segments: Array<{
            startTime: Date;
            rotativoOn: boolean;
            startCoord: { lat: number; lng: number };
        }>,
        rotativoInicio: boolean,
        geocodificar?: boolean,
        geocodeFn?: GeocodeFunction
    ): Promise<Array<{ hora: string; timestamp: Date; encendido: boolean; ubicacion: string }>> {
        const cambiosRotativoTemp: Array<{ hora: string; timestamp: Date; encendido: boolean; ubicacion: string; duracionSegundos?: number }> = [];
        let rotativoAnterior = rotativoInicio;
        let timestampAnterior: Date | null = null;

        for (const seg of segments) {
            if (seg.rotativoOn !== rotativoAnterior) {
                let ubicacion = `${seg.startCoord.lat.toFixed(4)}, ${seg.startCoord.lng.toFixed(4)}`;
                if (geocodificar && geocodeFn) {
                    try {
                        ubicacion = await geocodeFn(seg.startCoord.lat, seg.startCoord.lng);
                    } catch (e) {
                        // Mantener coordenadas si falla
                    }
                }
                
                // Calcular duración del estado anterior si existe
                let duracionSegundos: number | undefined = undefined;
                if (timestampAnterior) {
                    duracionSegundos = (seg.startTime.getTime() - timestampAnterior.getTime()) / 1000;
                }
                
                cambiosRotativoTemp.push({
                    hora: seg.startTime.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' }),
                    timestamp: seg.startTime,
                    encendido: seg.rotativoOn,
                    ubicacion,
                    duracionSegundos
                });
                rotativoAnterior = seg.rotativoOn;
                timestampAnterior = seg.startTime;
            }
        }

        // ✅ NUEVO: Filtrar cambios < 60 segundos (1 minuto)
        const cambiosRotativo = cambiosRotativoTemp.filter((cambio, index) => {
            // Siempre incluir el primer cambio
            if (index === 0) return true;
            
            // Si el cambio anterior duró menos de 60 segundos, omitir AMBOS cambios (encendido Y apagado)
            if (cambio.duracionSegundos !== undefined && cambio.duracionSegundos < 60) {
                logger.info(`Filtrando cambio de rotativo < 1 min: ${cambio.duracionSegundos}s`);
                return false;
            }
            
            return true;
        }).map(cambio => ({
            hora: cambio.hora,
            timestamp: cambio.timestamp,
            encendido: cambio.encendido,
            ubicacion: cambio.ubicacion
        }));

        return cambiosRotativo;
    }

    /**
     * Genera resumen del día
     */
    private static generarResumenDia(salidas: Salida[], totalIntervenciones: number): string[] {
        const resumenDia: string[] = [];
        resumenDia.push(`🚒 Resumen operativo del día`);
        resumenDia.push(``);
        resumenDia.push(`${salidas.length} salida(s) registrada(s)`);
        resumenDia.push(`${totalIntervenciones} intervención(es) detectada(s)`);

        const distanciaTotalKm = salidas.reduce((sum, s) => sum + s.distanciaKm, 0);
        const duracionTotalMin = salidas.reduce((sum, s) => sum + s.duracionMinutos, 0);
        const horas = Math.floor(duracionTotalMin / 60);
        const minutos = duracionTotalMin % 60;

        resumenDia.push(``);
        resumenDia.push(`Distancia total recorrida: ${distanciaTotalKm.toFixed(2)} km`);
        resumenDia.push(`Tiempo operativo total: ${horas}h ${minutos}min`);

        return resumenDia;
    }

    /**
     * ✅ NUEVO: Genera narrativa simplificada para bomberos
     * ✅ MEJORADO: Incluye análisis de eventos de velocidad y estabilidad
     * Enfoque: historia clara, sin ruido técnico
     */
    private static generarNarrativaSimple(
        intervenciones: Intervencion[],
        segments: Array<{ startTime: Date; type: string; durationSeconds: number; rotativoOn: boolean; distanceMeters: number }>,
        sesionStart: Date,
        cambiosRotativo: Array<{ hora: string; timestamp: Date; encendido: boolean; ubicacion: string }>,
        velocidadMaxKmh: number,
        velocidadPromedioKmh: number,
        tiempoRotativoSegundos: number,
        tiempoSinRotativoSegundos: number,
        gpsEnSesion: Array<{ timestamp: Date; latitude: number; longitude: number; speed?: number }>
    ): {
        ubicacionPrincipal: string;
        secuenciaEventos: Array<{ hora: string; descripcion: string; esImportante: boolean }>;
        tiemposOperativos: { tiempoRespuestaMinutos: number; tiempoEmergenciaMinutos: number; tiempoRegresoMinutos: number };
        observaciones: string[];
    } {
        // 1. Ubicación principal (intervención más larga)
        let ubicacionPrincipal = 'Emergencia';
        if (intervenciones.length > 0) {
            const intervencionMasLarga = intervenciones.reduce((prev, curr) => 
                curr.duracionMinutos > prev.duracionMinutos ? curr : prev
            );
            ubicacionPrincipal = intervencionMasLarga.ubicacion;
        }

        // 2. Secuencia de eventos (máximo 5-6 hitos importantes)
        const secuenciaEventos: Array<{ hora: string; descripcion: string; esImportante: boolean }> = [];

        // Evento 1: Salida del parque
        const encendidoRotativo = cambiosRotativo.find(c => c.encendido);
        if (encendidoRotativo) {
            secuenciaEventos.push({
                hora: encendidoRotativo.hora,
                descripcion: `Salida del parque con rotativo encendido`,
                esImportante: false
            });
        }

        // Evento 2-N: Intervenciones (máximo 3 más importantes)
        const intervencionesOrdenadas = [...intervenciones]
            .sort((a, b) => b.duracionMinutos - a.duracionMinutos)
            .slice(0, 3); // Solo las 3 más largas
        
        for (const int of intervencionesOrdenadas) {
            const esLaMasLarga = int.duracionMinutos === Math.max(...intervenciones.map(i => i.duracionMinutos));
            secuenciaEventos.push({
                hora: int.hora,
                descripcion: `${esLaMasLarga ? 'Intervención PRINCIPAL' : 'Intervención'} en ${int.ubicacion} (${int.duracionMinutos} min)${esLaMasLarga ? ' ⚠️' : ''}`,
                esImportante: esLaMasLarga
            });
        }

        // Evento final: Regreso al parque
        const apagadoRotativo = cambiosRotativo.reverse().find(c => !c.encendido);
        if (apagadoRotativo) {
            secuenciaEventos.push({
                hora: apagadoRotativo.hora,
                descripcion: `Regreso al parque`,
                esImportante: false
            });
        }

        // Ordenar eventos por hora
        secuenciaEventos.sort((a, b) => a.hora.localeCompare(b.hora));

        // 3. Tiempos operativos
        let tiempoRespuestaMinutos = 0;
        let tiempoEmergenciaMinutos = intervenciones.reduce((sum, int) => sum + int.duracionMinutos, 0);
        let tiempoRegresoMinutos = 0;

        // ✅ CORRECCIÓN: Calcular tiempo de respuesta usando timestamps reales
        if (intervenciones.length > 0 && encendidoRotativo && intervenciones[0].timestamp) {
            const tiempoTranscurrido = intervenciones[0].timestamp.getTime() - encendidoRotativo.timestamp.getTime();
            tiempoRespuestaMinutos = Math.max(0, Math.round(tiempoTranscurrido / 60000));
        }

        // ✅ CORRECCIÓN: Calcular tiempo de regreso correctamente
        // Tiempo de regreso = desde que apagan rotativo hasta fin de sesión
        if (apagadoRotativo) {
            const ultimaIntervencion = intervenciones.length > 0 ? intervenciones[intervenciones.length - 1] : null;
            
            // Si hay una última intervención, calcular desde su fin
            if (ultimaIntervencion && ultimaIntervencion.timestamp) {
                const finIntervencion = new Date(ultimaIntervencion.timestamp.getTime() + (ultimaIntervencion.duracionMinutos * 60000));
                const tiempoTranscurrido = apagadoRotativo.timestamp.getTime() - finIntervencion.getTime();
                tiempoRegresoMinutos = Math.max(0, Math.round(tiempoTranscurrido / 60000));
            } else {
                // Si no hay intervenciones, calcular desde que apagan rotativo
                tiempoRegresoMinutos = Math.round(tiempoSinRotativoSegundos / 60);
            }
        }

        // ✅ MEJORADO V2: Observaciones más claras y sin redundancia (máximo 4)
        const observaciones: string[] = [];
        
        // 1. Análisis de velocidad y conducción
        const SPEED_LIMIT_HIGHWAY = 120; // km/h
        const excesosGraves = gpsEnSesion.filter(gps => (gps.speed || 0) > SPEED_LIMIT_HIGHWAY);
        
        if (excesosGraves.length > 5) {
            // Velocidades muy altas (>120 km/h) - posible emergencia con tráfico despejado
            observaciones.push(`⚠️ ${excesosGraves.length} puntos con velocidad >120 km/h (máxima: ${Math.round(velocidadMaxKmh)} km/h)`);
        }
        
        // 2. Análisis de tráfico
        if (velocidadPromedioKmh < 15) {
            // Tráfico denso o muchas paradas
            if (velocidadMaxKmh > 80) {
                observaciones.push(`Tráfico variable con frenazos frecuentes (promedio ${Math.round(velocidadPromedioKmh)} km/h, máxima ${Math.round(velocidadMaxKmh)} km/h)`);
            } else {
                observaciones.push(`Tráfico urbano denso (velocidad promedio ${Math.round(velocidadPromedioKmh)} km/h)`);
            }
        } else if (velocidadPromedioKmh >= 40) {
            // Buena fluidez
            observaciones.push(`✅ Buena fluidez de tráfico (velocidad promedio ${Math.round(velocidadPromedioKmh)} km/h)`);
        }

        // 3. Evaluación del tiempo de respuesta (SOLO si hay intervenciones)
        if (tiempoRespuestaMinutos > 0) {
            if (tiempoRespuestaMinutos <= 5) {
                observaciones.push(`✅ Tiempo de respuesta excelente: ${tiempoRespuestaMinutos} min`);
            } else if (tiempoRespuestaMinutos > 10) {
                observaciones.push(`⚠️ Tiempo de respuesta elevado: ${tiempoRespuestaMinutos} min (objetivo: <8 min)`);
            } else if (tiempoRespuestaMinutos > 8) {
                observaciones.push(`Tiempo de respuesta aceptable: ${tiempoRespuestaMinutos} min`);
            }
        }

        // 4. Duración de intervenciones
        if (intervenciones.length > 0) {
            const duracionMaxima = Math.max(...intervenciones.map(i => i.duracionMinutos));
            
            if (intervenciones.length > 2) {
                // Múltiples intervenciones
                observaciones.push(`Salida compleja: ${intervenciones.length} intervenciones (máxima: ${duracionMaxima} min)`);
            } else if (duracionMaxima > 30) {
                // Intervención larga
                observaciones.push(`Intervención prolongada: ${duracionMaxima} min`);
            } else if (duracionMaxima >= 20 && duracionMaxima <= 30) {
                // Intervención normal
                observaciones.push(`Intervención de duración estándar: ${duracionMaxima} min`);
            }
        }
        
        // Limitar a máximo 4 observaciones (priorizar las más importantes)
        const observacionesFinales = observaciones.slice(0, 4);

        return {
            ubicacionPrincipal,
            secuenciaEventos,
            tiemposOperativos: {
                tiempoRespuestaMinutos,
                tiempoEmergenciaMinutos,
                tiempoRegresoMinutos
            },
            observaciones: observacionesFinales
        };
    }
}

