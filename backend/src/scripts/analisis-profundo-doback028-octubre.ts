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

    console.log(`  ${ok ? '✅' : '❌'} ${nombre}:`);
    console.log(`     Calculado: ${calculado} (${typeof reporte === 'string' ? formatearTiempo(calculado) : calculado.toFixed(2)})`);
    console.log(`     Reporte:   ${reporteNum} (${typeof reporte === 'string' ? reporte : reporteNum.toFixed(2)})`);
    console.log(`     Diferencia: ${diferencia.toFixed(2)} (${porcentaje.toFixed(2)}%)`);

    return ok;
}

// ============================================================================
// ANÁLISIS DE BASE DE DATOS
// ============================================================================

async function analizarBaseDatos() {
    console.log('\n📊 ========================================');
    console.log('📊 ANÁLISIS DE BASE DE DATOS');
    console.log('📊 ========================================\n');

    // Test de conexión
    console.log('🔌 Probando conexión a la base de datos...');
    process.stdout.write(''); // Forzar flush

    try {
        // Intentar conectar explícitamente
        await prisma.$connect();
        console.log('✅ Conexión exitosa\n');
    } catch (error: any) {
        console.error('❌ Error de conexión:', error?.message || error);
        // Continuar de todas formas, Prisma puede conectarse automáticamente
        console.log('⚠️ Continuando de todas formas...\n');
    }

    // 1. Verificar vehículo
    console.log('🔍 Buscando vehículo...');
    const vehiculo = await prisma.vehicle.findUnique({
        where: { id: VEHICLE_ID }
    });

    if (!vehiculo) {
        console.error(`❌ Vehículo ${VEHICLE_NAME} (${VEHICLE_ID}) no encontrado`);
        return null;
    }

    console.log(`✅ Vehículo encontrado: ${vehiculo.name} (${vehiculo.identifier})`);
    console.log(`   Organización: ${vehiculo.organizationId}\n`);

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

    console.log(`📋 Sesiones encontradas: ${sesiones.length}`);
    console.log(`   Período: ${PERIOD_START.toISOString().split('T')[0]} - ${PERIOD_END.toISOString().split('T')[0]}\n`);

    // Resumen de mediciones
    const totalEstabilidad = sesiones.reduce((sum, s) => sum + s._count.StabilityMeasurement, 0);
    const totalGPS = sesiones.reduce((sum, s) => sum + s._count.GpsMeasurement, 0);
    const totalRotativo = sesiones.reduce((sum, s) => sum + s._count.RotativoMeasurement, 0);
    const totalEventos = sesiones.reduce((sum, s) => sum + s._count.stability_events, 0);

    console.log(`📊 Resumen de mediciones:`);
    console.log(`   Estabilidad: ${totalEstabilidad.toLocaleString()}`);
    console.log(`   GPS: ${totalGPS.toLocaleString()}`);
    console.log(`   Rotativo: ${totalRotativo.toLocaleString()}`);
    console.log(`   Eventos: ${totalEventos}\n`);

    // 3. Obtener eventos de estabilidad
    const eventos = await prisma.stability_events.findMany({
        where: {
            session_id: { in: sesiones.map(s => s.id) }
        },
        orderBy: { timestamp: 'asc' }
    });

    console.log(`🔔 Eventos de estabilidad: ${eventos.length}`);

    // Agrupar por tipo
    const eventosPorTipo: Record<string, number> = {};
    eventos.forEach(e => {
        const tipo = e.type || 'DESCONOCIDO';
        eventosPorTipo[tipo] = (eventosPorTipo[tipo] || 0) + 1;
    });

    console.log(`   Por tipo:`);
    Object.entries(eventosPorTipo).forEach(([tipo, count]) => {
        console.log(`     ${tipo}: ${count}`);
    });
    console.log('');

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

    console.log(`🔑 Segmentos operacionales:`);
    segmentos.forEach((seg: any) => {
        const clave = seg.clave;
        const ocurrencias = parseInt(seg.ocurrencias);
        const segundos = parseFloat(seg.total_segundos);
        console.log(`   Clave ${clave}: ${ocurrencias} ocurrencias, ${formatearTiempo(segundos)}`);
    });
    console.log('');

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
    console.log('\n📁 ========================================');
    console.log('📁 ANÁLISIS DE ARCHIVOS FÍSICOS');
    console.log('📁 ========================================\n');

    // Buscar archivos en diferentes ubicaciones posibles
    const posiblesRutas = [
        path.join(process.cwd(), 'uploads', 'organizations', organizationId, 'vehicles', VEHICLE_ID),
        path.join(process.cwd(), 'backend', 'data', 'datosDoback', 'CMadrid', VEHICLE_NAME),
        path.join(process.cwd(), 'data', 'organizations', organizationId, 'vehicles', VEHICLE_ID)
    ];

    let archivosEncontrados: string[] = [];

    for (const ruta of posiblesRutas) {
        if (fs.existsSync(ruta)) {
            console.log(`📂 Buscando en: ${ruta}`);
            const archivos = buscarArchivosOctubre(ruta);
            archivosEncontrados = archivosEncontrados.concat(archivos);
        }
    }

    console.log(`\n📄 Archivos encontrados: ${archivosEncontrados.length}`);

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
        console.log(`   ${tipo}: ${archivos.length} archivos`);
        archivos.slice(0, 5).forEach(a => console.log(`     - ${a}`));
        if (archivos.length > 5) console.log(`     ... y ${archivos.length - 5} más`);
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
    console.log('\n🔍 ========================================');
    console.log('🔍 VERIFICACIÓN DE CÁLCULOS');
    console.log('🔍 ========================================\n');

    // 1. Claves operacionales
    console.log('🔑 1. CLAVES OPERACIONALES');
    console.log('   ----------------------------------------');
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

    console.log('\n   Ocurrencias:');
    segmentos.forEach((seg: any) => {
        const clave = seg.clave;
        const ocurrencias = parseInt(seg.ocurrencias);
        const reporteOcurrencias = REPORTE_VALORES.claves[`clave${clave}` as keyof typeof REPORTE_VALORES.claves]?.ocurrencias || 0;
        const ok = Math.abs(ocurrencias - reporteOcurrencias) <= 5; // 5 ocurrencias de tolerancia
        console.log(`     ${ok ? '✅' : '❌'} Clave ${clave}: ${ocurrencias} (reporte: ${reporteOcurrencias})`);
        if (!ok) clavesOk = false;
    });

    // 2. Kilómetros recorridos
    console.log('\n📏 2. KILÓMETROS RECORRIDOS');
    console.log('   ----------------------------------------');
    const kmResult = await calcularKilometrosRecorridos(sessionIds);
    const kmOk = compararValores('Kilómetros totales', kmResult.km_total, REPORTE_VALORES.km_recorridos, 10); // 10 km de tolerancia
    console.log(`   GPS válidos: ${kmResult.puntos_gps_validos.toLocaleString()}`);
    console.log(`   GPS inválidos: ${kmResult.puntos_gps_invalidos.toLocaleString()}`);
    console.log(`   Cobertura GPS: ${kmResult.porcentaje_cobertura.toFixed(2)}%`);

    // 3. Tiempo rotativo
    console.log('\n🔄 3. TIEMPO ROTATIVO');
    console.log('   ----------------------------------------');
    const rotativoResult = await calcularTiempoRotativo(sessionIds);
    const tiempoConduccionSegundos = rotativoResult.tiempo_minutos * 60;
    const tiempoConduccionReporte = parsearTiempoReporte(REPORTE_VALORES.horas_conduccion);
    const tiempoConduccionOk = compararValores('Tiempo de conducción', tiempoConduccionSegundos, REPORTE_VALORES.horas_conduccion, 60);

    const porcentajeRotativo = rotativoResult.porcentaje_on;
    const porcentajeRotativoOk = Math.abs(porcentajeRotativo - REPORTE_VALORES.rotativo_activo_porcentaje) <= 1; // 1% de tolerancia
    console.log(`   ${porcentajeRotativoOk ? '✅' : '❌'} Porcentaje rotativo activo: ${porcentajeRotativo.toFixed(2)}% (reporte: ${REPORTE_VALORES.rotativo_activo_porcentaje}%)`);
    console.log(`   Muestras ON: ${rotativoResult.muestras_on.toLocaleString()}`);
    console.log(`   Muestras OFF: ${rotativoResult.muestras_off.toLocaleString()}`);

    // 4. Tiempo fuera de parque (claves 2 + 3 + 5) - ✅ CORRECCIÓN: Incluir clave 3
    console.log('\n🏢 4. TIEMPO FUERA DE PARQUE');
    console.log('   ----------------------------------------');
    const tiempoFueraParque = tiemposClaves.clave2_segundos + tiemposClaves.clave3_segundos + tiemposClaves.clave5_segundos;
    console.log(`   Clave 2: ${formatearTiempo(tiemposClaves.clave2_segundos)}`);
    console.log(`   Clave 3: ${formatearTiempo(tiemposClaves.clave3_segundos)}`);
    console.log(`   Clave 5: ${formatearTiempo(tiemposClaves.clave5_segundos)}`);
    console.log(`   Total (2+3+5): ${formatearTiempo(tiempoFueraParque)}`);
    const tiempoFueraParqueOk = compararValores('Tiempo fuera de parque', tiempoFueraParque, REPORTE_VALORES.tiempo_fuera_parque, 60);

    // 5. Eventos de estabilidad
    console.log('\n🔔 5. EVENTOS DE ESTABILIDAD');
    console.log('   ----------------------------------------');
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
        console.log(`   ${ok ? '✅' : '❌'} ${tipo}: ${countCalculado} (reporte: ${countReporte})`);
        if (!ok) eventosOk = false;
    });

    const totalEventos = eventos.length;
    const totalEventosOk = Math.abs(totalEventos - REPORTE_VALORES.incidencias_total) <= 2;
    console.log(`   ${totalEventosOk ? '✅' : '❌'} Total eventos: ${totalEventos} (reporte: ${REPORTE_VALORES.incidencias_total})`);

    // Resumen final
    console.log('\n📊 ========================================');
    console.log('📊 RESUMEN DE VERIFICACIÓN');
    console.log('📊 ========================================\n');

    const todosOk = clavesOk && kmOk && tiempoConduccionOk && porcentajeRotativoOk && tiempoFueraParqueOk && eventosOk && totalEventosOk;

    console.log(`${todosOk ? '✅' : '❌'} Verificación general: ${todosOk ? 'TODOS LOS CÁLCULOS CUADRAN' : 'HAY DISCREPANCIAS'}\n`);
    console.log(`   Claves operacionales: ${clavesOk ? '✅' : '❌'}`);
    console.log(`   Kilómetros: ${kmOk ? '✅' : '❌'}`);
    console.log(`   Tiempo conducción: ${tiempoConduccionOk ? '✅' : '❌'}`);
    console.log(`   Porcentaje rotativo: ${porcentajeRotativoOk ? '✅' : '❌'}`);
    console.log(`   Tiempo fuera parque: ${tiempoFueraParqueOk ? '✅' : '❌'}`);
    console.log(`   Eventos: ${eventosOk && totalEventosOk ? '✅' : '❌'}\n`);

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
    console.log('🔍 ========================================');
    console.log('🔍 ANÁLISIS PROFUNDO DOBACK028 - OCTUBRE 2025');
    console.log('🔍 ========================================');
    console.log(`Vehículo: ${VEHICLE_NAME} (${VEHICLE_ID})`);
    console.log(`Período: ${PERIOD_START.toISOString().split('T')[0]} - ${PERIOD_END.toISOString().split('T')[0]}`);
    console.log('');

    // Forzar flush de stdout
    process.stdout.write('');
    process.stdout.write('\n');

    try {
        // 1. Análisis de base de datos (Prisma se conecta automáticamente en la primera query)
        console.log('Iniciando análisis de base de datos...\n');
        const datosBD = await analizarBaseDatos();
        if (!datosBD) {
            console.error('❌ No se pudieron obtener datos de la base de datos');
            return;
        }

        // 2. Análisis de archivos físicos
        await analizarArchivosFisicos(datosBD.vehiculo.organizationId);

        // 3. Verificación de cálculos
        await verificarCalculos(datosBD.sessionIds);

        console.log('\n✅ Análisis completado\n');

    } catch (error) {
        console.error('\n❌ Error durante el análisis:', error);
        if (error instanceof Error) {
            console.error('Stack:', error.stack);
        }
    } finally {
        await prisma.$disconnect();
    }
}

// Ejecutar
console.log('🚀 Iniciando script de análisis...');
console.log('📝 Script cargado correctamente');
console.log('⏳ Llamando a main()...\n');

// Forzar ejecución inmediata
setImmediate(async () => {
    try {
        await main();
        console.log('\n✅ Script finalizado exitosamente');
        await prisma.$disconnect();
        process.exit(0);
    } catch (error) {
        console.error('\n❌ Error fatal:', error);
        if (error instanceof Error) {
            console.error('Stack:', error.stack);
        }
        await prisma.$disconnect().catch(() => { });
        process.exit(1);
    }
});

