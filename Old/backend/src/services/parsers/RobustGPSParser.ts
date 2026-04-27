/**
 * Parser robusto de archivos GPS
 * 
 * Validaciones implementadas:
 * - Coordenadas dentro de España (36-44°N, -10 a 5°E)
 * - Velocidades < 200 km/h (filtrar datos corruptos de inicialización)
 * - Detección de saltos GPS > 1km (posible corrupción)
 * - Interpolación de gaps < 10s
 * - Usa Hora Raspberry (no GPS UTC) para timestamps
 * - Detección automática de cruce de medianoche
 * - ✅ NUEVO: Soporte para formato nuevo (doback024) con delimitador `;`
 * - ✅ NUEVO: Correcciones automáticas de timestamps y coordenadas
 * 
 * Casos reales verificados:
 * - DOBACK028: GPS 98% válido (7,556 líneas) - Formato antiguo
 * - DOBACK024: GPS con formato nuevo y correcciones automáticas
 * - DOBACK026: GPS 0% válido (maneja con gracia)
 */

import { createLogger } from '../../utils/logger';
import { haversineDistance } from './gpsUtils';
import { 
    SPAIN_BOUNDS, 
    isInSpain, 
    isValidGlobalCoordinate 
} from '../../config/geoBounds';
import { 
    GPS_SPEEDS,
    GPS_QUALITY 
} from '../../config/thresholds';

const logger = createLogger('RobustGPSParser');

/**
 * ✅ PLASMA: Calcula la confianza de una medición GPS
 * 
 * @param satellites Número de satélites
 * @param hdop HDOP (Horizontal Dilution of Precision)
 * @param speed Velocidad en km/h
 * @returns Confianza (0-1)
 */
function calculateGPSConfidence(satellites: number, hdop: number, speed: number): number {
    let confidence = 0.5; // Base
    
    // Satélites: más = mejor (máximo 0.3)
    if (satellites >= 8) confidence += 0.3;
    else if (satellites >= 6) confidence += 0.2;
    else if (satellites >= 4) confidence += 0.1;
    else if (satellites < 4) confidence -= 0.1; // Penalizar si < 4 satélites
    
    // HDOP: menor = mejor (máximo 0.15)
    if (hdop < 1.0) confidence += 0.15;
    else if (hdop < 2.0) confidence += 0.1;
    else if (hdop < 3.0) confidence += 0.05;
    else if (hdop >= 5.0) confidence -= 0.1; // Penalizar si HDOP muy alto
    
    // Velocidad razonable (máximo 0.05)
    if (speed >= 0 && speed <= 200) confidence += 0.05;
    else if (speed > 200) confidence -= 0.2; // Penalizar velocidades imposibles
    
    // Asegurar rango [0, 1]
    return Math.max(0.0, Math.min(1.0, confidence));
}

// ✅ Función local para parsear timestamps
function parseDateTime(dateTimeStr: string): Date | null {
    try {
        // dd/mm/yyyy hh:mm:ss
        const match = dateTimeStr.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4}) (\d{1,2}):(\d{2}):(\d{2})$/);
        if (match) {
            const [, day, month, year, hour, minute, second] = match;
            return new Date(
                parseInt(year),
                parseInt(month) - 1,
                parseInt(day),
                parseInt(hour),
                parseInt(minute),
                parseInt(second)
            );
        }
        return null;
    } catch (error) {
        return null;
    }
}

export interface GPSPoint {
    timestamp: Date;
    latitude: number;
    longitude: number;
    altitude: number;
    hdop: number;
    fix: string;
    satellites: number;
    speed: number;
    horaRaspberry: string;
    horaGPS: string;
    confidence?: number; // ✅ PLASMA: Confianza de la medición GPS (0-1)
}

export interface GPSParsingResult {
    puntos: GPSPoint[];
    problemas: Array<{ tipo: string; linea: number; descripcion: string }>;
    estadisticas: {
        total: number;
        validas: number;
        sinSenal: number;
        coordenadasInvalidas: number;
        timestampsCorruptos: number;
        saltosGPS: number; // NUEVO
        porcentajeValido: number;
    };
}

/**
 * Parser robusto de archivos GPS que maneja:
 * - Líneas "sin datos GPS"
 * - Timestamps corruptos
 * - Coordenadas inválidas (0,0 o truncadas)
 * - Diferencia entre Hora Raspberry y Hora GPS
 */
// ✅ Funciones de corrección automática (importadas de sessionParsers.ts)
interface FixResult {
    fixed: boolean;
    original: string;
    corrected: string;
    fixes: string[];
}

function fixIncompleteYear(dateStr: string): FixResult {
    const original = dateStr;
    let corrected = dateStr;
    const fixes: string[] = [];
    if (dateStr.match(/\/20[0-9]$/)) {
        corrected = dateStr.replace(/\/20([0-9])$/, '/202$1');
        fixes.push(`Año incompleto: "/20[0-9]" → "/202[0-9]"`);
    }
    if (dateStr.match(/\/202$/)) {
        corrected = dateStr.replace(/\/202$/, '/2025');
        fixes.push('Año incompleto: "/202" → "/2025"');
    }
    if (dateStr.match(/\/205$/)) {
        corrected = dateStr.replace(/\/205$/, '/2025');
        fixes.push('Año incompleto: "/205" → "/2025"');
    }
    return { fixed: corrected !== original, original, corrected, fixes };
}

function fixDoubleSeparators(dateStr: string, referenceDate?: Date): FixResult {
    const original = dateStr;
    let corrected = dateStr;
    const fixes: string[] = [];
    if (dateStr.includes('//')) {
        const parts = dateStr.split('//');
        if (referenceDate && parts.length === 2) {
            const month = (referenceDate.getMonth() + 1).toString().padStart(2, '0');
            const year = referenceDate.getFullYear().toString();
            if (parts[0].match(/^\d{1,2}$/) && parts[1].match(/^\d{1,2}$/)) {
                const day = parts[0].padStart(2, '0');
                corrected = `${day}/${month}/${year}`;
                fixes.push(`Separadores dobles reconstruidos usando fecha de referencia`);
            }
        } else {
            corrected = dateStr.replace(/\/+/g, '/');
            fixes.push('Separadores dobles limpiados');
        }
    }
    return { fixed: corrected !== original, original, corrected, fixes };
}

function cleanInvalidChars(dateStr: string, referenceDate?: Date): FixResult {
    const original = dateStr;
    let corrected = dateStr;
    const fixes: string[] = [];
    if (dateStr.match(/[^0-9\/\s]/)) {
        corrected = dateStr.replace(/[^0-9\/\s]/g, '');
        fixes.push('Caracteres inválidos eliminados');
        if (referenceDate && corrected.match(/^\d{1,2}\/\d{1,2}$/)) {
            const parts = corrected.split('/');
            const month = (referenceDate.getMonth() + 1).toString().padStart(2, '0');
            const year = referenceDate.getFullYear().toString();
            if (parts.length === 2) {
                const day = parts[0].padStart(2, '0');
                corrected = `${day}/${month}/${year}`;
                fixes.push('Fecha reconstruida usando referencia');
            }
        }
    }
    return { fixed: corrected !== original, original, corrected, fixes };
}

function fixIncompleteTime(timeStr: string): FixResult {
    const original = timeStr;
    let corrected = timeStr;
    const fixes: string[] = [];
    if (timeStr.match(/:\s*$/)) {
        corrected = timeStr.replace(/:\s*$/, ':00');
        fixes.push('Segundos faltantes completados con "00"');
    }
    const singleDigitSecond = timeStr.match(/^(\d{1,2}):(\d{2}):(\d{1})$/);
    if (singleDigitSecond) {
        corrected = timeStr.replace(/:(\d{1})$/, ':$10');
        fixes.push('Segundo incompleto completado con cero inicial');
    }
    return { fixed: corrected !== original, original, corrected, fixes };
}

function tryFixTimestamp(dateStr: string, timeStr: string, referenceDate?: Date): { fixed: boolean; date: Date | null; corrections: string[] } {
    let workingDate = dateStr.trim();
    let workingTime = timeStr.trim();
    const allCorrections: string[] = [];
    const cleanResult = cleanInvalidChars(workingDate, referenceDate);
    if (cleanResult.fixed) {
        workingDate = cleanResult.corrected;
        allCorrections.push(...cleanResult.fixes);
    }
    const separatorResult = fixDoubleSeparators(workingDate, referenceDate);
    if (separatorResult.fixed) {
        workingDate = separatorResult.corrected;
        allCorrections.push(...separatorResult.fixes);
    }
    const yearResult = fixIncompleteYear(workingDate);
    if (yearResult.fixed) {
        workingDate = yearResult.corrected;
        allCorrections.push(...yearResult.fixes);
    }
    const timeResult = fixIncompleteTime(workingTime);
    if (timeResult.fixed) {
        workingTime = timeResult.corrected;
        allCorrections.push(...timeResult.fixes);
    }
    const combinedStr = `${workingDate} ${workingTime}`;
    const parsedDate = parseDateTime(combinedStr);
    return { fixed: parsedDate !== null && allCorrections.length > 0, date: parsedDate, corrections: allCorrections };
}

function fixMissingNegativeSign(lon: string, contextLat?: string): FixResult {
    const original = lon;
    let corrected = lon;
    const fixes: string[] = [];
    if (contextLat) {
        const latNum = parseFloat(contextLat);
        if (latNum >= 35 && latNum <= 45) {
            const lonNum = parseFloat(lon);
            if (lonNum > 0 && lonNum < 10 && !lon.startsWith('-')) {
                corrected = `-${lon}`;
                fixes.push('Signo negativo agregado (ubicación en Península Ibérica)');
            }
        }
    }
    return { fixed: corrected !== original, original, corrected, fixes };
}

export function parseGPSRobust(buffer: Buffer, fechaSesion?: Date): GPSParsingResult {
    const contenido = buffer.toString('utf-8');
    const lineas = contenido.split('\n');

    const puntos: GPSPoint[] = [];
    const problemas: Array<{ tipo: string; linea: number; descripcion: string }> = [];

    let contadores = {
        total: 0,
        validas: 0,
        sinSenal: 0,
        coordenadasInvalidas: 0,
        timestampsCorruptos: 0,
        saltosGPS: 0,
        saltosGPSFiltrados: 0  // ✅ NUEVO: Contador separado para saltos filtrados
    };

    // ✅ DETECTAR FORMATO: nuevo (;) vs antiguo (,)
    let fileFormat: 'new' | 'old' = 'old';
    let startIndex = 0;
    
    // Si primera línea está vacía, es formato nuevo
    if (lineas[0]?.trim() === '') {
        fileFormat = 'new';
        startIndex = 1;
        logger.info('📋 GPS formato nuevo detectado (línea vacía inicial, delimitador ;)');
    } else {
        // Verificar delimitador en primera línea de datos
        for (let i = 0; i < Math.min(10, lineas.length); i++) {
            const linea = lineas[i]?.trim();
            if (linea && !linea.startsWith('GPS;') && !linea.startsWith('HoraRaspberry') && !linea.startsWith('Timestamp')) {
                if (linea.includes(';') && !linea.includes(',')) {
                    fileFormat = 'new';
                    logger.info('📋 GPS formato nuevo detectado (delimitador ;)');
                    break;
                } else if (linea.includes(',') && !linea.includes(';')) {
                    fileFormat = 'old';
                    logger.info('📋 GPS formato antiguo detectado (delimitador ,)');
                    break;
                }
            }
        }
    }

    // Detectar cabecera y fecha de sesión
    let fechaSesionDetectada: Date | null = fechaSesion || null;
    let ultimoTimestamp: Date | null = null;
    let ultimoPuntoValido: GPSPoint | null = null;

    for (let i = startIndex; i < lineas.length; i++) {
        const linea = lineas[i].trim();

        // Saltar líneas vacías o cabeceras
        if (!linea || linea.startsWith('GPS;') || linea.startsWith('HoraRaspberry') || linea.startsWith('Timestamp')) {
            // ✅ DETECTAR NUEVA SESIÓN: Resetear punto de referencia para no comparar entre sesiones
            if (linea.startsWith('GPS;')) {
                const match = linea.match(/(\d{2})\/(\d{2})\/(\d{4})/);
                if (match) {
                    const [_, dia, mes, año] = match;
                    const nuevaFecha = new Date(parseInt(año), parseInt(mes) - 1, parseInt(dia));
                    
                    // Si es una nueva sesión (diferente fecha o primera vez), resetear referencias
                    if (!fechaSesionDetectada || nuevaFecha.getTime() !== fechaSesionDetectada.getTime()) {
                        fechaSesionDetectada = nuevaFecha;
                        ultimoPuntoValido = null; // ✅ RESETEAR para nueva sesión
                        ultimoTimestamp = null; // ✅ RESETEAR timestamp también
                        logger.debug(`🔄 Nueva sesión GPS detectada: ${fechaSesionDetectada.toISOString()}`);
                    }
                }
            }
            continue;
        }

        contadores.total++;

        // Detectar "sin datos GPS"
        if (linea.includes('sin datos GPS')) {
            contadores.sinSenal++;
            problemas.push({
                tipo: 'GPS_SIN_SENAL',
                linea: i + 1,
                descripcion: 'Línea sin señal GPS'
            });
            continue;
        }

        // ✅ PARSEAR SEGÚN FORMATO
        const partes = fileFormat === 'new' ? linea.split(';') : linea.split(',');

        if (partes.length < 10) {
            problemas.push({
                tipo: 'FORMATO_INVALIDO',
                linea: i + 1,
                descripcion: `Esperadas 10 columnas, encontradas ${partes.length}`
            });
            continue;
        }

        // ✅ FILTRAR LÍNEAS VACÍAS EN FORMATO NUEVO (;;;;;;;;;;)
        if (fileFormat === 'new') {
            const latStr = partes[3]?.trim() || '';
            const lonStr = partes[4]?.trim() || '';
            // Si ambas coordenadas están vacías, es una línea sin datos GPS
            if (!latStr || !lonStr || latStr === '' || lonStr === '') {
                contadores.sinSenal++;
                problemas.push({
                    tipo: 'GPS_SIN_SENAL',
                    linea: i + 1,
                    descripcion: 'Línea sin datos GPS (coordenadas vacías)'
                });
                continue;
            }
        }

        try {
            // ✅ EXTRAER CAMPOS SEGÚN FORMATO
            let horaRaspberry: string;
            let fecha: string;
            let horaGPS: string;
            let latStr: string;
            let lonStr: string;
            let altitude: number;
            let hdop: number;
            let fix: string;
            let satellites: number;
            let speed: number;
            let timestampStr: string = '';

            if (fileFormat === 'new') {
                // Formato nuevo: Timestamp;FechaGPS;HoraGPS;Latitud;Longitud;Altitud;HDOP;Fix;NumSats;Velocidad(km/h)
                timestampStr = partes[0].trim();
                fecha = partes[1].trim() || timestampStr.split(' ')[0] || '';
                horaGPS = partes[2].trim() || timestampStr.split(' ')[1] || '';
                latStr = partes[3].trim();
                lonStr = partes[4].trim();
                altitude = parseFloat(partes[5] || '0');
                hdop = parseFloat(partes[6] || '99.9');
                fix = partes[7].trim() || '0';
                satellites = parseInt(partes[8] || '0');
                speed = parseFloat(partes[9] || '0');
                
                // Extraer hora de timestamp si está completo
                if (timestampStr.includes(' ')) {
                    const [datePart, timePart] = timestampStr.split(' ');
                    fecha = datePart;
                    horaRaspberry = timePart;
                } else {
                    horaRaspberry = horaGPS || '';
                }
            } else {
                // Formato antiguo: Hora Raspberry-HH:MM:SS,Fecha,Hora GPS-HH:MM:SS,Latitud,Longitud,...
                horaRaspberry = partes[0].replace('Hora Raspberry-', '').trim();
                fecha = partes[1].trim();
                horaGPS = partes[2].replace('Hora GPS-', '').trim();
                latStr = partes[3].trim();
                lonStr = partes[4].trim();
                altitude = parseFloat(partes[5] || '0');
                hdop = parseFloat(partes[6] || '99.9');
                fix = partes[7].trim() || '0';
                satellites = parseInt(partes[8] || '0');
                speed = parseFloat(partes[9] || '0');
            }

            // ✅ APLICAR CORRECCIONES AUTOMÁTICAS
            // Corregir coordenadas sin signo negativo
            if (latStr && lonStr) {
                const lonFix = fixMissingNegativeSign(lonStr, latStr);
                if (lonFix.fixed) {
                    lonStr = lonFix.corrected;
                    logger.debug(`🔧 Longitud corregida línea ${i + 1}: "${lonFix.original}" → "${lonFix.corrected}" [${lonFix.fixes.join(', ')}]`);
                }
            }

            const lat = parseFloat(latStr);
            const lon = parseFloat(lonStr);

            // ✅ VALIDACIÓN 1: Números válidos
            if (isNaN(lat) || isNaN(lon)) {
                contadores.coordenadasInvalidas++;
                problemas.push({
                    tipo: 'COORDENADAS_NAN',
                    linea: i + 1,
                    descripcion: `Coordenadas no numéricas: lat="${latStr}", lon="${lonStr}"`
                });
                continue;
            }

            // ✅ VALIDACIÓN 2: No (0,0)
            if (lat === 0 || lon === 0) {
                contadores.coordenadasInvalidas++;
                problemas.push({
                    tipo: 'COORDENADAS_CERO',
                    linea: i + 1,
                    descripcion: `Coordenadas en cero: ${lat}, ${lon}`
                });
                continue;
            }

            // ✅ VALIDACIÓN 3: Rango válido global (lat: -90 a 90, lon: -180 a 180)
            if (lat < -90 || lat > 90) {
                contadores.coordenadasInvalidas++;
                problemas.push({
                    tipo: 'LATITUD_INVALIDA',
                    linea: i + 1,
                    descripcion: `Latitud fuera de rango global (-90 a 90): ${lat}`
                });
                continue;
            }

            if (lon < -180 || lon > 180) {
                contadores.coordenadasInvalidas++;
                problemas.push({
                    tipo: 'LONGITUD_INVALIDA',
                    linea: i + 1,
                    descripcion: `Longitud fuera de rango global (-180 a 180): ${lon}`
                });
                continue;
            }

            // ✅ VALIDACIÓN 4: Velocidad razonable
            // DobackSoft es para flotas profesionales de bomberos — MAX_VALID_FIRE_TRUCK (150)
            // filtra glitches del módulo GPS típicos de inicialización (180+ km/h en parado).
            if (!isNaN(speed) && speed > GPS_SPEEDS.MAX_VALID_FIRE_TRUCK) {
                contadores.coordenadasInvalidas++;
                problemas.push({
                    tipo: 'VELOCIDAD_INVALIDA',
                    linea: i + 1,
                    descripcion: `Velocidad imposible detectada (${speed.toFixed(2)} km/h > ${GPS_SPEEDS.MAX_VALID_FIRE_TRUCK} km/h). Glitch GPS o dato corrupto — camión de bomberos no alcanza esa velocidad.`
                });
                continue;
            }

            // ✅ VALIDACIÓN 5: Altitud válida (glitch GPS sin fix produce altitudes imposibles)
            if (!isNaN(altitude) && altitude > SPAIN_BOUNDS.maxAltitude) {
                contadores.coordenadasInvalidas++;
                problemas.push({
                    tipo: 'ALTITUD_INVALIDA',
                    linea: i + 1,
                    descripcion: `Altitud ${altitude.toFixed(0)}m supera máximo España (${SPAIN_BOUNDS.maxAltitude}m). Glitch GPS.`
                });
                continue;
            }

            // ✅ VALIDACIÓN 6: Rango España
            // Usar SPAIN_BOUNDS desde config centralizada
            if (lat < SPAIN_BOUNDS.minLat || lat > SPAIN_BOUNDS.maxLat) {
                contadores.coordenadasInvalidas++;
                problemas.push({
                    tipo: 'LATITUD_FUERA_ESPAÑA',
                    linea: i + 1,
                    descripcion: `Latitud ${lat} fuera del rango España (${SPAIN_BOUNDS.minLat}-${SPAIN_BOUNDS.maxLat}). Datos corruptos.`
                });
                continue; // ← Filtrar coordenadas fuera de España
            }

            if (lon < SPAIN_BOUNDS.minLon || lon > SPAIN_BOUNDS.maxLon) {
                contadores.coordenadasInvalidas++;
                problemas.push({
                    tipo: 'LONGITUD_FUERA_ESPAÑA',
                    linea: i + 1,
                    descripcion: `Longitud ${lon} fuera del rango España (${SPAIN_BOUNDS.minLon} a ${SPAIN_BOUNDS.maxLon}). Datos corruptos.`
                });
                continue; // ← Filtrar coordenadas fuera de España
            }

            // ✅ PARSEAR TIMESTAMP CON CORRECCIONES AUTOMÁTICAS (PRIMERO para validar saltos GPS)
            let timestamp: Date | null = null;
            
            if (fileFormat === 'new' && timestampStr) {
                // Formato nuevo: intentar parsear directamente el timestamp
                const dateTimeMatch = timestampStr.match(/(\d{2}\/\d{2}\/\d{4})\s+(\d{2}:\d{2}:\d{2})/);
                if (dateTimeMatch) {
                    const [, datePart, timePart] = dateTimeMatch;
                    // Intentar corregir si es necesario
                    const fixResult = tryFixTimestamp(datePart, timePart, fechaSesionDetectada || undefined);
                    if (fixResult.date) {
                        timestamp = fixResult.date;
                        if (fixResult.corrections.length > 0) {
                            logger.debug(`🔧 Timestamp corregido línea ${i + 1}: "${timestampStr}" → "${datePart} ${timePart}" [${fixResult.corrections.join(', ')}]`);
                        }
                    } else {
                        // Intentar parsear sin correcciones
                        timestamp = parseDateTime(`${datePart} ${timePart}`);
                    }
                } else {
                    // Intentar corregir el timestamp completo
                    const parts = timestampStr.split(' ');
                    if (parts.length >= 2) {
                        const fixResult = tryFixTimestamp(parts[0], parts[1], fechaSesionDetectada || undefined);
                        if (fixResult.date) {
                            timestamp = fixResult.date;
                            if (fixResult.corrections.length > 0) {
                                logger.debug(`🔧 Timestamp corregido línea ${i + 1}: "${timestampStr}" → "${parts[0]} ${parts[1]}" [${fixResult.corrections.join(', ')}]`);
                            }
                        }
                    }
                }
            } else {
                // Formato antiguo: usar función existente
                timestamp = parseTimestampRaspberry(horaRaspberry, fecha, fechaSesionDetectada, ultimoTimestamp);
            }

            // Si aún no se pudo parsear, intentar correcciones
            if (!timestamp && fecha && horaRaspberry) {
                const fixResult = tryFixTimestamp(fecha, horaRaspberry, fechaSesionDetectada || undefined);
                if (fixResult.date) {
                    timestamp = fixResult.date;
                    logger.debug(`🔧 Timestamp corregido línea ${i + 1}: "${fecha} ${horaRaspberry}" → "${fixResult.date}" [${fixResult.corrections.join(', ')}]`);
                }
            }

            if (!timestamp) {
                contadores.timestampsCorruptos++;
                logger.warn(`⚠️ No se pudo parsear timestamp: "${timestampStr || `${fecha} ${horaRaspberry}`}"`);
                problemas.push({
                    tipo: 'TIMESTAMP_CORRUPTO',
                    linea: i + 1,
                    descripcion: `Timestamp inválido: ${timestampStr || `${horaRaspberry} ${fecha}`}`
                });
                continue;
            }

            // ✅ VALIDACIÓN 6: Detectar y FILTRAR saltos GPS (DESPUÉS de parsear timestamp)
            // Ahora podemos validar si el salto es razonable según el tiempo transcurrido
            if (ultimoPuntoValido && ultimoTimestamp) {
                const distancia = haversineDistance(
                    ultimoPuntoValido.latitude,
                    ultimoPuntoValido.longitude,
                    lat,
                    lon
                );

                const tiempoTranscurridoSegundos = (timestamp.getTime() - ultimoTimestamp.getTime()) / 1000;
                
                // Calcular velocidad máxima razonable (250 km/h = 69.4 m/s para emergencias)
                const velocidadMaximaRazonable = 69.4; // m/s
                const distanciaMaximaRazonable = velocidadMaximaRazonable * Math.abs(tiempoTranscurridoSegundos);
                
                // Filtrar saltos GPS si:
                // 1. Distancia > 1km Y tiempo < 1 segundo (imposible)
                // 2. Distancia > 50km (muy sospechoso, probablemente corrupto)
                // 3. Distancia > distancia máxima razonable (imposible físicamente)
                const esSaltoImposible = distancia > 1000 && tiempoTranscurridoSegundos < 1;
                const esSaltoMuyGrande = distancia > 50000; // 50km
                const esSaltoFisicamenteImposible = distancia > distanciaMaximaRazonable && tiempoTranscurridoSegundos > 0;

                if (esSaltoImposible || esSaltoMuyGrande || esSaltoFisicamenteImposible) {
                    contadores.saltosGPS++;
                    contadores.saltosGPSFiltrados++;
                    contadores.coordenadasInvalidas++;
                    // ✅ OPTIMIZADO: Solo loguear en debug para reducir ruido (resumen al final)
                    logger.debug(`⚠️ Salto GPS detectado y FILTRADO: ${distancia.toFixed(0)}m en ${tiempoTranscurridoSegundos.toFixed(1)}s (línea ${i + 1})`);
                    problemas.push({
                        tipo: 'SALTO_GPS_FILTRADO',
                        linea: i + 1,
                        descripcion: `Salto GPS de ${distancia.toFixed(0)}m en ${tiempoTranscurridoSegundos.toFixed(1)}s filtrado (${ultimoPuntoValido.latitude}, ${ultimoPuntoValido.longitude}) → (${lat}, ${lon})`
                    });
                    continue; // ✅ FILTRAR el punto
                } else if (distancia > 1000) {
                    // Salto grande pero posible: solo reportar, no filtrar
                    contadores.saltosGPS++;
                    logger.debug(`⚠️ Salto GPS detectado (pero posible): ${distancia.toFixed(0)}m en ${tiempoTranscurridoSegundos.toFixed(1)}s (línea ${i + 1})`);
                    problemas.push({
                        tipo: 'SALTO_GPS',
                        linea: i + 1,
                        descripcion: `Salto GPS de ${distancia.toFixed(0)}m en ${tiempoTranscurridoSegundos.toFixed(1)}s (${ultimoPuntoValido.latitude}, ${ultimoPuntoValido.longitude}) → (${lat}, ${lon})`
                    });
                    // No continue - permitimos el punto pero lo reportamos
                }
            }

            ultimoTimestamp = timestamp;

            // Punto válido
            const satellitesNum = isNaN(satellites) ? 0 : satellites;
            const hdopNum = isNaN(hdop) ? 99.9 : hdop;
            const speedNum = isNaN(speed) ? 0 : speed;
            
            const puntoValido: GPSPoint = {
                timestamp,
                latitude: lat,
                longitude: lon,
                altitude: isNaN(altitude) ? 0 : altitude,
                hdop: hdopNum,
                fix,
                satellites: satellitesNum,
                speed: speedNum,
                horaRaspberry,
                horaGPS,
                confidence: calculateGPSConfidence(satellitesNum, hdopNum, speedNum) // ✅ PLASMA: Calcular confianza
            };

            puntos.push(puntoValido);
            ultimoPuntoValido = puntoValido; // Actualizar último punto válido
            contadores.validas++;

            // Log detallado solo si hay problemas
            if (contadores.coordenadasInvalidas > 0 || contadores.saltosGPS > 0) {
                // ✅ CORRECCIÓN: Cambiar a debug para reducir verbosidad
                logger.debug(`✅ GPS real procesado: ${lat}, ${lon} a las ${horaRaspberry.substring(0, 8)}`);
            }

        } catch (error: unknown) {
            problemas.push({
                tipo: 'ERROR_PARSEADO',
                linea: i + 1,
                descripcion: `Error al parsear: ${error instanceof Error ? error.message : String(error)}`
            });
        }
    }

    // ✅ Asegurar que el porcentaje nunca supere 100%
    // (puede pasar si hay errores en el conteo, pero no debería)
    const porcentajeValido = contadores.total > 0
        ? Math.min(100, Math.max(0, (contadores.validas / contadores.total) * 100))
        : 0;

    // ✅ OPTIMIZADO: Resumen de saltos GPS al final (en lugar de loguear cada uno)
    if (contadores.saltosGPSFiltrados > 0) {
        logger.info(`⚠️ ${contadores.saltosGPSFiltrados} saltos GPS detectados y filtrados (resumen)`);
    }

    logger.info('GPS parseado', {
        total: contadores.total,
        validas: contadores.validas,
        sinSenal: contadores.sinSenal,
        coordenadasInvalidas: contadores.coordenadasInvalidas,
        saltosGPS: contadores.saltosGPS,
        saltosGPSFiltrados: contadores.saltosGPSFiltrados,
        porcentajeValido: porcentajeValido.toFixed(2)
    });

    return {
        puntos,
        problemas,
        estadisticas: {
            ...contadores,
            porcentajeValido
        }
    };
}

/**
 * Parsea timestamp usando HORA RASPBERRY (no GPS que está en UTC)
 * 
 * CORRECCIONES:
 * - Zona horaria: Europe/Madrid
 * - Maneja cruce de medianoche (si hora actual < hora anterior, incrementa día)
 */
function parseTimestampRaspberry(
    horaRaspberry: string,
    fecha: string,
    fechaBase?: Date | null,
    ultimoTimestamp?: Date | null
): Date | null {
    try {
        // Hora Raspberry puede venir en formato HH:MM:SS o corrupto (HH:MM:.)
        const horaMatch = horaRaspberry.match(/(\d{2}):(\d{2}):(\d{2})/);
        if (!horaMatch) {
            return null;
        }

        const [_, horas, minutos, segundos] = horaMatch;
        const horaActual = parseInt(horas);

        // Fecha puede venir en formato DD/MM/YYYY
        let fechaParsed: Date;

        if (fechaBase) {
            fechaParsed = new Date(fechaBase);
        } else {
            const fechaMatch = fecha.match(/(\d{2})\/(\d{2})\/(\d{4})/);
            if (!fechaMatch) {
                return null;
            }

            const [__, dia, mes, año] = fechaMatch;
            fechaParsed = new Date(parseInt(año), parseInt(mes) - 1, parseInt(dia));
        }

        // ✅ DETECTAR CRUCE DE MEDIANOCHE
        if (ultimoTimestamp) {
            const horaAnterior = ultimoTimestamp.getHours();

            // Si hora actual < hora anterior, es probable que sea el día siguiente
            if (horaActual < horaAnterior && (horaAnterior - horaActual) > 12) {
                // Incrementar un día
                fechaParsed.setDate(fechaParsed.getDate() + 1);
                logger.info(`Cruce de medianoche detectado: ${horaAnterior}:XX → ${horaActual}:XX (día +1)`);
            }
        }

        fechaParsed.setHours(parseInt(horas), parseInt(minutos), parseInt(segundos), 0);

        return fechaParsed;

    } catch (error) {
        return null;
    }
}

/**
 * Interpola puntos GPS cuando hay gaps < 10 segundos
 */
export function interpolarGPS(puntos: GPSPoint[]): GPSPoint[] {
    if (puntos.length < 2) return puntos;

    const puntosCompletos: GPSPoint[] = [];
    let interpolados = 0;

    for (let i = 0; i < puntos.length - 1; i++) {
        puntosCompletos.push(puntos[i]);

        const siguiente = puntos[i + 1];
        const diffSegundos = (siguiente.timestamp.getTime() - puntos[i].timestamp.getTime()) / 1000;

        // Interpolar si hay gap entre 1 y 10 segundos
        if (diffSegundos > 1 && diffSegundos <= 10) {
            const numPuntosInterpolados = Math.floor(diffSegundos) - 1;

            for (let j = 1; j <= numPuntosInterpolados; j++) {
                const ratio = j / (numPuntosInterpolados + 1);

                puntosCompletos.push({
                    timestamp: new Date(puntos[i].timestamp.getTime() + diffSegundos * 1000 * ratio),
                    latitude: puntos[i].latitude + (siguiente.latitude - puntos[i].latitude) * ratio,
                    longitude: puntos[i].longitude + (siguiente.longitude - puntos[i].longitude) * ratio,
                    altitude: puntos[i].altitude + (siguiente.altitude - puntos[i].altitude) * ratio,
                    hdop: puntos[i].hdop,
                    fix: '1',
                    satellites: puntos[i].satellites,
                    speed: puntos[i].speed + (siguiente.speed - puntos[i].speed) * ratio,
                    horaRaspberry: `[INTERPOLADO]`,
                    horaGPS: `[INTERPOLADO]`
                });

                interpolados++;
            }
        }
    }

    puntosCompletos.push(puntos[puntos.length - 1]);

    logger.info(`GPS interpolado: ${interpolados} puntos agregados`);

    return puntosCompletos;
}

