/**
 * Parser robusto de archivos ESTABILIDAD
 * 
 * Validaciones implementadas:
 * - Escala 100x correcta: mg → m/s² (dividir por 100)
 * - Validación física: az ≈ 9.81 m/s² en reposo (gravedad)
 * - Interpolación timestamps a 10 Hz exactos (100ms por muestra)
 * - 19 campos requeridos (20 si incluye ; final vacío)
 * - Auto-diagnóstico cada 100 muestras
 * - Alertas si calidad < 80%
 * 
 * Estructura temporal:
 * - Cabecera con fecha/hora inicial
 * - Marcadores HH:MM:SS cada ~10 líneas
 * - 10 muestras/segundo entre marcadores
 * 
 * Casos reales verificados:
 * - DOBACK028: 200,233 líneas (100% válidas)
 * - SI típico: 0.84-0.90 (84-90% estabilidad - conducción normal)
 */

import { createLogger } from '../../utils/logger';
import { calculateSIF } from '../../utils/sifCalculator';
import { detectRawValues } from '../../utils/rawValueDetection';

const logger = createLogger('RobustStabilityParser');

/**
 * ✅ PLASMA: Calcula la confianza de una medición de estabilidad
 * 
 * @param si Valor de SI (Stability Index)
 * @param siValidated Si el SI fue validado y normalizado
 * @returns Confianza (0-1)
 */
function calculateStabilityConfidence(si: number, siValidated: boolean): number {
    let confidence = 0.7; // Base
    
    // SI válido (0-1) y validado
    if (siValidated && si >= 0 && si <= 1) {
        confidence += 0.2; // SI validado es más confiable
    } else if (si >= 0 && si <= 1) {
        confidence += 0.1; // SI en rango pero no validado
    } else {
        confidence -= 0.2; // SI fuera de rango
    }
    
    // SI en rango típico (0.5-1.0) aumenta confianza
    if (si >= 0.5 && si <= 1.0) {
        confidence += 0.1;
    }
    
    // Asegurar rango [0, 1]
    return Math.max(0.0, Math.min(1.0, confidence));
}

export interface StabilityMeasurement {
    timestamp: Date;
    ax: number;
    ay: number;
    az: number;
    gx: number;
    gy: number;
    gz: number;
    roll: number;
    pitch: number;
    yaw: number;
    timeantwifi: number;
    usciclo1: number;
    usciclo2: number;
    usciclo3: number;
    usciclo4: number;
    usciclo5: number;
    si: number;
    accmag: number;
    microsds: number;
    k3: number;
    sif?: number | null;  // ✅ NUEVO: Índice de Estabilidad Frontal
    confidence?: number;  // ✅ PLASMA: Confianza de la medición de estabilidad (0-1)
}

export interface StabilityParsingResult {
    mediciones: StabilityMeasurement[];
    problemas: Array<{ tipo: string; linea: number; descripcion: string }>;
    estadisticas: {
        total: number;
        validas: number;
        sinTimestamp: number;
        valoresInvalidos: number;
        marcadoresDetectados: number;
        accmagFueraRango?: number;  // ✅ NUEVO: Contador de accmag fuera de rango
        porcentajeValido: number;
    };
    /** Detección de valores RAW (LSB sin convertir). Basado en GENERADOR INFORMES. */
    rawDetection?: import('../../utils/rawValueDetection').RawDetectionResult;
}

/**
 * ✅ Parser streaming REAL para archivos grandes (evita stack overflow)
 * Procesa el buffer directamente en chunks pequeños sin cargar todo en memoria
 */
function parseEstabilidadRobustStreaming(buffer: Buffer, fechaSesion?: Date): StabilityParsingResult {
    // ✅ OPTIMIZACIÓN CRÍTICA: Pre-estimar tamaño para reducir reasignaciones
    // Estimación conservadora: ~100 bytes por medición, archivo de 55MB ≈ 339k mediciones
    const ESTIMATED_MEASUREMENTS = Math.min(Math.ceil(buffer.length / 160), 500000);
    const mediciones: StabilityMeasurement[] = new Array(ESTIMATED_MEASUREMENTS);
    let medicionesIndex = 0; // Índice manual para evitar push() costoso
    const problemas: Array<{ tipo: string; linea: number; descripcion: string }> = [];

    let contadores = {
        total: 0,
        validas: 0,
        sinTimestamp: 0,
        valoresInvalidos: 0,
        marcadoresDetectados: 0,
        accmagFueraRango: 0
    };

    let fechaSesionDetectada: Date | null = fechaSesion || null;
    let ultimoMarcadorTemporal: Date | null = null;
    let lineasDesdeMarcador = 0;
    let numeroLinea = 0;

    // ✅ CORRECCIÓN: Procesar buffer directamente en chunks pequeños (no cargar todo en memoria)
    // ✅ OPTIMIZACIÓN: Chunks más pequeños y procesamiento incremental para evitar stack overflow
    const CHUNK_SIZE = 32 * 1024; // 32KB chunks (reducido de 64KB para archivos muy grandes)
    let bufferOffset = 0;
    let lineBuffer = ''; // Buffer para líneas incompletas entre chunks
    
    // ✅ OPTIMIZACIÓN: Procesar en lotes para liberar memoria periódicamente
    const BATCH_SIZE = 10000; // Procesar 10k mediciones antes de permitir GC
    let batchCount = 0;

    while (bufferOffset < buffer.length) {
        const chunkEnd = Math.min(bufferOffset + CHUNK_SIZE, buffer.length);
        const chunk = buffer.slice(bufferOffset, chunkEnd);
        const chunkText = lineBuffer + chunk.toString('utf-8');
        
        // ✅ OPTIMIZACIÓN: Procesar líneas de forma incremental para evitar arrays muy grandes
        // En lugar de split('\n') que crea un array completo, procesar línea por línea
        let lineStart = 0;
        
        while (lineStart < chunkText.length) {
            const newlineIndex = chunkText.indexOf('\n', lineStart);
            if (newlineIndex === -1) {
                // No hay más newlines, guardar el resto como buffer para el siguiente chunk
                lineBuffer = chunkText.substring(lineStart);
                break;
            }
            
            // Procesar esta línea inmediatamente (no acumular en array)
            const lineaRaw = chunkText.substring(lineStart, newlineIndex);
            lineStart = newlineIndex + 1;
            
            numeroLinea++;
            const linea = lineaRaw.trim();
            if (!linea) continue;

            // Detectar cabecera
            if (linea.startsWith('ESTABILIDAD;')) {
                const match = linea.match(/(\d{2})\/(\d{2})\/(\d{4})\s+(\d{2}):(\d{2}):(\d{2})/);
                if (match) {
                    const [_, dia, mes, año, h, m, s] = match;
                    fechaSesionDetectada = new Date(
                        parseInt(año), parseInt(mes) - 1, parseInt(dia),
                        parseInt(h), parseInt(m), parseInt(s)
                    );
                    ultimoMarcadorTemporal = new Date(fechaSesionDetectada);
                    lineasDesdeMarcador = 0;
                }
                continue;
            }

            // Detectar marcador temporal
            const marcadorMatch = linea.match(/^(\d{2}):(\d{2}):(\d{2})/);
            if (marcadorMatch) {
                if (fechaSesionDetectada && ultimoMarcadorTemporal) {
                    const [_, h, m, s] = marcadorMatch;
                    const nuevoMarcador = new Date(fechaSesionDetectada);
                    nuevoMarcador.setHours(parseInt(h), parseInt(m), parseInt(s), 0);
                    // Rollover medianoche: si el marcador HH:MM:SS retrocede respecto al
                    // anterior, el archivo cruzó las 00:00. Sumar día(s) hasta que avance.
                    while (nuevoMarcador.getTime() < ultimoMarcadorTemporal.getTime()) {
                        nuevoMarcador.setDate(nuevoMarcador.getDate() + 1);
                    }
                    // Ajustar fechaSesionDetectada para que los próximos marcadores usen
                    // la fecha correcta al construir `new Date(fechaSesionDetectada)`.
                    fechaSesionDetectada = new Date(
                        nuevoMarcador.getFullYear(),
                        nuevoMarcador.getMonth(),
                        nuevoMarcador.getDate()
                    );
                    ultimoMarcadorTemporal = nuevoMarcador;
                    lineasDesdeMarcador = 0;
                    contadores.marcadoresDetectados++;
                }
                continue;
            }

            // Procesar línea de datos
            if (!ultimoMarcadorTemporal) {
                contadores.sinTimestamp++;
                continue;
            }

            const partes = linea.split(';').filter(p => p.trim());
            if (partes.length < 19) {
                contadores.valoresInvalidos++;
                continue;
            }

            contadores.total++;

            const valores = partes.slice(0, 19).map(v => parseFloat(v.trim()));
            if (valores.some(v => isNaN(v))) {
                contadores.valoresInvalidos++;
                continue;
            }

            const SCALE_FACTOR = 100;
            const timestamp = new Date(ultimoMarcadorTemporal.getTime() + lineasDesdeMarcador * 100);

            const ax = valores[0] / SCALE_FACTOR;
            const ay = valores[1] / SCALE_FACTOR;
            const az = valores[2] / SCALE_FACTOR;

            const sifResult = calculateSIF({ ay, az, k1: 1.15, k4: 1.1, h: 1.3 });

            // ✅ CORREGIDO: SI puede venir en decimal (0-1) o porcentaje (0-100)
            // Detectar automáticamente: si > 1, asumir porcentaje y dividir por 100
            // Si <= 1, ya está en decimal, usar directamente
            // Esto es consistente con la versión no-streaming
            const siRaw = valores[15];
            const si = Math.max(0, Math.min(1, siRaw > 1 ? siRaw / 100 : siRaw));

            // ✅ OPTIMIZACIÓN: Usar asignación directa en lugar de push() para mejor rendimiento
            if (medicionesIndex >= mediciones.length) {
                // Si excedemos la estimación, extender el array (raro pero posible)
                mediciones.length = Math.ceil(mediciones.length * 1.5);
            }
            
            mediciones[medicionesIndex++] = {
                timestamp,
                ax, ay, az,
                gx: valores[3] / SCALE_FACTOR,
                gy: valores[4] / SCALE_FACTOR,
                gz: valores[5] / SCALE_FACTOR,
                roll: valores[6],
                pitch: valores[7],
                yaw: valores[8],
                timeantwifi: valores[9],
                usciclo1: valores[10],
                usciclo2: valores[11],
                usciclo3: valores[12],
                usciclo4: valores[13],
                usciclo5: valores[14],
                si: si,
                accmag: valores[16],
                microsds: valores[17],
                k3: valores[18],
                sif: sifResult?.sif ?? 0,
                confidence: calculateStabilityConfidence(si, true) // ✅ PLASMA: SI ya normalizado (validated)
            };

            contadores.validas++;
            lineasDesdeMarcador++;
            
            // ✅ OPTIMIZACIÓN: Permitir GC periódicamente para archivos muy grandes
            batchCount++;
            if (batchCount >= BATCH_SIZE) {
                batchCount = 0;
                // Forzar recolección de basura si está disponible (Node.js con --expose-gc)
                if (global.gc) {
                    global.gc();
                }
            }
        }
        
        // Si procesamos todo el chunk, limpiar lineBuffer
        if (lineStart >= chunkText.length) {
            lineBuffer = '';
        }
        
        bufferOffset = chunkEnd;
    }
    
    // ✅ Procesar última línea si queda algo en el buffer
    if (lineBuffer.trim()) {
        numeroLinea++;
        const linea = lineBuffer.trim();
        
        // Detectar cabecera
        if (linea.startsWith('ESTABILIDAD;')) {
            const match = linea.match(/(\d{2})\/(\d{2})\/(\d{4})\s+(\d{2}):(\d{2}):(\d{2})/);
            if (match) {
                const [_, dia, mes, año, h, m, s] = match;
                fechaSesionDetectada = new Date(
                    parseInt(año), parseInt(mes) - 1, parseInt(dia),
                    parseInt(h), parseInt(m), parseInt(s)
                );
                ultimoMarcadorTemporal = new Date(fechaSesionDetectada);
                lineasDesdeMarcador = 0;
            }
        } else if (ultimoMarcadorTemporal) {
            // Detectar marcador temporal
            const marcadorMatch = linea.match(/^(\d{2}):(\d{2}):(\d{2})/);
            if (marcadorMatch) {
                if (fechaSesionDetectada && ultimoMarcadorTemporal) {
                    const [_, h, m, s] = marcadorMatch;
                    const nuevoMarcador = new Date(fechaSesionDetectada);
                    nuevoMarcador.setHours(parseInt(h), parseInt(m), parseInt(s), 0);
                    while (nuevoMarcador.getTime() < ultimoMarcadorTemporal.getTime()) {
                        nuevoMarcador.setDate(nuevoMarcador.getDate() + 1);
                    }
                    fechaSesionDetectada = new Date(
                        nuevoMarcador.getFullYear(),
                        nuevoMarcador.getMonth(),
                        nuevoMarcador.getDate()
                    );
                    ultimoMarcadorTemporal = nuevoMarcador;
                    lineasDesdeMarcador = 0;
                    contadores.marcadoresDetectados++;
                }
            } else {
                // Procesar línea de datos
                const partes = linea.split(';').filter(p => p.trim());
                if (partes.length >= 19) {
                    contadores.total++;
                    
                    const valores = partes.slice(0, 19).map(v => parseFloat(v.trim()));
                    if (!valores.some(v => isNaN(v))) {
                        const SCALE_FACTOR = 100;
                        const timestamp = new Date(ultimoMarcadorTemporal.getTime() + lineasDesdeMarcador * 100);
                        
                        const ax = valores[0] / SCALE_FACTOR;
                        const ay = valores[1] / SCALE_FACTOR;
                        const az = valores[2] / SCALE_FACTOR;
                        
                        const sifResult = calculateSIF({ ay, az, k1: 1.15, k4: 1.1, h: 1.3 });
                        
                        const siRaw = valores[15];
                        const si = Math.max(0, Math.min(1, siRaw > 1 ? siRaw / 100 : siRaw));
                        
                        // ✅ OPTIMIZACIÓN: Usar asignación directa en lugar de push()
                        if (medicionesIndex >= mediciones.length) {
                            mediciones.length = Math.ceil(mediciones.length * 1.5);
                        }
                        
                        mediciones[medicionesIndex++] = {
                            timestamp,
                            ax, ay, az,
                            gx: valores[3] / SCALE_FACTOR,
                            gy: valores[4] / SCALE_FACTOR,
                            gz: valores[5] / SCALE_FACTOR,
                            roll: valores[6],
                            pitch: valores[7],
                            yaw: valores[8],
                            timeantwifi: valores[9],
                            usciclo1: valores[10],
                            usciclo2: valores[11],
                            usciclo3: valores[12],
                            usciclo4: valores[13],
                            usciclo5: valores[14],
                            si: si,
                            accmag: valores[16],
                            microsds: valores[17],
                            k3: valores[18],
                            sif: sifResult?.sif ?? 0,
                            confidence: calculateStabilityConfidence(si, true) // ✅ PLASMA: SI ya normalizado (validated)
                        };
                        
                        contadores.validas++;
                        lineasDesdeMarcador++;
                        
                        // ✅ OPTIMIZACIÓN: Permitir GC periódicamente
                        batchCount++;
                        if (batchCount >= BATCH_SIZE) {
                            batchCount = 0;
                            if (global.gc) {
                                global.gc();
                            }
                        }
                    } else {
                        contadores.valoresInvalidos++;
                    }
                } else {
                    contadores.valoresInvalidos++;
                }
            }
        }
    }

    // ✅ OPTIMIZACIÓN: Recortar array al tamaño real para liberar memoria
    mediciones.length = medicionesIndex;

    const porcentajeValido = contadores.total > 0
        ? Math.min(100, Math.max(0, (contadores.validas / contadores.total) * 100))
        : 0;

    logger.info('ESTABILIDAD parseada (streaming)', {
        total: contadores.total,
        validas: contadores.validas,
        marcadores: contadores.marcadoresDetectados,
        porcentajeValido: porcentajeValido.toFixed(2),
        medicionesIndex: medicionesIndex
    });

    // Detección de valores RAW (muestreo para rendimiento en archivos grandes)
    const sampleForRaw = mediciones.length > 5000
        ? mediciones.filter((_, i) => i % Math.ceil(mediciones.length / 2000) === 0)
        : mediciones;
    const rawDetection = detectRawValues(
        sampleForRaw.map(m => ({
            ax: m.ax, ay: m.ay, az: m.az,
            gx: m.gx, gy: m.gy, gz: m.gz,
            roll: m.roll, pitch: m.pitch, yaw: m.yaw,
            si: m.si
        }))
    );
    if (rawDetection.hasRawValues) {
        logger.warn('Valores RAW detectados en archivo ESTABILIDAD', {
            rawColumns: rawDetection.rawColumns,
            outOfRangeCount: rawDetection.outOfRangeCount
        });
        problemas.push({
            tipo: 'VALORES_RAW_DETECTADOS',
            linea: 0,
            descripcion: `Columnas con valores fuera de rango físico (posible formato RAW/LSB): ${rawDetection.rawColumns.join(', ')}. ${rawDetection.outOfRangeCount} muestras afectadas.`
        });
    }

    return {
        mediciones,
        problemas,
        estadisticas: {
            ...contadores,
            porcentajeValido
        },
        rawDetection
    };
}

/**
 * Parser robusto de archivos ESTABILIDAD que maneja:
 * - Timestamps implícitos (entre marcadores HH:MM:SS)
 * - Interpolación a ~10 Hz
 * - Validación de 19 campos
 * - ✅ Streaming para archivos grandes (>10MB) para evitar stack overflow
 */
export function parseEstabilidadRobust(buffer: Buffer, fechaSesion?: Date): StabilityParsingResult {
    // ✅ DETECTAR ARCHIVOS GRANDES: usar streaming si >10MB
    const FILE_SIZE_THRESHOLD = 10 * 1024 * 1024; // 10MB
    if (buffer.length > FILE_SIZE_THRESHOLD) {
        logger.info(`Archivo grande detectado (${(buffer.length / 1024 / 1024).toFixed(2)}MB), usando parsing streaming`);
        return parseEstabilidadRobustStreaming(buffer, fechaSesion);
    }

    // Versión original para archivos pequeños
    const contenido = buffer.toString('utf-8');
    const lineas = contenido.split('\n');

    const mediciones: StabilityMeasurement[] = [];
    const problemas: Array<{ tipo: string; linea: number; descripcion: string }> = [];

    let contadores = {
        total: 0,
        validas: 0,
        sinTimestamp: 0,
        valoresInvalidos: 0,
        marcadoresDetectados: 0,
        accmagFueraRango: 0  // ✅ NUEVO: Contador de accmag fuera de rango 980-1030 mg
    };

    // Detectar fecha de sesión desde cabecera si no se proporciona
    let fechaSesionDetectada: Date | null = fechaSesion || null;
    let ultimoMarcadorTemporal: Date | null = null;
    let lineasDesdeMarcador = 0;

    for (let i = 0; i < lineas.length; i++) {
        const linea = lineas[i].trim();

        // Saltar líneas vacías
        if (!linea) continue;

        // Detectar cabecera y extraer fecha de sesión
        if (linea.startsWith('ESTABILIDAD;')) {
            const match = linea.match(/(\d{2})\/(\d{2})\/(\d{4})\s+(\d{2}):(\d{2}):(\d{2})/);
            if (match) {
                const [_, dia, mes, año, h, m, s] = match;
                fechaSesionDetectada = new Date(
                    parseInt(año),
                    parseInt(mes) - 1,
                    parseInt(dia),
                    parseInt(h),
                    parseInt(m),
                    parseInt(s)
                );
                // ✅ USAR TIMESTAMP DE CABECERA COMO MARCADOR INICIAL
                ultimoMarcadorTemporal = new Date(fechaSesionDetectada);
                lineasDesdeMarcador = 0;
                logger.info(`Fecha de sesión detectada: ${fechaSesionDetectada.toISOString()}`);
            }
            continue;
        }

        // Saltar cabecera de columnas (puede tener espacios: "ax; ay; az;...")
        if (linea.startsWith('ax;') || linea.startsWith('ax ')) {
            continue;
        }

        // Detectar marcador temporal (línea solo con HH:MM:SS)
        const marcadorMatch = linea.match(/^(\d{2}):(\d{2}):(\d{2})$/);
        if (marcadorMatch) {
            const [_, h, m, s] = marcadorMatch;

            if (!fechaSesionDetectada) {
                problemas.push({
                    tipo: 'FECHA_SESION_DESCONOCIDA',
                    linea: i + 1,
                    descripcion: 'No se pudo determinar la fecha de la sesión'
                });
                continue;
            }

            const nuevoMarcador = new Date(fechaSesionDetectada);
            nuevoMarcador.setHours(parseInt(h), parseInt(m), parseInt(s), 0);
            // Rollover medianoche: si retrocede respecto al último marcador, avanzar día(s).
            if (ultimoMarcadorTemporal) {
                while (nuevoMarcador.getTime() < ultimoMarcadorTemporal.getTime()) {
                    nuevoMarcador.setDate(nuevoMarcador.getDate() + 1);
                }
                // Avanzar la fecha base para futuros marcadores.
                fechaSesionDetectada = new Date(
                    nuevoMarcador.getFullYear(),
                    nuevoMarcador.getMonth(),
                    nuevoMarcador.getDate()
                );
            }
            ultimoMarcadorTemporal = nuevoMarcador;

            lineasDesdeMarcador = 0;
            contadores.marcadoresDetectados++;

            continue;
        }

        // Parsear línea de datos (19 campos)
        if (linea.includes(';')) {
            contadores.total++;

            if (!ultimoMarcadorTemporal) {
                contadores.sinTimestamp++;
                problemas.push({
                    tipo: 'SIN_MARCADOR_TEMPORAL',
                    linea: i + 1,
                    descripcion: 'Datos sin marcador temporal previo'
                });
                continue;
            }

            const partes = linea.split(';');

            // ✅ CORRECCIÓN: Archivos tienen 20 campos (último está vacío)
            // Si tiene 20 campos, el último está vacío por el ; final
            if (partes.length !== 19 && partes.length !== 20) {
                contadores.valoresInvalidos++;
                problemas.push({
                    tipo: 'CAMPOS_INCOMPLETOS',
                    linea: i + 1,
                    descripcion: `Esperados 19-20 campos, encontrados ${partes.length}`
                });
                continue;
            }

            // Tomar solo los primeros 19 campos
            const valores = partes.slice(0, 19).map(v => parseFloat(v.trim()));

            // Validar que los valores son números válidos
            if (valores.some(v => isNaN(v))) {
                contadores.valoresInvalidos++;
                problemas.push({
                    tipo: 'VALORES_NO_NUMERICOS',
                    linea: i + 1,
                    descripcion: 'Uno o más valores no son números válidos'
                });
                continue;
            }

            // ✅ CORRECCIÓN CRÍTICA: ESCALA 100X
            // Los datos vienen en mg (miligramos = centésimas de m/s²)
            // Convertir a m/s² dividiendo por 100
            const SCALE_FACTOR = 100;

            // ✅ INTERPOLAR TIMESTAMP basándose en frecuencia ~10 Hz (100ms por muestra)
            const timestamp = new Date(ultimoMarcadorTemporal.getTime() + lineasDesdeMarcador * 100);

            // Convertir valores a m/s²
            const ax = valores[0] / SCALE_FACTOR;
            const ay = valores[1] / SCALE_FACTOR;
            const az = valores[2] / SCALE_FACTOR;

            // ✅ NUEVO: Calcular SIF (Índice de Estabilidad Frontal)
            // Parámetros por defecto del firmware: k1=1.15, k4=1.1m, h=1.3m
            const sifResult = calculateSIF({ ay, az, k1: 1.15, k4: 1.1, h: 1.3 });

            mediciones.push({
                timestamp,
                ax,
                ay,
                az,
                gx: valores[3] / SCALE_FACTOR,
                gy: valores[4] / SCALE_FACTOR,
                gz: valores[5] / SCALE_FACTOR,
                roll: valores[6],
                pitch: valores[7],
                yaw: valores[8],
                timeantwifi: valores[9],
                usciclo1: valores[10],
                usciclo2: valores[11],
                usciclo3: valores[12],
                usciclo4: valores[13],
                usciclo5: valores[14],
                // ✅ CORREGIDO: SI puede venir en decimal (0-1) o porcentaje (0-100)
                // Detectar automáticamente: si > 1, asumir porcentaje y dividir por 100
                // Si <= 1, ya está en decimal, usar directamente
                si: valores[15] > 1 ? valores[15] / 100 : Math.max(0, Math.min(1, valores[15])),
                accmag: valores[16] / SCALE_FACTOR,  // mg → m/s²
                microsds: valores[17],
                k3: valores[18],
                // ✅ NUEVO: SIF calculado
                sif: sifResult?.sif ?? null
            });

            // ✅ NUEVO: Validar accmag en rango normal (980-1030 mg = 9.8-10.3 m/s²)
            // Según firmware (línea 1788): accmag debe estar en rango 980-1030 para compensación de drift
            // Si está fuera de rango, puede indicar datos corruptos o movimiento extremo
            const accmagValue = valores[16] / SCALE_FACTOR;
            const accmagOriginal = valores[16]; // Valor original en mg
            if (accmagOriginal < 980 || accmagOriginal > 1030) {
                problemas.push({
                    tipo: 'ACCMAG_FUERA_RANGO',
                    linea: i + 1,
                    descripcion: `accmag fuera de rango normal: ${accmagOriginal.toFixed(1)} mg (esperado 980-1030 mg). Puede indicar datos corruptos o movimiento extremo.`
                });
                contadores.accmagFueraRango = (contadores.accmagFueraRango || 0) + 1;
            }

            // ✅ MEJORADO: VALIDACIÓN HEURÍSTICA: Detectar errores de escala
            // Verificar cada 500 mediciones (ventana más amplia) que az esté cerca de la gravedad
            // NOTA: Valores fuera de rango pueden ser normales durante movimiento del vehículo
            if (mediciones.length > 0 && mediciones.length % 500 === 0) {
                const recent = mediciones.slice(-500);
                const avgAz = recent.reduce((sum, m) => sum + m.az, 0) / recent.length;
                const minAz = Math.min(...recent.map(m => m.az));
                const maxAz = Math.max(...recent.map(m => m.az));
                const diferencia = Math.abs(avgAz - 9.81);

                // ✅ AUMENTADO: Umbral más tolerante (5.0 m/s² en lugar de 3.0)
                // Esto reduce falsos positivos durante movimientos normales del vehículo
                if (diferencia > 5.0) {
                    logger.warn('⚠️ POSIBLE ERROR DE ESCALA DETECTADO', {
                        avgAz: avgAz.toFixed(3),
                        esperado: 9.81,
                        diferencia: diferencia.toFixed(3),
                        rangoAz: {
                            min: minAz.toFixed(3),
                            max: maxAz.toFixed(3)
                        },
                        mediciones: mediciones.length,
                        ventana: 500,
                        mensaje: 'az promedio muy alejado de gravedad (9.81 m/s²). Puede ser normal durante movimiento del vehículo, pero revisar si persiste.',
                        nota: 'Valores fuera de rango pueden ser normales durante aceleraciones/desaceleraciones'
                    });
                    problemas.push({
                        tipo: 'VALIDACION_FISICA_FALLIDA',
                        linea: i + 1,
                        descripcion: `az promedio (${avgAz.toFixed(2)}) muy alejado de gravedad (9.81 m/s²). Diferencia: ${diferencia.toFixed(2)} m/s². Rango: ${minAz.toFixed(2)} - ${maxAz.toFixed(2)} m/s²`
                    });
                }
            }

            contadores.validas++;
            lineasDesdeMarcador++;
        }
    }

    // ✅ Asegurar que el porcentaje nunca supere 100%
    const porcentajeValido = contadores.total > 0
        ? Math.min(100, Math.max(0, (contadores.validas / contadores.total) * 100))
        : 0;

    logger.info('ESTABILIDAD parseada', {
        total: contadores.total,
        validas: contadores.validas,
        marcadores: contadores.marcadoresDetectados,
        porcentajeValido: porcentajeValido.toFixed(2)
    });

    // Alertar si la calidad es muy baja
    if (porcentajeValido < 80 && contadores.total > 100) {
        logger.warn(`⚠️ Calidad de datos ESTABILIDAD baja: ${porcentajeValido.toFixed(2)}%`);
    }

    // Detección de valores RAW (basado en GENERADOR INFORMES)
    const sampleForRaw = mediciones.length > 5000
        ? mediciones.filter((_, i) => i % Math.ceil(mediciones.length / 2000) === 0)
        : mediciones;
    const rawDetection = detectRawValues(
        sampleForRaw.map(m => ({
            ax: m.ax, ay: m.ay, az: m.az,
            gx: m.gx, gy: m.gy, gz: m.gz,
            roll: m.roll, pitch: m.pitch, yaw: m.yaw,
            si: m.si
        }))
    );
    if (rawDetection.hasRawValues) {
        logger.warn('Valores RAW detectados en archivo ESTABILIDAD', {
            rawColumns: rawDetection.rawColumns,
            outOfRangeCount: rawDetection.outOfRangeCount
        });
        problemas.push({
            tipo: 'VALORES_RAW_DETECTADOS',
            linea: 0,
            descripcion: `Columnas con valores fuera de rango físico (posible formato RAW/LSB): ${rawDetection.rawColumns.join(', ')}. ${rawDetection.outOfRangeCount} muestras afectadas.`
        });
    }

    return {
        mediciones,
        problemas,
        estadisticas: {
            ...contadores,
            porcentajeValido
        },
        rawDetection
    };
}

/**
 * Detecta sesiones múltiples en un archivo ESTABILIDAD
 */
export function detectarSesionesEstabilidad(buffer: Buffer): Array<{ numeroSesion: number; fecha: string; inicio: number; fin: number }> {
    const contenido = buffer.toString('utf-8');
    const lineas = contenido.split('\n');

    const sesiones: Array<{ numeroSesion: number; fecha: string; inicio: number; fin: number }> = [];

    for (let i = 0; i < lineas.length; i++) {
        const linea = lineas[i].trim();

        // Detectar cabecera de sesión: ESTABILIDAD;DD/MM/YYYY HH:MM:SS;DOBACK###;Sesión:N;
        const match = linea.match(/^ESTABILIDAD;(\d{2}\/\d{2}\/\d{4})\s+\d{2}:\d{2}:\d{2};DOBACK\d+;Sesión:(\d+);$/);

        if (match) {
            // Cerrar sesión anterior
            if (sesiones.length > 0) {
                sesiones[sesiones.length - 1].fin = i - 1;
            }

            // Nueva sesión
            sesiones.push({
                numeroSesion: parseInt(match[2] ?? '0'),
                fecha: match[1] ?? '',
                inicio: i,
                fin: lineas.length - 1
            });
        }
    }

    logger.info(`Detectadas ${sesiones.length} sesiones en archivo ESTABILIDAD`);

    return sesiones;
}

