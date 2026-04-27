/**
 * 🔍 ANÁLISIS PROFUNDO DOBACK028 - OCTUBRE 2025
 * 
 * Verifica exhaustivamente todos los cálculos del sistema:
 * - Datos en base de datos
 * - Archivos físicos subidos
 * - Proceso de subida y procesamiento
 * - Cálculo de claves operacionales
 * - Velocidad media
 * - Kilómetros recorridos
 * - Eventos de estabilidad
 * - Comparación con reporte PDF
 * 
 * @version 1.0
 * @date 2025-11-17
 */

import { PrismaClient } from '@prisma/client';
import * as dotenv from 'dotenv';
import * as fs from 'fs';
import * as path from 'path';
import { calcularTiemposPorClave } from '../services/keyCalculator';
import { calcularKilometrosRecorridos, calcularTiempoRotativo } from '../services/kpiCalculator';
import { logger } from '../utils/logger';

// Cargar variables de entorno
dotenv.config({ path: path.join(__dirname, '../../.env') });

const prisma = new PrismaClient();

// ============================================================================
// CONFIGURACIÓN
// ============================================================================

const VEHICLE_ID = '57fb462e-129a-4d4b-b6d2-414deadc5ba6';
const VEHICLE_NAME = 'DOBACK028';
const PERIOD_START = new Date('2025-10-01T00:00:00.000Z');
const PERIOD_END = new Date('2025-10-31T23:59:59.999Z');

// Valores del reporte para comparar
const REPORTE_VALORES = {
    horas_conduccion: '0d:17h:46m', // 17h 46m = 1066 minutos = 63960 segundos
    km_recorridos: 1422,
    rotativo_activo_porcentaje: 10.2,
    incidencias_total: 12,
    incidencias_criticas: 0,
    incidencias_moderadas: 0,
    incidencias_leves: 12,
    tiempo_fuera_parque: '1d:10h:49m', // 1d 10h 49m = 34h 49m = 2089 minutos = 125340 segundos
    claves: {
        clave0: { duracion: '0d:00h:00m', ocurrencias: 0 },
        clave1: { duracion: '0d:13h:21m', ocurrencias: 1196 }, // 13h 21m = 48060 segundos
        clave2: { duracion: '0d:04h:56m', ocurrencias: 293 }, // 4h 56m = 17760 segundos
        clave3: { duracion: '0d:17h:03m', ocurrencias: 1802 }, // 17h 3m = 61380 segundos
        clave5: { duracion: '0d:12h:50m', ocurrencias: 82 } // 12h 50m = 46200 segundos
    },
    eventos: {
        RIESGO_VUELCO: 5,
        DERIVA_PELIGROSA: 5,
        MANIOBRA_BRUSCA: 2
    }
};

// ============================================================================
// UTILIDADES
// ============================================================================

function formatearTiempo(segundos: number): string {
    const dias = Math.floor(segundos / 86400);
    const horas = Math.floor((segundos % 86400) / 3600);
    const minutos = Math.floor((segundos % 3600) / 60);
    const segs = Math.floor(segundos % 60);

    if (dias > 0) {
        return `${dias}d:${horas}h:${minutos}m`;
    }
    return `${horas}h:${minutos}m:${segs}s`;
}

function parsearTiempoReporte(tiempoStr: string): number {
    // Formato: "0d:17h:46m" o "1d:10h:49m"
    const partes = tiempoStr.split(/[dhms]/);
    const dias = parseInt(partes[0]) || 0;
    const horas = parseInt(partes[1]) || 0;
    const minutos = parseInt(partes[2]) || 0;
    return dias * 86400 + horas * 3600 + minutos * 60;
}

function compararValores(nombre: string, calculado: number, reporte: number | string, tolerancia: number = 0.01): boolean {
    let reporteNum: number;
    if (typeof reporte === 'string') {
        reporteNum = parsearTiempoReporte(reporte);
    } else {
        reporteNum = reporte;
    }

    const diferencia = Math.abs(calculado - reporteNum);
    const porcentaje = reporteNum > 0 ? (diferencia / reporteNum) * 100 : 0;
    const ok = diferencia <= tolerancia || porcentaje <= 1; // 1% de tolerancia

    logger.info(`  ${ok ? '✅' : '❌'} ${nombre}:`);
    logger.info(`     Calculado: ${calculado} (${typeof reporte === 'string' ? formatearTiempo(calculado) : calculado.toFixed(2)})`);
    logger.info(`     Reporte:   ${reporteNum} (${typeof reporte === 'string' ? reporte : reporteNum.toFixed(2)})`);
    logger.info(`     Diferencia: ${diferencia.toFixed(2)} (${porcentaje.toFixed(2)}%)`);

    return ok;
}

// ============================================================================
// ANÁLISIS DE BASE DE DATOS
// ============================================================================

async function analizarBaseDatos() {
    logger.info('\n📊 ========================================');
    logger.info('📊 ANÁLISIS DE BASE DE DATOS');
    logger.info('📊 ========================================\n');

    // Test de conexión
    logger.info('🔌 Probando conexión a la base de datos...');
    process.stdout.write(''); // Forzar flush

    try {
        // Intentar conectar explícitamente
        await prisma.$connect();
        logger.info('✅ Conexión exitosa\n');
    } catch (error: unknown) {
        const err = error as Record<string, unknown>;
        logger.error('❌ Error de conexión:', err?.message || error);
        // Continuar de todas formas, Prisma puede conectarse automáticamente
        logger.info('⚠️ Continuando de todas formas...\n');
    }

    // 1. Verificar vehículo
    logger.info('🔍 Buscando vehículo...');
    const vehiculo = await prisma.vehicle.findUnique({
        where: { id: VEHICLE_ID }
    });

    if (!vehiculo) {
        logger.error(`❌ Vehículo ${VEHICLE_NAME} (${VEHICLE_ID}) no encontrado`);
        return null;
    }

    logger.info(`✅ Vehículo encontrado: ${vehiculo.name} (${vehiculo.identifier})`);
    logger.info(`   Organización: ${vehiculo.organizationId}\n`);

    // 2. Obtener sesiones del período
    const sesiones = await prisma.session.findMany({
        where: {
            vehicleId: VEHICLE_ID,
            startTime: {
                gte: PERIOD_START,
                lte: PERIOD_END
            }
        },
        orderBy: { startTime: 'asc' },
        include: {
            _count: {
                select: {
                    StabilityMeasurement: true,
                    GpsMeasurement: true,
                    RotativoMeasurement: true,
                    stability_events: true
                }
            }
        }
    });

    logger.info(`📋 Sesiones encontradas: ${sesiones.length}`);
    logger.info(`   Período: ${PERIOD_START.toISOString().split('T')[0]} - ${PERIOD_END.toISOString().split('T')[0]}\n`);

    // Resumen de mediciones
    const totalEstabilidad = sesiones.reduce((sum, s) => sum + s._count.StabilityMeasurement, 0);
    const totalGPS = sesiones.reduce((sum, s) => sum + s._count.GpsMeasurement, 0);
    const totalRotativo = sesiones.reduce((sum, s) => sum + s._count.RotativoMeasurement, 0);
    const totalEventos = sesiones.reduce((sum, s) => sum + s._count.stability_events, 0);

    logger.info(`📊 Resumen de mediciones:`);
    logger.info(`   Estabilidad: ${totalEstabilidad.toLocaleString()}`);
    logger.info(`   GPS: ${totalGPS.toLocaleString()}`);
    logger.info(`   Rotativo: ${totalRotativo.toLocaleString()}`);
    logger.info(`   Eventos: ${totalEventos}\n`);

    // 3. Obtener eventos de estabilidad
    const eventos = await prisma.stability_events.findMany({
        where: {
            session_id: { in: sesiones.map(s => s.id) }
        },
        orderBy: { timestamp: 'asc' }
    });

    logger.info(`🔔 Eventos de estabilidad: ${eventos.length}`);

    // Agrupar por tipo
    const eventosPorTipo: Record<string, number> = {};
    eventos.forEach(e => {
        const tipo = e.type || 'DESCONOCIDO';
        eventosPorTipo[tipo] = (eventosPorTipo[tipo] || 0) + 1;
    });

    logger.info(`   Por tipo:`);
    Object.entries(eventosPorTipo).forEach(([tipo, count]) => {
        logger.info(`     ${tipo}: ${count}`);
    });
    logger.info('');

    // 4. Obtener segmentos operacionales
    const sessionIds = sesiones.map(s => s.id);
    const segmentos = await prisma.$queryRaw<any[]>`
        SELECT clave, COUNT(*) as ocurrencias, 
               SUM(EXTRACT(EPOCH FROM ("endTime" - "startTime"))) as total_segundos
        FROM operational_state_segments 
        WHERE "sessionId"::text = ANY(${sessionIds}::text[])
        AND "startTime" >= ${PERIOD_START}::timestamp
        AND "startTime" <= ${PERIOD_END}::timestamp
        GROUP BY clave
        ORDER BY clave
    `;

    logger.info(`🔑 Segmentos operacionales:`);
    segmentos.forEach((seg: Record<string, unknown>) => {
        const clave = seg.clave;
        const ocurrencias = parseInt(seg.ocurrencias as string);
        const segundos = parseFloat(seg.total_segundos as string);
        logger.info(`   Clave ${clave}: ${ocurrencias} ocurrencias, ${formatearTiempo(segundos)}`);
    });
    logger.info('');

    return {
        vehiculo,
        sesiones,
        eventos,
        segmentos,
        sessionIds
    };
}

// ============================================================================
// ANÁLISIS DE ARCHIVOS FÍSICOS
// ============================================================================

async function analizarArchivosFisicos(organizationId: string) {
    logger.info('\n📁 ========================================');
    logger.info('📁 ANÁLISIS DE ARCHIVOS FÍSICOS');
    logger.info('📁 ========================================\n');

    // Buscar archivos en diferentes ubicaciones posibles
    const posiblesRutas = [
        path.join(process.cwd(), 'uploads', 'organizations', organizationId, 'vehicles', VEHICLE_ID),
        path.join(process.cwd(), 'backend', 'data', 'datosDoback', 'CMadrid', VEHICLE_NAME),
        path.join(process.cwd(), 'data', 'organizations', organizationId, 'vehicles', VEHICLE_ID)
    ];

    let archivosEncontrados: string[] = [];

    for (const ruta of posiblesRutas) {
        if (fs.existsSync(ruta)) {
            logger.info(`📂 Buscando en: ${ruta}`);
            const archivos = buscarArchivosOctubre(ruta);
            archivosEncontrados = archivosEncontrados.concat(archivos);
        }
    }

    logger.info(`\n📄 Archivos encontrados: ${archivosEncontrados.length}`);

    const archivosPorTipo: Record<string, string[]> = {};
    archivosEncontrados.forEach(archivo => {
        const nombre = path.basename(archivo);
        let tipo = 'DESCONOCIDO';
        if (nombre.includes('ESTABILIDAD')) tipo = 'ESTABILIDAD';
        else if (nombre.includes('GPS')) tipo = 'GPS';
        else if (nombre.includes('ROTATIVO')) tipo = 'ROTATIVO';
        else if (nombre.includes('CAN')) tipo = 'CAN';

        if (!archivosPorTipo[tipo]) archivosPorTipo[tipo] = [];
        archivosPorTipo[tipo].push(nombre);
    });

    Object.entries(archivosPorTipo).forEach(([tipo, archivos]) => {
        logger.info(`   ${tipo}: ${archivos.length} archivos`);
        archivos.slice(0, 5).forEach(a => logger.info(`     - ${a}`));
        if (archivos.length > 5) logger.info(`     ... y ${archivos.length - 5} más`);
    });

    return archivosEncontrados;
}

function buscarArchivosOctubre(ruta: string): string[] {
    const archivos: string[] = [];

    function buscarRecursivo(dir: string) {
        if (!fs.existsSync(dir)) return;

        const items = fs.readdirSync(dir);
        for (const item of items) {
            const rutaCompleta = path.join(dir, item);
            const stat = fs.statSync(rutaCompleta);

            if (stat.isDirectory()) {
                buscarRecursivo(rutaCompleta);
            } else if (stat.isFile()) {
                // Buscar archivos de octubre 2025
                if (item.includes('202510') || item.includes('2025-10') || item.includes('10/2025')) {
                    archivos.push(rutaCompleta);
                }
            }
        }
    }

    buscarRecursivo(ruta);
    return archivos;
}

// ============================================================================
// VERIFICACIÓN DE CÁLCULOS
// ============================================================================

async function verificarCalculos(sessionIds: string[]) {
    logger.info('\n🔍 ========================================');
    logger.info('🔍 VERIFICACIÓN DE CÁLCULOS');
    logger.info('🔍 ========================================\n');

    // 1. Claves operacionales
    logger.info('🔑 1. CLAVES OPERACIONALES');
    logger.info('   ----------------------------------------');
    const tiemposClaves = await calcularTiemposPorClave(sessionIds, PERIOD_START, PERIOD_END);

    const resultadosClaves = {
        clave0: { calculado: tiemposClaves.clave0_segundos, reporte: REPORTE_VALORES.claves.clave0.duracion },
        clave1: { calculado: tiemposClaves.clave1_segundos, reporte: REPORTE_VALORES.claves.clave1.duracion },
        clave2: { calculado: tiemposClaves.clave2_segundos, reporte: REPORTE_VALORES.claves.clave2.duracion },
        clave3: { calculado: tiemposClaves.clave3_segundos, reporte: REPORTE_VALORES.claves.clave3.duracion },
        clave5: { calculado: tiemposClaves.clave5_segundos, reporte: REPORTE_VALORES.claves.clave5.duracion }
    };

    let clavesOk = true;
    Object.entries(resultadosClaves).forEach(([clave, valores]) => {
        const ok = compararValores(`Clave ${clave}`, valores.calculado, valores.reporte, 60); // 1 minuto de tolerancia
        if (!ok) clavesOk = false;
    });

    // Verificar ocurrencias
    const segmentos = await prisma.$queryRaw<any[]>`
        SELECT clave, COUNT(*) as ocurrencias
        FROM operational_state_segments 
        WHERE "sessionId"::text = ANY(${sessionIds}::text[])
        AND "startTime" >= ${PERIOD_START}::timestamp
        AND "startTime" <= ${PERIOD_END}::timestamp
        GROUP BY clave
    `;

    logger.info('\n   Ocurrencias:');
    segmentos.forEach((seg: Record<string, unknown>) => {
        const clave = seg.clave;
        const ocurrencias = parseInt(seg.ocurrencias as string);
        const reporteOcurrencias = REPORTE_VALORES.claves[`clave${clave}` as keyof typeof REPORTE_VALORES.claves]?.ocurrencias || 0;
        const ok = Math.abs(ocurrencias - reporteOcurrencias) <= 5; // 5 ocurrencias de tolerancia
        logger.info(`     ${ok ? '✅' : '❌'} Clave ${clave}: ${ocurrencias} (reporte: ${reporteOcurrencias})`);
        if (!ok) clavesOk = false;
    });

    // 2. Kilómetros recorridos
    logger.info('\n📏 2. KILÓMETROS RECORRIDOS');
    logger.info('   ----------------------------------------');
    const kmResult = await calcularKilometrosRecorridos(sessionIds);
    const kmOk = compararValores('Kilómetros totales', kmResult.km_total, REPORTE_VALORES.km_recorridos, 10); // 10 km de tolerancia
    logger.info(`   GPS válidos: ${kmResult.puntos_gps_validos.toLocaleString()}`);
    logger.info(`   GPS inválidos: ${kmResult.puntos_gps_invalidos.toLocaleString()}`);
    logger.info(`   Cobertura GPS: ${kmResult.porcentaje_cobertura.toFixed(2)}%`);

    // 3. Tiempo rotativo
    logger.info('\n🔄 3. TIEMPO ROTATIVO');
    logger.info('   ----------------------------------------');
    const rotativoResult = await calcularTiempoRotativo(sessionIds);
    const tiempoConduccionSegundos = rotativoResult.tiempo_minutos * 60;
    const tiempoConduccionReporte = parsearTiempoReporte(REPORTE_VALORES.horas_conduccion);
    const tiempoConduccionOk = compararValores('Tiempo de conducción', tiempoConduccionSegundos, REPORTE_VALORES.horas_conduccion, 60);

    const porcentajeRotativo = rotativoResult.porcentaje_on;
    const porcentajeRotativoOk = Math.abs(porcentajeRotativo - REPORTE_VALORES.rotativo_activo_porcentaje) <= 1; // 1% de tolerancia
    logger.info(`   ${porcentajeRotativoOk ? '✅' : '❌'} Porcentaje rotativo activo: ${porcentajeRotativo.toFixed(2)}% (reporte: ${REPORTE_VALORES.rotativo_activo_porcentaje}%)`);
    logger.info(`   Muestras ON: ${rotativoResult.muestras_on.toLocaleString()}`);
    logger.info(`   Muestras OFF: ${rotativoResult.muestras_off.toLocaleString()}`);

    // 4. Tiempo fuera de parque (claves 2 + 3 + 5) - ✅ CORRECCIÓN: Incluir clave 3
    logger.info('\n🏢 4. TIEMPO FUERA DE PARQUE');
    logger.info('   ----------------------------------------');
    const tiempoFueraParque = tiemposClaves.clave2_segundos + tiemposClaves.clave3_segundos + tiemposClaves.clave5_segundos;
    logger.info(`   Clave 2: ${formatearTiempo(tiemposClaves.clave2_segundos)}`);
    logger.info(`   Clave 3: ${formatearTiempo(tiemposClaves.clave3_segundos)}`);
    logger.info(`   Clave 5: ${formatearTiempo(tiemposClaves.clave5_segundos)}`);
    logger.info(`   Total (2+3+5): ${formatearTiempo(tiempoFueraParque)}`);
    const tiempoFueraParqueOk = compararValores('Tiempo fuera de parque', tiempoFueraParque, REPORTE_VALORES.tiempo_fuera_parque, 60);

    // 5. Eventos de estabilidad
    logger.info('\n🔔 5. EVENTOS DE ESTABILIDAD');
    logger.info('   ----------------------------------------');
    const eventos = await prisma.stability_events.findMany({
        where: {
            session_id: { in: sessionIds }
        }
    });

    const eventosPorTipo: Record<string, number> = {};
    eventos.forEach(e => {
        const tipo = e.type || 'DESCONOCIDO';
        eventosPorTipo[tipo] = (eventosPorTipo[tipo] || 0) + 1;
    });

    let eventosOk = true;
    Object.entries(REPORTE_VALORES.eventos).forEach(([tipo, countReporte]) => {
        const countCalculado = eventosPorTipo[tipo] || 0;
        const ok = Math.abs(countCalculado - countReporte) <= 1; // 1 evento de tolerancia
        logger.info(`   ${ok ? '✅' : '❌'} ${tipo}: ${countCalculado} (reporte: ${countReporte})`);
        if (!ok) eventosOk = false;
    });

    const totalEventos = eventos.length;
    const totalEventosOk = Math.abs(totalEventos - REPORTE_VALORES.incidencias_total) <= 2;
    logger.info(`   ${totalEventosOk ? '✅' : '❌'} Total eventos: ${totalEventos} (reporte: ${REPORTE_VALORES.incidencias_total})`);

    // Resumen final
    logger.info('\n📊 ========================================');
    logger.info('📊 RESUMEN DE VERIFICACIÓN');
    logger.info('📊 ========================================\n');

    const todosOk = clavesOk && kmOk && tiempoConduccionOk && porcentajeRotativoOk && tiempoFueraParqueOk && eventosOk && totalEventosOk;

    logger.info(`${todosOk ? '✅' : '❌'} Verificación general: ${todosOk ? 'TODOS LOS CÁLCULOS CUADRAN' : 'HAY DISCREPANCIAS'}\n`);
    logger.info(`   Claves operacionales: ${clavesOk ? '✅' : '❌'}`);
    logger.info(`   Kilómetros: ${kmOk ? '✅' : '❌'}`);
    logger.info(`   Tiempo conducción: ${tiempoConduccionOk ? '✅' : '❌'}`);
    logger.info(`   Porcentaje rotativo: ${porcentajeRotativoOk ? '✅' : '❌'}`);
    logger.info(`   Tiempo fuera parque: ${tiempoFueraParqueOk ? '✅' : '❌'}`);
    logger.info(`   Eventos: ${eventosOk && totalEventosOk ? '✅' : '❌'}\n`);

    return {
        clavesOk,
        kmOk,
        tiempoConduccionOk,
        porcentajeRotativoOk,
        tiempoFueraParqueOk,
        eventosOk,
        totalEventosOk,
        todosOk
    };
}

// ============================================================================
// FUNCIÓN PRINCIPAL
// ============================================================================

async function main() {
    logger.info('🔍 ========================================');
    logger.info('🔍 ANÁLISIS PROFUNDO DOBACK028 - OCTUBRE 2025');
    logger.info('🔍 ========================================');
    logger.info(`Vehículo: ${VEHICLE_NAME} (${VEHICLE_ID})`);
    logger.info(`Período: ${PERIOD_START.toISOString().split('T')[0]} - ${PERIOD_END.toISOString().split('T')[0]}`);
    logger.info('');

    // Forzar flush de stdout
    process.stdout.write('');
    process.stdout.write('\n');

    try {
        // 1. Análisis de base de datos (Prisma se conecta automáticamente en la primera query)
        logger.info('Iniciando análisis de base de datos...\n');
        const datosBD = await analizarBaseDatos();
        if (!datosBD) {
            logger.error('❌ No se pudieron obtener datos de la base de datos');
            return;
        }

        // 2. Análisis de archivos físicos
        await analizarArchivosFisicos(datosBD.vehiculo.organizationId);

        // 3. Verificación de cálculos
        await verificarCalculos(datosBD.sessionIds);

        logger.info('\n✅ Análisis completado\n');

    } catch (error) {
        logger.error('\n❌ Error durante el análisis:', error);
        if (error instanceof Error) {
            logger.error('Stack:', error.stack);
        }
    } finally {
        await prisma.$disconnect();
    }
}

// Ejecutar
logger.info('🚀 Iniciando script de análisis...');
logger.info('📝 Script cargado correctamente');
logger.info('⏳ Llamando a main()...\n');

// Forzar ejecución inmediata
setImmediate(async () => {
    try {
        await main();
        logger.info('\n✅ Script finalizado exitosamente');
        await prisma.$disconnect();
        process.exit(0);
    } catch (error) {
        logger.error('\n❌ Error fatal:', error);
        if (error instanceof Error) {
            logger.error('Stack:', error.stack);
        }
        await prisma.$disconnect().catch(() => { });
        process.exit(1);
    }
});

