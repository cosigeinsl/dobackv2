import { createLogger } from '../../utils/logger';

const logger = createLogger('RobustRotativoParser');

// ✅ Funciones de corrección automática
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
    if (dateStr.match(/[^0-9\/\s-]/)) {
        corrected = dateStr.replace(/[^0-9\/\s-]/g, '');
        fixes.push('Caracteres inválidos eliminados');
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
    // Intentar parsear
    const combinedStr = `${workingDate} ${workingTime}`;
    // ✅ CORRECCIÓN: Aceptar días/meses con 1 o 2 dígitos (ej: "14/11/2025" o "1/11/2025")
    const match = combinedStr.match(/(\d{1,2})\/(\d{1,2})\/(\d{4}) (\d{1,2}):(\d{2}):(\d{2})/);
    if (match) {
        const [, day, month, year, hour, minute, second] = match;
        const parsedDate = new Date(parseInt(year), parseInt(month) - 1, parseInt(day), parseInt(hour), parseInt(minute), parseInt(second));
        return { fixed: parsedDate !== null && allCorrections.length > 0, date: parsedDate, corrections: allCorrections };
    }
    return { fixed: false, date: null, corrections: allCorrections };
}

export interface RotativoMeasurement {
    timestamp: Date;
    state: string; // '0' o '1'
    key?: number; // Clave operacional: 0=Taller, 1=Parque, 2=Emergencia, 3=Incendio, 5=Regreso
}

export interface RotativoParsingResult {
    mediciones: RotativoMeasurement[];
    problemas: Array<{ tipo: string; linea: number; descripcion: string }>;
    estadisticas: {
        total: number;
        validas: number;
        timestampsInvalidos: number;
        estadosInvalidos: number;
        porcentajeValido: number;
    };
}

/**
 * Parser robusto de archivos ROTATIVO
 * Formato: DD/MM/YYYY-HH:MM:SS;Estado
 * Estado: 0 = OFF, 1 = ON
 */
export function parseRotativoRobust(buffer: Buffer, fechaSesion?: Date): RotativoParsingResult {
    const contenido = buffer.toString('utf-8');
    const lineas = contenido.split('\n');

    const mediciones: RotativoMeasurement[] = [];
    const problemas: Array<{ tipo: string; linea: number; descripcion: string }> = [];

    let contadores = {
        total: 0,
        validas: 0,
        timestampsInvalidos: 0,
        estadosInvalidos: 0
    };

    // ✅ DETECTAR FORMATO: nuevo (espacio) vs antiguo (guion)
    let fileFormat: 'new' | 'old' = 'old';
    let startIndex = 0;
    
    // Si primera línea está vacía, es formato nuevo
    if (lineas[0]?.trim() === '') {
        fileFormat = 'new';
        startIndex = 1;
        logger.info('📋 ROTATIVO formato nuevo detectado (línea vacía inicial, timestamp con espacio)');
    } else {
        // ✅ MEJORA: Verificar formato de timestamp en primera línea de datos
        // Analizar el timestamp específico (primera columna) en lugar de la línea completa
        for (let i = 0; i < Math.min(10, lineas.length); i++) {
            const linea = lineas[i]?.trim();
            if (linea && !linea.startsWith('ROTATIVO;') && !linea.startsWith('Fecha-Hora') && !linea.startsWith('Timestamp')) {
                if (linea.includes(';')) {
                    const partes = linea.split(';');
                    const timestampStr = partes[0]?.trim() || '';
                    
                    // ✅ DETECCIÓN PRECISA: Analizar el timestamp específico
                    // Formato nuevo: tiene espacio entre fecha y hora (DD/MM/YYYY HH:MM:SS)
                    const formatoNuevoMatch = timestampStr.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})\s+(\d{1,2}):(\d{2}):(\d{2})/);
                    // Formato antiguo: tiene guion entre fecha y hora (DD/MM/YYYY-HH:MM:SS)
                    const formatoAntiguoMatch = timestampStr.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})-(\d{1,2}):(\d{2}):(\d{2})/);
                    
                    if (formatoNuevoMatch && !formatoAntiguoMatch) {
                        fileFormat = 'new';
                        logger.info('📋 ROTATIVO formato nuevo detectado (timestamp con espacio)');
                        break;
                    } else if (formatoAntiguoMatch && !formatoNuevoMatch) {
                        fileFormat = 'old';
                        logger.info('📋 ROTATIVO formato antiguo detectado (timestamp con guion)');
                        break;
                    } else if (formatoNuevoMatch && formatoAntiguoMatch) {
                        // Ambos coinciden (raro, pero posible): priorizar formato nuevo
                        fileFormat = 'new';
                        logger.info('📋 ROTATIVO formato nuevo detectado (ambos formatos posibles, priorizando nuevo)');
                        break;
                    }
                }
            }
        }
    }

    // Detectar fecha de sesión desde cabecera
    let fechaSesionDetectada: Date | null = fechaSesion || null;

    for (let i = startIndex; i < lineas.length; i++) {
        const linea = lineas[i].trim();

        // Saltar líneas vacías
        if (!linea) continue;

        // Detectar cabecera y extraer fecha de sesión
        if (linea.startsWith('ROTATIVO;')) {
            const match = linea.match(/(\d{2})\/(\d{2})\/(\d{4})/);
            if (match && !fechaSesionDetectada) {
                const [_, dia, mes, año] = match;
                fechaSesionDetectada = new Date(parseInt(año), parseInt(mes) - 1, parseInt(dia));
                logger.info(`Fecha de sesión detectada: ${fechaSesionDetectada.toISOString()}`);
            }
            continue;
        }

        // Saltar cabecera de columnas
        if (linea.startsWith('Fecha-Hora;') || linea.startsWith('Timestamp;')) {
            continue;
        }

        // Parsear línea de datos
        if (linea.includes(';')) {
            contadores.total++;

            const partes = linea.split(';');

            if (partes.length < 2) {
                problemas.push({
                    tipo: 'FORMATO_INVALIDO',
                    linea: i + 1,
                    descripcion: `Esperadas al menos 2 columnas, encontradas ${partes.length}`
                });
                continue;
            }

            try {
                // ✅ PARSEAR TIMESTAMP SEGÚN FORMATO
                const timestampStr = partes[0].trim();
                let timestamp: Date | null = null;
                
                // ✅ CORRECCIÓN: Intentar ambos formatos automáticamente si la detección global falla
                // Primero intentar el formato detectado, luego el alternativo si falla
                const formatosAProbar: Array<'new' | 'old'> = fileFormat === 'new' ? ['new', 'old'] : ['old', 'new'];
                
                for (const formato of formatosAProbar) {
                    if (timestamp) break; // Si ya se parseó, salir
                    
                    if (formato === 'new') {
                        // Formato nuevo: DD/MM/YYYY HH:MM:SS
                        // ✅ CORRECCIÓN: Aceptar días/meses/horas con 1 o 2 dígitos (ej: "14/11/2025 17:34:06" o "1/11/2025 7:34:06")
                        const match = timestampStr.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})\s+(\d{1,2}):(\d{2}):(\d{2})/);
                        if (match) {
                            const [, dia, mes, año, h, m, s] = match;
                            timestamp = new Date(parseInt(año), parseInt(mes) - 1, parseInt(dia), parseInt(h), parseInt(m), parseInt(s));
                            if (formato !== fileFormat) {
                                logger.debug(`🔧 Timestamp parseado con formato alternativo (nuevo) en línea ${i + 1}: "${timestampStr}"`);
                            }
                            break;
                        } else {
                            // Intentar corregir
                            const parts = timestampStr.split(' ');
                            if (parts.length >= 2) {
                                const fixResult = tryFixTimestamp(parts[0], parts[1], fechaSesionDetectada || undefined);
                                if (fixResult.date) {
                                    timestamp = fixResult.date;
                                    if (fixResult.corrections.length > 0) {
                                        logger.debug(`🔧 Timestamp corregido línea ${i + 1}: "${timestampStr}" → "${parts[0]} ${parts[1]}" [${fixResult.corrections.join(', ')}]`);
                                    }
                                    break;
                                }
                            }
                        }
                    } else {
                        // Formato antiguo: DD/MM/YYYY-HH:MM:SS
                        // ✅ CORRECCIÓN: Aceptar días/meses/horas con 1 o 2 dígitos (ej: "14/11/2025-17:34:06" o "1/11/2025-7:34:06")
                        const match = timestampStr.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})-(\d{1,2}):(\d{2}):(\d{2})/);
                        if (match) {
                            const [, dia, mes, año, h, m, s] = match;
                            timestamp = new Date(parseInt(año), parseInt(mes) - 1, parseInt(dia), parseInt(h), parseInt(m), parseInt(s));
                            if (formato !== fileFormat) {
                                logger.debug(`🔧 Timestamp parseado con formato alternativo (antiguo) en línea ${i + 1}: "${timestampStr}"`);
                            }
                            break;
                        } else {
                            // Intentar corregir (reemplazar guion por espacio y corregir)
                            const parts = timestampStr.split('-');
                            if (parts.length >= 2) {
                                const fixResult = tryFixTimestamp(parts[0], parts[1], fechaSesionDetectada || undefined);
                                if (fixResult.date) {
                                    timestamp = fixResult.date;
                                    if (fixResult.corrections.length > 0) {
                                        logger.debug(`🔧 Timestamp corregido línea ${i + 1}: "${timestampStr}" → "${parts[0]} ${parts[1]}" [${fixResult.corrections.join(', ')}]`);
                                    }
                                    break;
                                }
                            }
                        }
                    }
                }

                if (!timestamp) {
                    contadores.timestampsInvalidos++;
                    logger.warn(`⚠️ No se pudo parsear timestamp: "${timestampStr}"`);
                    problemas.push({
                        tipo: 'TIMESTAMP_INVALIDO',
                        linea: i + 1,
                        descripcion: `Timestamp inválido: ${timestampStr}`
                    });
                    continue;
                }

                // Validar estado
                const state = partes[1].trim();

                if (state !== '0' && state !== '1') {
                    contadores.estadosInvalidos++;
                    problemas.push({
                        tipo: 'ESTADO_INVALIDO',
                        linea: i + 1,
                        descripcion: `Estado debe ser 0 o 1, recibido: ${state}`
                    });
                    continue;
                }

                // Extraer clave operacional si existe (columna 3)
                let key: number | undefined = undefined;
                if (partes.length >= 3) {
                    const keyStr = partes[2].trim();
                    const keyNum = parseInt(keyStr);

                    // Validar que sea una clave válida (0,1,2,3,5)
                    if ([0, 1, 2, 3, 5].includes(keyNum)) {
                        key = keyNum;
                    } else if (keyStr && keyStr !== '') {
                        logger.warn(`Clave inválida en línea ${i + 1}: ${keyStr} (esperado: 0,1,2,3,5)`);
                    }
                }

                // Medición válida
                mediciones.push({
                    timestamp,
                    state,
                    key
                });

                contadores.validas++;

            } catch (error: unknown) {
                problemas.push({
                    tipo: 'ERROR_PARSEADO',
                    linea: i + 1,
                    descripcion: `Error al parsear: ${error instanceof Error ? error.message : String(error)}`
                });
            }
        }
    }

    // ✅ Asegurar que el porcentaje nunca supere 100%
    const porcentajeValido = contadores.total > 0
        ? Math.min(100, Math.max(0, (contadores.validas / contadores.total) * 100))
        : 0;

    logger.info('ROTATIVO parseado', {
        total: contadores.total,
        validas: contadores.validas,
        porcentajeValido: porcentajeValido.toFixed(2)
    });

    return {
        mediciones,
        problemas,
        estadisticas: {
            ...contadores,
            porcentajeValido
        }
    };
}

/**
 * Detecta sesiones múltiples en un archivo ROTATIVO
 */
export function detectarSesionesRotativo(buffer: Buffer): Array<{ numeroSesion: number; fecha: string; inicio: number; fin: number }> {
    const contenido = buffer.toString('utf-8');
    const lineas = contenido.split('\n');

    const sesiones: Array<{ numeroSesion: number; fecha: string; inicio: number; fin: number }> = [];

    for (let i = 0; i < lineas.length; i++) {
        const linea = lineas[i].trim();

        // Detectar cabecera de sesión: ROTATIVO;DD/MM/YYYY-HH:MM:SS;DOBACK###;Sesión:N
        const match = linea.match(/^ROTATIVO;(\d{2}\/\d{2}\/\d{4})-\d{2}:\d{2}:\d{2};DOBACK\d+;Sesión:(\d+)/);

        if (match) {
            // Cerrar sesión anterior
            if (sesiones.length > 0) {
                sesiones[sesiones.length - 1].fin = i - 1;
            }

            // Nueva sesión
            sesiones.push({
                numeroSesion: parseInt(match[2]),
                fecha: match[1],
                inicio: i,
                fin: lineas.length - 1
            });
        }
    }

    logger.info(`Detectadas ${sesiones.length} sesiones en archivo ROTATIVO`);

    return sesiones;
}

/**
 * Crea un mapa de estados de rotativo por timestamp para correlación rápida
 */
export function crearMapaRotativo(mediciones: RotativoMeasurement[]): Map<number, string> {
    const mapa = new Map<number, string>();

    mediciones.forEach(m => {
        mapa.set(m.timestamp.getTime(), m.state);
    });

    return mapa;
}

/**
 * Encuentra el estado de rotativo más cercano a un timestamp dado
 * Busca en una ventana de ±maxDiffMs milisegundos
 */
export function encontrarEstadoMasCercano(
    timestamp: Date,
    rotativoMap: Map<number, string>,
    maxDiffMs: number = 5000
): string | null {
    const targetTime = timestamp.getTime();
    let estadoMasCercano: string | null = null;
    let menorDiferencia = Infinity;

    for (const [rotativoTime, state] of Array.from(rotativoMap.entries())) {
        const diff = Math.abs(targetTime - rotativoTime);

        if (diff < menorDiferencia && diff <= maxDiffMs) {
            menorDiferencia = diff;
            estadoMasCercano = state;
        }
    }

    return estadoMasCercano;
}

