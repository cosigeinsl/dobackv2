import { logger } from './logger';

interface GPSPoint {
    timestamp: Date;
    latitude: number;
    longitude: number;
    altitude: number;
    speed: number;
    satellites?: number;
    hdop?: number;
    fix?: number;
    heading?: number;
    accuracy?: number;
}

interface CANData {
    timestamp: string;
    engineRpm: number;
    vehicleSpeed: number;
    fuelSystemStatus: number;
}

interface StabilityData {
    timestamp: string;
    ax: number;
    ay: number;
    az: number;
    gx: number;
    gy: number;
    gz: number;
    si: number;
    accmag: number;
}

interface RotativoData {
    timestamp: string;
    state: number;
}

// ✅ NUEVO: Estructura mejorada con información de sesión
export interface ParsedSession<T> {
    sessionNumber: number;
    startTime: Date;
    endTime: Date;
    vehicleId: string;
    data: T[];
    lineStart: number;
    lineEnd: number;
    measurementCount: number;
}

export interface ParsedFileResult<T> {
    sessions: ParsedSession<T>[];
    metadata: {
        totalSessions: number;
        totalMeasurements: number;
        fileFormat: 'old' | 'new';
        vehicleId: string;
        date: string;
        sessionNumbers: number[];
    };
    warnings: string[];
    errors: string[];
}

// Parsear timestamps en varios formatos
function parseDateTime(dateTimeStr: string): Date | null {
    try {
        // dd/mm/yyyy hh:mm:ss
        const match1 = dateTimeStr.match(
            /^(\d{1,2})\/(\d{1,2})\/(\d{4}) (\d{1,2}):(\d{2}):(\d{2})$/
        );
        if (match1) {
            const [, day, month, year, hour, minute, second] = match1;
            return new Date(
                parseInt(year),
                parseInt(month) - 1,
                parseInt(day),
                parseInt(hour),
                parseInt(minute),
                parseInt(second)
            );
        }

        // dd/mm/yyyy hh:mm:ssAM/PM (formato de estabilidad)
        const match2 = dateTimeStr.match(
            /^(\d{1,2})\/(\d{1,2})\/(\d{4}) (\d{1,2}):(\d{2}):(\d{2})(AM|PM)$/
        );
        if (match2) {
            const [, day, month, year, hour, minute, second, ampm] = match2;
            let hour24 = parseInt(hour);
            if (ampm === 'PM' && hour24 !== 12) hour24 += 12;
            if (ampm === 'AM' && hour24 === 12) hour24 = 0;
            return new Date(
                parseInt(year),
                parseInt(month) - 1,
                parseInt(day),
                hour24,
                parseInt(minute),
                parseInt(second)
            );
        }

        // MM/DD/YYYY hh:mm:ssAM/PM (formato del CAN traducido)
        const match3 = dateTimeStr.match(
            /^(\d{1,2})\/(\d{1,2})\/(\d{4}) (\d{1,2}):(\d{2}):(\d{2})(AM|PM)$/
        );
        if (match3) {
            const [, month, day, year, hour, minute, second, ampm] = match3;
            let hour24 = parseInt(hour);
            if (ampm === 'PM' && hour24 !== 12) hour24 += 12;
            if (ampm === 'AM' && hour24 === 12) hour24 = 0;
            return new Date(
                parseInt(year),
                parseInt(month) - 1,
                parseInt(day),
                hour24,
                parseInt(minute),
                parseInt(second)
            );
        }

        // Nuevo: Manejar timestamps malformados como "13/06/2025 17:31:8:00:00"
        const match4 = dateTimeStr.match(
            /^(\d{1,2})\/(\d{1,2})\/(\d{4}) (\d{1,2}):(\d{1,2}):(\d{1,2}):(\d{2}):(\d{2})$/
        );
        if (match4) {
            const [, day, month, year, hour, minute, second] = match4;
            // Validar rangos
            const h = parseInt(hour);
            const m = parseInt(minute);
            const s = parseInt(second);

            if (h >= 0 && h <= 23 && m >= 0 && m <= 59 && s >= 0 && s <= 59) {
                return new Date(parseInt(year), parseInt(month) - 1, parseInt(day), h, m, s);
            }
        }

        // Nuevo: Manejar timestamps con formato "13/06/2025 17:31:8" (sin segundos)
        const match5 = dateTimeStr.match(
            /^(\d{1,2})\/(\d{1,2})\/(\d{4}) (\d{1,2}):(\d{1,2}):(\d{1,2})$/
        );
        if (match5) {
            const [, day, month, year, hour, minute, second] = match5;
            // Validar rangos
            const h = parseInt(hour);
            const m = parseInt(minute);
            const s = parseInt(second);

            if (h >= 0 && h <= 23 && m >= 0 && m <= 59 && s >= 0 && s <= 59) {
                return new Date(parseInt(year), parseInt(month) - 1, parseInt(day), h, m, s);
            }
        }

        // Intentar parsing directo como fallback
        const directParse = new Date(dateTimeStr);
        if (!isNaN(directParse.getTime())) {
            return directParse;
        }

        logger.warn(`⚠️ No se pudo parsear timestamp: "${dateTimeStr}"`);
        return null;
    } catch (error) {
        logger.warn(`⚠️ Error parseando timestamp: "${dateTimeStr}" - ${error}`);
        return null;
    }
}

function cleanLine(line: string): string {
    return line.replace(/\r|\n/g, '').trim();
}

function findCANField(rowData: Record<string, string>, fieldNames: string[]): string | null {
    for (const name of fieldNames) {
        for (const key in rowData) {
            if (key.toLowerCase().includes(name.toLowerCase())) {
                return rowData[key];
            }
        }
    }
    return null;
}

// ✅ NUEVO: Sistema de corrección automática de errores
interface FixResult {
    fixed: boolean;
    original: string;
    corrected: string;
    fixes: string[];
}

/**
 * Corrige años incompletos en fechas (ej: "20/11/202" → "20/11/2025", "20/12/205" → "20/12/2025")
 */
function fixIncompleteYear(dateStr: string): FixResult {
    const original = dateStr;
    let corrected = dateStr;
    const fixes: string[] = [];

    // Patrón: año que termina en /20X donde X es un solo dígito (0-9)
    if (dateStr.match(/\/20[0-9]$/)) {
        corrected = dateStr.replace(/\/20([0-9])$/, '/202$1');
        fixes.push(`Año incompleto: "/20[0-9]" → "/202[0-9]"`);
    }

    // Patrón: año que termina en /202 sin el último dígito
    if (dateStr.match(/\/202$/)) {
        corrected = dateStr.replace(/\/202$/, '/2025');
        fixes.push('Año incompleto: "/202" → "/2025"');
    }

    // Patrón: año que termina en /205 sin el último dígito
    if (dateStr.match(/\/205$/)) {
        corrected = dateStr.replace(/\/205$/, '/2025');
        fixes.push('Año incompleto: "/205" → "/2025"');
    }

    return {
        fixed: corrected !== original,
        original,
        corrected,
        fixes
    };
}

/**
 * Limpia separadores dobles en fechas (ej: "29//20" → "29/11/2025")
 */
function fixDoubleSeparators(dateStr: string, referenceDate?: Date): FixResult {
    const original = dateStr;
    let corrected = dateStr;
    const fixes: string[] = [];

    // Detectar separadores dobles o múltiples
    if (dateStr.includes('//')) {
        // Intentar reconstruir la fecha
        const parts = dateStr.split('//');

        // Si tenemos referencia de fecha (mes y año)
        if (referenceDate && parts.length === 2) {
            const month = (referenceDate.getMonth() + 1).toString().padStart(2, '0');
            const year = referenceDate.getFullYear().toString();

            // Reconstruir: "29//20" → "29/11/2025"
            if (parts[0].match(/^\d{1,2}$/) && parts[1].match(/^\d{1,2}$/)) {
                const day = parts[0].padStart(2, '0');
                corrected = `${day}/${month}/${year}`;
                fixes.push(`Separadores dobles reconstruidos usando fecha de referencia`);
            }
        } else {
            // Solo limpiar separadores dobles
            corrected = dateStr.replace(/\/+/g, '/');
            fixes.push('Separadores dobles limpiados');
        }
    }

    return {
        fixed: corrected !== original,
        original,
        corrected,
        fixes
    };
}

/**
 * Limpia caracteres invalidos de fechas (ej: "A* 76/20" -> "76/20")
 */
function cleanInvalidChars(dateStr: string, referenceDate?: Date): FixResult {
    const original = dateStr;
    let corrected = dateStr;
    const fixes: string[] = [];

    // Detectar caracteres no numéricos (excepto / y espacios)
    if (dateStr.match(/[^0-9\/\s]/)) {
        // Limpiar caracteres inválidos
        corrected = dateStr.replace(/[^0-9\/\s]/g, '');
        fixes.push('Caracteres inválidos eliminados');

        // Si después de limpiar queda una estructura parecida a fecha, intentar reconstruir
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

    return {
        fixed: corrected !== original,
        original,
        corrected,
        fixes
    };
}

/**
 * Completa horas incompletas (ej: "08:42:" → "08:42:00", "08:27:3" → "08:27:03")
 */
function fixIncompleteTime(timeStr: string): FixResult {
    const original = timeStr;
    let corrected = timeStr;
    const fixes: string[] = [];

    // Caso 1: Termina en ":" sin segundos
    if (timeStr.match(/:\s*$/)) {
        corrected = timeStr.replace(/:\s*$/, ':00');
        fixes.push('Segundos faltantes completados con "00"');
    }

    // Caso 2: Tiene formato HH:MM:S donde S es un solo dígito
    const singleDigitSecond = timeStr.match(/^(\d{1,2}):(\d{2}):(\d{1})$/);
    if (singleDigitSecond) {
        corrected = timeStr.replace(/:(\d{1})$/, ':$10');
        fixes.push('Segundo incompleto completado con cero inicial');
    }

    // Caso 3: Tiene formato HH:M:SS donde M es un solo dígito
    const singleDigitMinute = timeStr.match(/^(\d{1,2}):(\d{1}):(\d{2})$/);
    if (singleDigitMinute) {
        corrected = timeStr.replace(/:(\d{1}):/, ':$10:');
        fixes.push('Minuto incompleto completado con cero inicial');
    }

    // Caso 4: Tiene formato H:MM:SS donde H es un solo dígito (sin cero inicial)
    if (timeStr.match(/^\d{1}:\d{2}:\d{2}$/)) {
        corrected = timeStr.replace(/^(\d{1}):/, '0$1:');
        fixes.push('Hora completada con cero inicial');
    }

    return {
        fixed: corrected !== original,
        original,
        corrected,
        fixes
    };
}

/**
 * Corrige coordenadas sin signo negativo cuando es obvio que debería tenerlo
 */
function fixMissingNegativeSign(lon: string, contextLat?: string): FixResult {
    const original = lon;
    let corrected = lon;
    const fixes: string[] = [];

    // Si la longitud es positiva pero estamos en España (lat ~40, lon debería ser ~-3.6)
    if (contextLat) {
        const latNum = parseFloat(contextLat);
        // Si estamos en la Península Ibérica (lat 35-45, lon debería ser negativo)
        if (latNum >= 35 && latNum <= 45) {
            const lonNum = parseFloat(lon);
            // Si la longitud es positiva pero pequeña (< 10), probablemente falta el signo
            if (lonNum > 0 && lonNum < 10 && !lon.startsWith('-')) {
                corrected = `-${lon}`;
                fixes.push('Signo negativo agregado (ubicación en Península Ibérica)');
            }
        }
    }

    return {
        fixed: corrected !== original,
        original,
        corrected,
        fixes
    };
}

/**
 * Intenta corregir automáticamente un timestamp malformado
 */
function tryFixTimestamp(
    dateStr: string,
    timeStr: string,
    referenceDate?: Date
): { fixed: boolean; date: Date | null; corrections: string[] } {
    let workingDate = dateStr.trim();
    let workingTime = timeStr.trim();
    const allCorrections: string[] = [];

    // Paso 1: Limpiar caracteres inválidos
    const cleanResult = cleanInvalidChars(workingDate, referenceDate);
    if (cleanResult.fixed) {
        workingDate = cleanResult.corrected;
        allCorrections.push(...cleanResult.fixes);
    }

    // Paso 2: Corregir separadores dobles
    const separatorResult = fixDoubleSeparators(workingDate, referenceDate);
    if (separatorResult.fixed) {
        workingDate = separatorResult.corrected;
        allCorrections.push(...separatorResult.fixes);
    }

    // Paso 3: Corregir año incompleto
    const yearResult = fixIncompleteYear(workingDate);
    if (yearResult.fixed) {
        workingDate = yearResult.corrected;
        allCorrections.push(...yearResult.fixes);
    }

    // Paso 4: Corregir hora incompleta
    const timeResult = fixIncompleteTime(workingTime);
    if (timeResult.fixed) {
        workingTime = timeResult.corrected;
        allCorrections.push(...timeResult.fixes);
    }

    // Paso 5: Intentar parsear
    const combinedStr = `${workingDate} ${workingTime}`;
    const parsedDate = parseDateTime(combinedStr);

    return {
        fixed: parsedDate !== null && allCorrections.length > 0,
        date: parsedDate,
        corrections: allCorrections
    };
}

export function parseGPSFile(buffer: Buffer, descartes: Record<string, unknown[]>): ParsedFileResult<GPSPoint> {
    if (!buffer || buffer.length === 0) {
        logger.warn('GPS buffer vacío o nulo');
        return {
            sessions: [],
            metadata: {
                totalSessions: 0,
                totalMeasurements: 0,
                fileFormat: 'old',
                vehicleId: '',
                date: '',
                sessionNumbers: []
            },
            warnings: ['Buffer vacío'],
            errors: ['GPS buffer vacío o nulo']
        };
    }

    const content = buffer.toString('utf-8');
    const lines = content.split('\n').map((line) => line.trim());

    if (lines.length < 3) {
        logger.warn('Archivo GPS con muy pocas líneas:', lines.length);
        return {
            sessions: [],
            metadata: {
                totalSessions: 0,
                totalMeasurements: 0,
                fileFormat: 'old',
                vehicleId: '',
                date: '',
                sessionNumbers: []
            },
            warnings: [`Archivo con muy pocas líneas: ${lines.length}`],
            errors: ['Archivo GPS con muy pocas líneas']
        };
    }

    const sessions: ParsedSession<GPSPoint>[] = [];
    const sessionPattern = /^GPS;/;
    const warnings: string[] = [];
    const errors: string[] = [];
    const sessionNumbers: number[] = [];
    let i = 0;
    let sessionCount = 0;
    let vehicleId = '';
    let fileFormat: 'old' | 'new' = 'old';

    // ✅ NUEVO: Detectar si hay línea vacía inicial (formato nuevo)
    if (lines[0] === '') {
        i = 1;
        fileFormat = 'new';
        logger.info('📋 GPS formato nuevo detectado (línea vacía inicial, múltiples sesiones)');
    } else {
        logger.info('📋 GPS formato antiguo detectado');
    }

    // ✅ NUEVO: Procesar múltiples sesiones en el mismo archivo
    while (i < lines.length) {
        // Buscar inicio de sesión
        if (!sessionPattern.test(lines[i])) {
            i++;
            continue;
        }

        const sessionStartLine = i + 1;
        sessionCount++;
        const sessionHeader = lines[i].split(';');
        const fechaHora = sessionHeader[1]?.trim();
        vehicleId = sessionHeader[2] || vehicleId;
        const sessionNumStr = sessionHeader[3]?.match(/Sesión:(\d+)/)?.[1] || sessionCount.toString();
        const sessionNum = parseInt(sessionNumStr);
        const fecha = fechaHora?.includes('-') ? fechaHora.split('-')[0] : fechaHora?.split(' ')[0];

        if (!fechaHora || sessionHeader.length < 4) {
            errors.push(`Línea ${i + 1}: Cabecera de sesión inválida`);
            descartes.GPS?.push({ line: i + 1, reason: 'Cabecera de sesión inválida' });
            i++;
            continue;
        }

        // ✅ NUEVO: Parsear fecha base de la sesión para usar como referencia en correcciones
        let fechaBase: Date | undefined;
        try {
            fechaBase = parseDateTime(fechaHora) ?? undefined;
            if (!fechaBase) {
                // Intentar corregir fecha de la sesión
                const fechaParts = fechaHora.split(' ');
                if (fechaParts.length >= 2) {
                    const fixResult = tryFixTimestamp(fechaParts[0], fechaParts[1]);
                    if (fixResult.date) {
                        fechaBase = fixResult.date;
                    }
                }
            }
        } catch (error) {
            logger.warn(`Error parseando fecha base de sesión ${sessionNum}: ${error}`);
        }

        // ✅ VALIDACIÓN: Números de sesión consecutivos
        if (sessionNumbers.length > 0) {
            const expected = sessionNumbers[sessionNumbers.length - 1] + 1;
            if (sessionNum !== expected) {
                warnings.push(`Sesión ${sessionNum}: Número no consecutivo (esperado ${expected})`);
            }
        }
        sessionNumbers.push(sessionNum);

        logger.info(`📊 Procesando GPS Sesión ${sessionNum}`, {
            vehiculo: vehicleId,
            fecha: fecha,
            lineStart: sessionStartLine
        });

        // Detectar formato de esta sesión
        i++;
        if (i >= lines.length) {
            warnings.push(`Sesión ${sessionNum}: Sin header, saltando`);
            continue;
        }

        const headerLine = lines[i];
        if (!headerLine || headerLine === '') {
            // ✅ VALIDACIÓN: Verificar si hay datos después del header vacío
            let hasData = false;
            for (let check = i + 1; check < Math.min(i + 10, lines.length); check++) {
                if (lines[check] && !sessionPattern.test(lines[check]) && lines[check] !== '') {
                    hasData = true;
                    break;
                }
            }
            if (!hasData) {
                warnings.push(`Sesión ${sessionNum}: Header vacío y sin datos, saltando`);
                i++;
                continue;
            }
        }

        const isNewFormat = headerLine.includes('Timestamp;');
        const delimiter = isNewFormat ? ';' : ',';
        i++; // Avanzar después del header

        const correcciones = {
            coordenadas: 0,
            velocidadesAnómalas: 0,
            velocidadesNormalizadas: 0,
            timestamps: 0
        };

        // Procesar datos de esta sesión
        const sessionData: GPSPoint[] = [];
        let sessionStartTime: Date | null = null;
        let sessionEndTime: Date | null = null;
        let emptyLinesCount = 0;

        while (i < lines.length) {
            const line = lines[i];

            // Si encontramos una nueva sesión, terminar esta
            if (sessionPattern.test(line)) {
                break;
            }

            // ✅ MEJORADO: Manejo de líneas vacías (máximo 3 consecutivas)
            if (!line || line === '') {
                emptyLinesCount++;
                if (emptyLinesCount > 3) {
                    // Demasiadas líneas vacías, probablemente fin de sesión
                    break;
                }
                i++;
                continue;
            }
            emptyLinesCount = 0; // Reset contador

            const parts = line.split(delimiter);

            // ✅ NUEVO: Manejar formato nuevo (punto y coma) y antiguo (coma)
            let fechaLinea: string, hora: string, latitude: string, longitude: string, altitude: string, hdop: string, fix: string, satellites: string, speed: string;

            if (isNewFormat) {
                // Formato nuevo: Timestamp;FechaGPS;HoraGPS;Latitud;Longitud;Altitud;HDOP;Fix;NumSats;Velocidad(km/h)
                // Ejemplo: "20/11/2025 09:20:39;20/11/2025;08:20:39;40.5343755;-3.6175323;666.7;1.11;1;05;0.03;"
                if (parts.length < 10) {
                    // Línea sin datos GPS (solo timestamp)
                    i++;
                    continue;
                }
                const [timestampFull, fechaGPS, horaGPS, lat, lon, alt, hd, fx, sats, spd] = parts;
                fechaLinea = fechaGPS.trim() || timestampFull.split(' ')[0].trim();
                hora = horaGPS.trim() || timestampFull.split(' ')[1]?.trim() || '';
                latitude = lat.trim();
                longitude = lon.trim();
                altitude = alt.trim();
                hdop = hd.trim();
                fix = fx.trim();
                satellites = sats.trim();
                speed = spd.trim();
            } else {
                // Formato antiguo: coma como delimitador
                if (parts.length < 9) {
                    descartes.GPS?.push({
                        line: i + 1,
                        reason: `Campos insuficientes: ${parts.length} de 9`
                    });
                    i++;
                    continue;
                }

                if (parts.length === 10) {
                    const [, fechaStr, horaGPS, lat, lon, alt, hd, fx, sats, spd] = parts;
                    fechaLinea = fechaStr.trim();
                    hora = horaGPS.trim();
                    latitude = lat.trim();
                    longitude = lon.trim();
                    altitude = alt.trim();
                    hdop = hd.trim();
                    fix = fx.trim();
                    satellites = sats.trim();
                    speed = spd.trim();
                } else {
                    [fechaLinea, hora, latitude, longitude, altitude, hdop, fix, satellites, speed] = parts;
                }
            }

            // Limpiar y validar timestamp
            fechaLinea = fechaLinea.trim();
            hora = hora.trim();

            // ✅ NUEVO: Si no hay hora en formato nuevo, usar timestamp completo
            if (!hora && isNewFormat) {
                const timestampParts = parts[0]?.split(' ');
                if (timestampParts && timestampParts.length >= 2) {
                    fechaLinea = timestampParts[0].trim();
                    hora = timestampParts[1].trim();
                }
            }

            // Si aún no hay datos válidos, saltar línea
            if (!fechaLinea || !hora) {
                i++;
                continue;
            }

            // ✅ NUEVO: Corregir timestamps malformados automáticamente
            // Primero intentar parseo directo
            let timestamp = parseDateTime(`${fechaLinea} ${hora}`);

            // Si falla, intentar correcciones automáticas
            if (!timestamp && fechaBase) {
                const fixResult = tryFixTimestamp(fechaLinea, hora, fechaBase);
                if (fixResult.fixed && fixResult.date) {
                    timestamp = fixResult.date;
                    correcciones.timestamps += fixResult.corrections.length;
                    logger.debug(`🔧 Timestamp corregido línea ${i + 1}: "${fechaLinea} ${hora}" → "${fixResult.date.toLocaleString('es-ES')}" [${fixResult.corrections.join(', ')}]`);
                }
            }

            // Corregir timestamps malformados (mismo código de validación que antes)
            if (hora.includes('.')) {
                correcciones.timestamps++;
                const horaParts = hora.split('.');
                if (horaParts.length >= 2) {
                    hora = horaParts[0] + ':' + horaParts[1].padStart(2, '0') + ':00';
                    // Reintentar parsear después de corregir
                    if (!timestamp) {
                        timestamp = parseDateTime(`${fechaLinea} ${hora}`);
                    }
                }
            }

            const horaParts = hora.split(':');
            if (horaParts.length === 3) {
                const [h, m, s] = horaParts.map(Number);
                if (h > 23) {
                    correcciones.timestamps++;
                    hora = `${h % 24}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
                    if (!timestamp) {
                        timestamp = parseDateTime(`${fechaLinea} ${hora}`);
                    }
                }
                if (m > 59) {
                    correcciones.timestamps++;
                    hora = `${h}:${(m % 60).toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
                    if (!timestamp) {
                        timestamp = parseDateTime(`${fechaLinea} ${hora}`);
                    }
                }
                if (s > 59) {
                    correcciones.timestamps++;
                    hora = `${h}:${m.toString().padStart(2, '0')}:${(s % 60).toString().padStart(2, '0')}`;
                    if (!timestamp) {
                        timestamp = parseDateTime(`${fechaLinea} ${hora}`);
                    }
                }
            }

            // Validar coordenadas
            let lat = parseFloat(latitude);
            let lon = parseFloat(longitude);

            // ✅ NUEVO: Intentar corregir longitud sin signo negativo
            if (!isNaN(lat) && !isNaN(lon)) {
                const lonFix = fixMissingNegativeSign(longitude, latitude);
                if (lonFix.fixed) {
                    lon = parseFloat(lonFix.corrected);
                    logger.debug(`🔧 Longitud corregida línea ${i + 1}: "${longitude}" → "${lonFix.corrected}" [${lonFix.fixes.join(', ')}]`);
                }
            }

            if (isNaN(lat) || isNaN(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) {
                if (isNewFormat && (!latitude || latitude === '')) {
                    i++;
                    continue;
                }
                descartes.GPS?.push({
                    line: i + 1,
                    reason: `Coordenadas inválidas: lat=${lat}, lon=${lon}`
                });
                i++;
                continue;
            }

            // ✅ NUEVO: Si todavía no hay timestamp válido después de todas las correcciones, descartar
            if (!timestamp) {
                descartes.GPS?.push({
                    line: i + 1,
                    reason: `Timestamp inválido después de correcciones: "${fechaLinea} ${hora}"`
                });
                i++;
                continue;
            }

            // Validar velocidad
            let speedRaw = (speed || '').trim();
            if (speedRaw.includes(',')) speedRaw = speedRaw.replace(',', '.');
            const speedMatch = speedRaw.match(/-?\d+(\.\d+)?/);
            let speedValue = speedMatch ? parseFloat(speedMatch[0]) : 0;
            if (!isFinite(speedValue)) speedValue = 0;
            if (speedValue < 0) {
                correcciones.velocidadesNormalizadas++;
                speedValue = Math.abs(speedValue);
            }
            if (speedValue > 200) {
                correcciones.velocidadesAnómalas++;
                correcciones.velocidadesNormalizadas++;
                speedValue = Math.min(speedValue, 200);
            }

            // Validar altitud, HDOP, satélites, fix
            const alt = parseFloat(altitude) || 0;
            if (alt > 10000 || alt < -1000) {
                descartes.GPS?.push({ line: i + 1, reason: `Altitud fuera de rango: ${alt}` });
                i++;
                continue;
            }

            const hdopValue = parseFloat(hdop) || 0;
            if (hdopValue > 50) {
                descartes.GPS?.push({ line: i + 1, reason: `HDOP muy alto: ${hdopValue}` });
                i++;
                continue;
            }

            const satCount = parseInt(satellites) || 0;
            if (satCount < 3 || satCount > 20) {
                descartes.GPS?.push({ line: i + 1, reason: `Número de satélites inválido: ${satCount}` });
                i++;
                continue;
            }

            const fixValue = parseInt(fix) || 0;
            if (fixValue !== 1) {
                descartes.GPS?.push({ line: i + 1, reason: `Fix inválido: ${fixValue}` });
                i++;
                continue;
            }

            // Guardar timestamps de inicio y fin
            if (!sessionStartTime || timestamp < sessionStartTime) {
                sessionStartTime = timestamp;
            }
            if (!sessionEndTime || timestamp > sessionEndTime) {
                sessionEndTime = timestamp;
            }

            sessionData.push({
                timestamp,
                latitude: lat,
                longitude: lon,
                altitude: alt,
                speed: speedValue,
                heading: 0,
                satellites: satCount,
                accuracy: hdopValue
            });

            i++;
        }

        // ✅ VALIDACIÓN: Sesión no vacía
        if (sessionData.length === 0) {
            warnings.push(`Sesión ${sessionNum}: Sin datos GPS válidos, saltando`);
            continue;
        }

        // ✅ Crear sesión con metadata
        if (sessionStartTime && sessionEndTime) {
            sessions.push({
                sessionNumber: sessionNum,
                startTime: sessionStartTime,
                endTime: sessionEndTime,
                vehicleId: vehicleId,
                data: sessionData,
                lineStart: sessionStartLine,
                lineEnd: i,
                measurementCount: sessionData.length
            });

            logger.info(`✅ GPS Sesión ${sessionNum} procesada: ${sessionData.length} puntos`);
        }
    }

    const totalMeasurements = sessions.reduce((sum, s) => sum + s.measurementCount, 0);
    const date = sessions.length > 0 ? sessions[0].startTime.toISOString().split('T')[0].replace(/-/g, '') : '';

    logger.info(`GPS procesado: ${totalMeasurements} puntos válidos de ${sessions.length} sesiones`, {
        descartes: descartes.GPS?.length || 0
    });

    return {
        sessions,
        metadata: {
            totalSessions: sessions.length,
            totalMeasurements,
            fileFormat,
            vehicleId,
            date,
            sessionNumbers
        },
        warnings,
        errors
    };
}

export function parseCANFile(buffer: Buffer, descartes: Record<string, unknown[]>): ParsedFileResult<CANData> {
    logger.info('🚗 Parseando CAN');

    if (!buffer || buffer.length === 0) {
        logger.warn('Archivo CAN vacío o buffer nulo');
        return {
            sessions: [],
            metadata: {
                totalSessions: 0,
                totalMeasurements: 0,
                fileFormat: 'old',
                vehicleId: '',
                date: '',
                sessionNumbers: []
            },
            warnings: ['Buffer vacío'],
            errors: ['Archivo CAN vacío o buffer nulo']
        };
    }

    const content = buffer.toString('utf-8');
    const lines = content.split('\n').map((line) => line.trim());

    if (lines.length < 2) {
        logger.warn('Archivo CAN con muy pocas líneas:', lines.length);
        return {
            sessions: [],
            metadata: {
                totalSessions: 0,
                totalMeasurements: 0,
                fileFormat: 'old',
                vehicleId: '',
                date: '',
                sessionNumbers: []
            },
            warnings: [`Archivo con muy pocas líneas: ${lines.length}`],
            errors: ['Archivo CAN con muy pocas líneas']
        };
    }

    const sessions: ParsedSession<CANData>[] = [];
    const warnings: string[] = [];
    const errors: string[] = [];
    let fileFormat: 'old' | 'new' = 'old';
    let vehicleId = '';
    let i = 0;

    // ✅ NUEVO: Detectar si hay línea vacía inicial (formato nuevo)
    if (lines[0] === '') {
        i = 1;
        fileFormat = 'new';
        logger.info('📋 CAN formato nuevo detectado (línea vacía inicial)');
    } else {
        logger.info('📋 CAN formato antiguo detectado');
    }

    // Buscar header real
    let headerIndex = -1;
    let delimiter = ',';

    for (let j = i; j < Math.min(lines.length, i + 20); j++) {
        const line = lines[j];
        if (!line) {
            if (j < i + 3) logger.warn(`CAN línea ${j + 1} vacía, saltando`);
            continue;
        }

        const lineLower = line.toLowerCase();
        if (
            lineLower.includes('fecha-hora') ||
            lineLower.includes('timestamp') ||
            lineLower.includes('engine')
        ) {
            headerIndex = j;
            delimiter = line.includes(',') ? ',' : ';';
            logger.info(`CAN header encontrado en línea ${j + 1} con delimitador: "${delimiter}"`);
            break;
        }
    }

    if (headerIndex === -1) {
        logger.error('No se encontró header CAN válido');
        logger.error('Primeras 5 líneas del archivo CAN:');
        lines.slice(0, 5).forEach((line, idx) => {
            logger.error(`  Línea ${idx + 1}: "${line}"`);
        });
        return {
            sessions: [],
            metadata: {
                totalSessions: 0,
                totalMeasurements: 0,
                fileFormat,
                vehicleId: '',
                date: '',
                sessionNumbers: []
            },
            warnings: ['No se encontró header CAN válido'],
            errors: ['No se encontró header CAN válido']
        };
    }

    const headerLine = lines[headerIndex];
    logger.info(`CAN header encontrado en línea ${headerIndex + 1}: ${headerLine}`);

    const headers = headerLine.split(delimiter).map((h) => h.trim().toLowerCase());
    const sessionData: CANData[] = [];
    let sessionStartTime: Date | null = null;
    let sessionEndTime: Date | null = null;
    const sessionStartLine = headerIndex + 1;

    // Procesar datos
    for (let j = headerIndex + 1; j < lines.length; j++) {
        const line = lines[j];
        if (!line) continue;

        if ((j - headerIndex) % 1000 === 0) {
            logger.info(`CAN procesando línea ${j + 1} / ${lines.length}`);
        }

        const parts = line.split(delimiter).map((p) => p.trim());
        if (parts.length !== headers.length) {
            if (j - headerIndex < 10) {
                descartes.CAN?.push({
                    line: j + 1,
                    reason: `Columnas incorrectas: esperado ${headers.length}, encontrado ${parts.length}`
                });
            }
            continue;
        }

        const rowData: Record<string, string> = {};
        headers.forEach((header, idx) => {
            rowData[header] = parts[idx];
        });

        // Buscar campos obligatorios
        const timestamp = findCANField(rowData, ['fecha-hora', 'timestamp']);
        const engineRpm = findCANField(rowData, ['enginerpm', 'engine_speed', 'rpm', 'engine rpm']);

        if (!timestamp || !engineRpm) {
            if (j - headerIndex < 10) {
                descartes.CAN?.push({
                    line: j + 1,
                    reason: `Faltan campos obligatorios: timestamp=${timestamp ? 'OK' : 'NULL'
                        }, engineRpm=${engineRpm ? 'OK' : 'NULL'}`
                });
            }
            continue;
        }

        try {
            // Validar que el timestamp sea válido
            const parsedTimestamp = parseDateTime(timestamp);
            if (!parsedTimestamp) {
                if (j - headerIndex < 10) {
                    descartes.CAN?.push({
                        line: j + 1,
                        reason: `Timestamp inválido: "${timestamp}"`
                    });
                }
                continue;
            }

            // Guardar timestamps de inicio y fin
            if (!sessionStartTime || parsedTimestamp < sessionStartTime) {
                sessionStartTime = parsedTimestamp;
            }
            if (!sessionEndTime || parsedTimestamp > sessionEndTime) {
                sessionEndTime = parsedTimestamp;
            }

            // Buscar campos opcionales con valores por defecto
            const vehicleSpeedField = findCANField(rowData, [
                'vehiclespeed',
                'vehicle_speed',
                'speed'
            ]);
            const fuelSystemField = findCANField(rowData, ['fuelsystemstatus', 'fuel_consumption']);

            sessionData.push({
                timestamp: timestamp, // Mantener como string para CANData interface
                engineRpm: parseFloat(engineRpm),
                vehicleSpeed: vehicleSpeedField ? parseFloat(vehicleSpeedField) : 0,
                fuelSystemStatus: fuelSystemField ? parseFloat(fuelSystemField) : 0
            });
        } catch (error) {
            if (j - headerIndex < 10) {
                descartes.CAN?.push({
                    line: j + 1,
                    reason: `Error parsing: ${error instanceof Error ? error.message : 'Unknown error'
                        }`
                });
            }
        }
    }

    // ✅ Crear sesión con metadata (CAN normalmente tiene una sola sesión por archivo)
    if (sessionData.length > 0 && sessionStartTime && sessionEndTime) {
        sessions.push({
            sessionNumber: 1,
            startTime: sessionStartTime,
            endTime: sessionEndTime,
            vehicleId: vehicleId,
            data: sessionData,
            lineStart: sessionStartLine,
            lineEnd: lines.length,
            measurementCount: sessionData.length
        });

        logger.info(`✅ CAN Sesión 1 procesada: ${sessionData.length} mediciones`);
    }

    const totalMeasurements = sessions.reduce((sum, s) => sum + s.measurementCount, 0);
    const date = sessions.length > 0 ? sessions[0].startTime.toISOString().split('T')[0].replace(/-/g, '') : '';

    logger.info(
        `CAN parseado: ${totalMeasurements} puntos válidos de ${sessions.length} sesiones, ${descartes.CAN?.length || 0} descartados`
    );

    return {
        sessions,
        metadata: {
            totalSessions: sessions.length,
            totalMeasurements,
            fileFormat,
            vehicleId,
            date,
            sessionNumbers: sessions.map(s => s.sessionNumber)
        },
        warnings,
        errors
    };
}

export function parseStabilityFile(buffer: Buffer, descartes: Record<string, unknown[]>): ParsedFileResult<StabilityData> {
    logger.info('⚖️ Parseando ESTABILIDAD con interpolación de timestamps');

    const content = buffer.toString('utf-8');
    const lines = content.split('\n').map((line) => line.trim());

    if (lines.length < 3) {
        logger.error('Archivo ESTABILIDAD demasiado corto');
        return {
            sessions: [],
            metadata: {
                totalSessions: 0,
                totalMeasurements: 0,
                fileFormat: 'old',
                vehicleId: '',
                date: '',
                sessionNumbers: []
            },
            warnings: ['Archivo demasiado corto'],
            errors: ['Archivo ESTABILIDAD demasiado corto']
        };
    }

    const sessions: ParsedSession<StabilityData>[] = [];
    const timePattern = /^(\d{2}:\d{2}:\d{2}(AM|PM)?)$/;
    const sessionPattern = /^ESTABILIDAD;/;
    const warnings: string[] = [];
    const errors: string[] = [];
    const sessionNumbers: number[] = [];

    let i = 0;
    let sessionCount = 0;
    let vehicleId = '';
    let fileFormat: 'old' | 'new' = 'old';

    // ✅ NUEVO: Detectar si hay línea vacía inicial (formato nuevo)
    if (lines[0] === '') {
        i = 1;
        fileFormat = 'new';
        logger.info('📋 Formato nuevo detectado (línea vacía inicial, múltiples sesiones)');
    } else {
        logger.info('📋 Formato antiguo detectado');
    }

    // ✅ NUEVO: Procesar múltiples sesiones en el mismo archivo
    while (i < lines.length) {
        // Buscar inicio de sesión
        if (!sessionPattern.test(lines[i])) {
            i++;
            continue;
        }

        const sessionStartLine = i + 1;
        sessionCount++;
        const sessionHeader = lines[i].split(';');
        const fechaBaseStr = sessionHeader[1]?.trim();
        const sessionNumStr = sessionHeader[3]?.match(/Sesión:(\d+)/)?.[1] || sessionCount.toString();
        const sessionNum = parseInt(sessionNumStr);
        vehicleId = sessionHeader[2] || vehicleId;

        if (!fechaBaseStr) {
            errors.push(`Línea ${i + 1}: Cabecera de sesión inválida`);
            descartes.ESTABILIDAD?.push({ line: i + 1, reason: 'Cabecera de sesión inválida' });
            i++;
            continue;
        }

        // ✅ VALIDACIÓN: Números de sesión consecutivos
        if (sessionNumbers.length > 0) {
            const expected = sessionNumbers[sessionNumbers.length - 1] + 1;
            if (sessionNum !== expected) {
                warnings.push(`Sesión ${sessionNum}: Número no consecutivo (esperado ${expected})`);
            }
        }
        sessionNumbers.push(sessionNum);

        logger.info(`📊 Procesando ESTABILIDAD Sesión ${sessionNum}`, {
            fecha: fechaBaseStr,
            vehiculo: vehicleId,
            lineStart: sessionStartLine
        });

        // Parsear fecha base
        let fechaBase: Date;
        try {
            fechaBase = parseDateTime(fechaBaseStr) || new Date();
            const now = new Date();
            const oneYearAgo = new Date(now.getFullYear() - 1, now.getMonth(), now.getDate());
            const oneYearFromNow = new Date(now.getFullYear() + 1, now.getMonth(), now.getDate());

            if (fechaBase < oneYearAgo || fechaBase > oneYearFromNow) {
                warnings.push(`Sesión ${sessionNum}: Fecha fuera de rango`);
                logger.warn(`⚠️ Fecha fuera de rango: ${fechaBase.toISOString()}, usando fecha actual`);
                fechaBase = new Date();
            }
        } catch (error) {
            errors.push(`Sesión ${sessionNum}: Error parseando fecha base - ${error}`);
            logger.error(`Error parseando fecha base sesión ${sessionNum}: ${error}`);
            i++;
            continue;
        }

        // Leer header de esta sesión
        i++;
        if (i >= lines.length || lines[i] === '') {
            // ✅ VALIDACIÓN: Sesión vacía detectada
            warnings.push(`Sesión ${sessionNum}: Header vacío o faltante`);
            // Verificar si hay datos en las siguientes líneas
            let hasData = false;
            for (let check = i + 1; check < Math.min(i + 10, lines.length); check++) {
                if (lines[check] && !sessionPattern.test(lines[check]) && lines[check] !== '' && !timePattern.test(lines[check])) {
                    hasData = true;
                    break;
                }
            }
            if (!hasData) {
                warnings.push(`Sesión ${sessionNum}: Sin datos, saltando`);
                i++;
                continue;
            }
        }

        const header = lines[i].split(';').map((h) => h.trim());
        i++; // Avanzar después del header

        // Procesar datos de esta sesión
        const sessionData: StabilityData[] = [];
        const marcasTiempo = [fechaBase];
        const bloques: Record<string, string>[][] = [];
        let bloqueActual: Record<string, string>[] = [];
        let emptyLinesCount = 0;

        while (i < lines.length) {
            const line = lines[i];

            // Si encontramos una nueva sesión, terminar esta
            if (sessionPattern.test(line)) {
                break;
            }

            // ✅ MEJORADO: Manejo de líneas vacías (máximo 3 consecutivas)
            if (!line || line === '') {
                emptyLinesCount++;
                if (emptyLinesCount > 3) {
                    // Demasiadas líneas vacías, probablemente fin de sesión
                    break;
                }
                i++;
                continue;
            }
            emptyLinesCount = 0; // Reset contador

            // Si es marca de tiempo
            if (timePattern.test(line)) {
                if (bloqueActual.length > 0) {
                    bloques.push(bloqueActual);
                    bloqueActual = [];
                }

                try {
                    const timestamp = parseDateTime(`${fechaBaseStr.split(' ')[0]} ${line}`);
                    if (timestamp) {
                        marcasTiempo.push(timestamp);
                    }
                } catch (error) {
                    logger.warn(`Error parseando marca de tiempo: ${line}`);
                }
            } else {
                // Línea de datos
                const parts = line.split(';').map((p) => p.trim());
                if (
                    parts.length === header.length ||
                    (parts.length === header.length + 1 && parts[parts.length - 1] === '')
                ) {
                    if (parts.length === header.length + 1) parts.pop();

                    const rowData: Record<string, string> = {};
                    header.forEach((h, idx) => {
                        rowData[h] = parts[idx];
                    });

                    bloqueActual.push(rowData);
                } else {
                    descartes.ESTABILIDAD?.push({ line: i + 1, reason: 'Columnas incorrectas' });
                }
            }

            i++;
        }

        // Agregar último bloque
        if (bloqueActual.length > 0) {
            bloques.push(bloqueActual);
        }

        // ✅ VALIDACIÓN: Sesión no vacía
        const totalDataPoints = bloques.reduce((sum, b) => sum + b.length, 0);
        if (totalDataPoints === 0) {
            warnings.push(`Sesión ${sessionNum}: Sin datos, saltando`);
            continue;
        }

        // Interpolar timestamps para esta sesión
        let sessionStartTime = fechaBase;
        let sessionEndTime = fechaBase;

        for (let j = 0; j < bloques.length; j++) {
            const bloque = bloques[j];
            if (bloque.length === 0) continue;

            const tStart = marcasTiempo[j];
            const tEnd =
                j + 1 < marcasTiempo.length
                    ? marcasTiempo[j + 1]
                    : new Date(tStart.getTime() + 1000 * bloque.length);

            if (j === 0) sessionStartTime = tStart;
            if (j === bloques.length - 1) sessionEndTime = tEnd;

            const totalMs = tEnd.getTime() - tStart.getTime();
            const stepMs = bloque.length > 1 ? totalMs / bloque.length : 0;

            bloque.forEach((row, k) => {
                const timestamp = new Date(tStart.getTime() + stepMs * (k + 0.5));

                try {
                    const siRaw = parseFloat(row.si || '0');
                    const siNormalizado = Math.max(0, Math.min(1, siRaw));

                    sessionData.push({
                        timestamp: timestamp.toISOString(),
                        ax: parseFloat(row.ax || '0'),
                        ay: parseFloat(row.ay || '0'),
                        az: parseFloat(row.az || '0'),
                        gx: parseFloat(row.gx || '0'),
                        gy: parseFloat(row.gy || '0'),
                        gz: parseFloat(row.gz || '0'),
                        si: siNormalizado,
                        accmag: parseFloat(row.accmag || '0')
                    });
                } catch (error) {
                    descartes.ESTABILIDAD?.push({ line: -1, reason: `Error processing: ${error}` });
                }
            });
        }

        // ✅ Crear sesión con metadata
        sessions.push({
            sessionNumber: sessionNum,
            startTime: sessionStartTime,
            endTime: sessionEndTime,
            vehicleId: vehicleId,
            data: sessionData,
            lineStart: sessionStartLine,
            lineEnd: i,
            measurementCount: sessionData.length
        });

        logger.info(`✅ Sesión ${sessionNum} procesada: ${sessionData.length} mediciones`);
    }

    const totalMeasurements = sessions.reduce((sum, s) => sum + s.measurementCount, 0);
    const date = sessions.length > 0 ? sessions[0].startTime.toISOString().split('T')[0].replace(/-/g, '') : '';

    logger.info(
        `ESTABILIDAD parseado: ${totalMeasurements} puntos válidos de ${sessions.length} sesiones, ${descartes.ESTABILIDAD?.length || 0
        } descartados`
    );

    return {
        sessions,
        metadata: {
            totalSessions: sessions.length,
            totalMeasurements,
            fileFormat,
            vehicleId,
            date,
            sessionNumbers
        },
        warnings,
        errors
    };
}

export function parseRotativoFile(buffer: Buffer, descartes: Record<string, unknown[]>): ParsedFileResult<RotativoData> {
    logger.info('🔄 Parseando ROTATIVO');

    const content = buffer.toString('utf-8');
    const lines = content.split('\n').map((line) => line.trim());

    if (lines.length < 2) {
        logger.error('Archivo ROTATIVO demasiado corto');
        return {
            sessions: [],
            metadata: {
                totalSessions: 0,
                totalMeasurements: 0,
                fileFormat: 'old',
                vehicleId: '',
                date: '',
                sessionNumbers: []
            },
            warnings: ['Archivo demasiado corto'],
            errors: ['Archivo ROTATIVO demasiado corto']
        };
    }

    const sessions: ParsedSession<RotativoData>[] = [];
    const sessionPattern = /^ROTATIVO;/;
    const warnings: string[] = [];
    const errors: string[] = [];
    const sessionNumbers: number[] = [];
    let i = 0;
    let sessionCount = 0;
    let vehicleId = '';
    let fileFormat: 'old' | 'new' = 'old';

    // ✅ NUEVO: Detectar si hay línea vacía inicial (formato nuevo)
    if (lines[0] === '') {
        i = 1;
        fileFormat = 'new';
        logger.info('📋 ROTATIVO formato nuevo detectado (línea vacía inicial)');
    } else {
        logger.info('📋 ROTATIVO formato antiguo detectado');
    }

    // ✅ NUEVO: Procesar múltiples sesiones (formato antiguo puede tener múltiples)
    while (i < lines.length) {
        // Buscar inicio de sesión
        if (!sessionPattern.test(lines[i])) {
            i++;
            continue;
        }

        const sessionStartLine = i + 1;
        sessionCount++;
        const sessionHeader = lines[i].split(';');
        const fechaHora = sessionHeader[1]?.trim();
        vehicleId = sessionHeader[2] || vehicleId;
        const sessionNumStr = sessionHeader[3]?.match(/Sesión:(\d+)/)?.[1] || sessionCount.toString();
        const sessionNum = parseInt(sessionNumStr);

        if (!fechaHora || sessionHeader.length < 4) {
            errors.push(`Línea ${i + 1}: Cabecera de sesión inválida`);
            descartes.ROTATIVO?.push({ line: i + 1, reason: 'Cabecera de sesión inválida' });
            i++;
            continue;
        }

        // ✅ VALIDACIÓN: Números de sesión consecutivos
        if (sessionNumbers.length > 0) {
            const expected = sessionNumbers[sessionNumbers.length - 1] + 1;
            if (sessionNum !== expected) {
                warnings.push(`Sesión ${sessionNum}: Número no consecutivo (esperado ${expected})`);
            }
        }
        sessionNumbers.push(sessionNum);

        logger.info(`📊 Procesando ROTATIVO Sesión ${sessionNum}`, {
            fecha: fechaHora,
            vehiculo: vehicleId,
            lineStart: sessionStartLine
        });

        // Leer header de esta sesión
        i++;
        if (i >= lines.length || lines[i] === '') {
            // ✅ VALIDACIÓN: Verificar si hay datos después del header vacío
            let hasData = false;
            for (let check = i + 1; check < Math.min(i + 10, lines.length); check++) {
                if (lines[check] && !sessionPattern.test(lines[check]) && lines[check] !== '') {
                    hasData = true;
                    break;
                }
            }
            if (!hasData) {
                warnings.push(`Sesión ${sessionNum}: Header vacío y sin datos, saltando`);
                i++;
                continue;
            }
        }

        const headerLine = lines[i];
        const delimiter = headerLine.includes(',') ? ',' : ';';
        i++; // Avanzar después del header

        // Procesar datos de esta sesión
        const sessionData: RotativoData[] = [];
        let sessionStartTime: Date | null = null;
        let sessionEndTime: Date | null = null;
        let emptyLinesCount = 0;

        while (i < lines.length) {
            const line = lines[i];

            // Si encontramos una nueva sesión, terminar esta
            if (sessionPattern.test(line)) {
                break;
            }

            // ✅ MEJORADO: Manejo de líneas vacías (máximo 3 consecutivas)
            if (!line || line === '') {
                emptyLinesCount++;
                if (emptyLinesCount > 3) {
                    break;
                }
                i++;
                continue;
            }
            emptyLinesCount = 0;

            const parts = line.split(delimiter).map((p) => p.trim());
            if (parts.length < 2) {
                descartes.ROTATIVO?.push({ line: i + 1, reason: 'Columnas insuficientes' });
                i++;
                continue;
            }

            try {
                const timestampStr = parts[0];
                const state = parseInt(parts[1]);

                if (isNaN(state)) {
                    descartes.ROTATIVO?.push({ line: i + 1, reason: `Estado inválido: ${parts[1]}` });
                    i++;
                    continue;
                }

                // Parsear timestamp
                const timestamp = parseDateTime(timestampStr);
                if (timestamp) {
                    if (!sessionStartTime || timestamp < sessionStartTime) {
                        sessionStartTime = timestamp;
                    }
                    if (!sessionEndTime || timestamp > sessionEndTime) {
                        sessionEndTime = timestamp;
                    }
                }

                sessionData.push({
                    timestamp: timestampStr,
                    state: state
                });
            } catch (error) {
                descartes.ROTATIVO?.push({ line: i + 1, reason: `Error parsing: ${error}` });
            }

            i++;
        }

        // ✅ VALIDACIÓN: Sesión no vacía
        if (sessionData.length === 0) {
            warnings.push(`Sesión ${sessionNum}: Sin datos, saltando`);
            continue;
        }

        // ✅ Crear sesión con metadata
        if (sessionStartTime && sessionEndTime) {
            sessions.push({
                sessionNumber: sessionNum,
                startTime: sessionStartTime,
                endTime: sessionEndTime,
                vehicleId: vehicleId,
                data: sessionData,
                lineStart: sessionStartLine,
                lineEnd: i,
                measurementCount: sessionData.length
            });

            logger.info(`✅ ROTATIVO Sesión ${sessionNum} procesada: ${sessionData.length} mediciones`);
        }
    }

    const totalMeasurements = sessions.reduce((sum, s) => sum + s.measurementCount, 0);
    const date = sessions.length > 0 ? sessions[0].startTime.toISOString().split('T')[0].replace(/-/g, '') : '';

    logger.info(
        `ROTATIVO parseado: ${totalMeasurements} puntos válidos de ${sessions.length} sesiones, ${descartes.ROTATIVO?.length || 0
        } descartados`
    );

    return {
        sessions,
        metadata: {
            totalSessions: sessions.length,
            totalMeasurements,
            fileFormat,
            vehicleId,
            date,
            sessionNumbers
        },
        warnings,
        errors
    };
}

// Función de traducción CAN (placeholder)
export function translateCANIfNeeded(buffer: Buffer): Buffer {
    // Ya está traducido según el usuario
    return buffer;
}

// Función para sincronizar timestamps entre GPS y Estabilidad
export function synchronizeTimestamps(
    gpsData: GPSPoint[],
    stabilityData: StabilityData[]
): { gpsData: GPSPoint[]; stabilityData: StabilityData[] } {
    if (gpsData.length === 0 || stabilityData.length === 0) {
        return { gpsData, stabilityData };
    }

    const gpsStart = gpsData[0].timestamp;
    const stabilityStart = new Date(stabilityData[0].timestamp);

    const timeDiff = Math.abs(gpsStart.getTime() - stabilityStart.getTime()) / 1000 / 60; // diferencia en minutos

    logger.info(
        `🔍 Sincronización temporal: GPS inicio ${gpsStart.toISOString()}, Estabilidad inicio ${stabilityStart.toISOString()}, diferencia: ${timeDiff.toFixed(
            1
        )} minutos`
    );

    // Si la diferencia es mayor a 5 minutos, ajustar
    if (timeDiff > 5) {
        const adjustmentMs = stabilityStart.getTime() - gpsStart.getTime();

        logger.info(
            `⏰ Aplicando ajuste temporal de ${(adjustmentMs / 1000 / 60).toFixed(1)} minutos`
        );

        // Ajustar timestamps de estabilidad para que coincidan con GPS
        const adjustedStabilityData = stabilityData.map((data) => ({
            ...data,
            timestamp: new Date(new Date(data.timestamp).getTime() - adjustmentMs).toISOString()
        }));

        logger.info(
            `✅ Sincronización temporal aplicada. Nuevo inicio estabilidad: ${new Date(
                adjustedStabilityData[0].timestamp
            ).toISOString()}`
        );

        return { gpsData, stabilityData: adjustedStabilityData };
    }

    return { gpsData, stabilityData };
}

// ✅ COMPATIBILIDAD: Funciones legacy que devuelven arrays planos (para scripts y código legacy)
// Estas funciones mantienen la interfaz antigua pero usan la nueva estructura internamente
export function parseStabilityFileLegacy(buffer: Buffer, descartes: Record<string, unknown[]>): StabilityData[] {
    const result = parseStabilityFile(buffer, descartes);
    // Aplanar todas las sesiones en un solo array
    return result.sessions.flatMap(s => s.data);
}

export function parseGPSFileLegacy(buffer: Buffer, descartes: Record<string, unknown[]>): GPSPoint[] {
    const result = parseGPSFile(buffer, descartes);
    return result.sessions.flatMap(s => s.data);
}

export function parseRotativoFileLegacy(buffer: Buffer, descartes: Record<string, unknown[]>): RotativoData[] {
    const result = parseRotativoFile(buffer, descartes);
    return result.sessions.flatMap(s => s.data);
}

export function parseCANFileLegacy(buffer: Buffer, descartes: Record<string, unknown[]>): CANData[] {
    const result = parseCANFile(buffer, descartes);
    return result.sessions.flatMap(s => s.data);
}

// ✅ NUEVO: Validación de consistencia entre tipos de archivo
export interface SessionConsistencyResult {
    valid: boolean;
    errors: string[];
    warnings: string[];
    details: {
        estSessions: number;
        gpsSessions: number;
        rotSessions: number;
        sessionNumbers: {
            est: number[];
            gps: number[];
            rot: number[];
        };
        mismatches: Array<{
            sessionNumber: number;
            types: string[];
            reason: string;
        }>;
    };
}

export function validateSessionConsistency(
    estResult: ParsedFileResult<StabilityData>,
    gpsResult: ParsedFileResult<GPSPoint>,
    rotResult: ParsedFileResult<RotativoData>
): SessionConsistencyResult {
    const errors: string[] = [];
    const warnings: string[] = [];
    const mismatches: Array<{ sessionNumber: number; types: string[]; reason: string }> = [];

    const estCount = estResult.sessions.length;
    const gpsCount = gpsResult.sessions.length;
    const rotCount = rotResult.sessions.length;

    // Validar que todos tengan el mismo número de sesiones
    if (estCount !== gpsCount || estCount !== rotCount) {
        errors.push(`Inconsistencia en número de sesiones: EST=${estCount}, GPS=${gpsCount}, ROT=${rotCount}`);
    }

    // Validar que los números de sesión coincidan
    const estNumbers = estResult.metadata.sessionNumbers;
    const gpsNumbers = gpsResult.metadata.sessionNumbers;
    const rotNumbers = rotResult.metadata.sessionNumbers;

    const maxSessions = Math.max(estCount, gpsCount, rotCount);
    for (let i = 0; i < maxSessions; i++) {
        const estNum = estNumbers[i];
        const gpsNum = gpsNumbers[i];
        const rotNum = rotNumbers[i];

        const missing: string[] = [];
        if (!estNum) missing.push('ESTABILIDAD');
        if (!gpsNum) missing.push('GPS');
        if (!rotNum) missing.push('ROTATIVO');

        if (missing.length > 0) {
            mismatches.push({
                sessionNumber: i + 1,
                types: missing,
                reason: `Falta sesión ${i + 1} en: ${missing.join(', ')}`
            });
            warnings.push(`Sesión ${i + 1}: Falta en ${missing.join(', ')}`);
        } else if (estNum !== gpsNum || estNum !== rotNum) {
            mismatches.push({
                sessionNumber: i + 1,
                types: ['ESTABILIDAD', 'GPS', 'ROTATIVO'],
                reason: `Números de sesión no coinciden: EST=${estNum}, GPS=${gpsNum}, ROT=${rotNum}`
            });
            errors.push(`Sesión ${i + 1}: Números no coinciden (EST=${estNum}, GPS=${gpsNum}, ROT=${rotNum})`);
        }
    }

    // Validar que los vehículos coincidan
    if (estResult.metadata.vehicleId && gpsResult.metadata.vehicleId && rotResult.metadata.vehicleId) {
        if (estResult.metadata.vehicleId !== gpsResult.metadata.vehicleId ||
            estResult.metadata.vehicleId !== rotResult.metadata.vehicleId) {
            errors.push(`Vehículos no coinciden: EST=${estResult.metadata.vehicleId}, GPS=${gpsResult.metadata.vehicleId}, ROT=${rotResult.metadata.vehicleId}`);
        }
    }

    // Validar que las fechas coincidan
    if (estResult.metadata.date && gpsResult.metadata.date && rotResult.metadata.date) {
        if (estResult.metadata.date !== gpsResult.metadata.date ||
            estResult.metadata.date !== rotResult.metadata.date) {
            warnings.push(`Fechas no coinciden: EST=${estResult.metadata.date}, GPS=${gpsResult.metadata.date}, ROT=${rotResult.metadata.date}`);
        }
    }

    return {
        valid: errors.length === 0,
        errors,
        warnings,
        details: {
            estSessions: estCount,
            gpsSessions: gpsCount,
            rotSessions: rotCount,
            sessionNumbers: {
                est: estNumbers,
                gps: gpsNumbers,
                rot: rotNumbers
            },
            mismatches
        }
    };
}
