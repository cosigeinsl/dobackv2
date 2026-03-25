/**
 * TEST COMPLETO FASE 3: CORRELACIÓN TEMPORAL Y EVENTOS
 * 
 * Flujo completo:
 * 1. Subir archivos con UnifiedFileProcessor
 * 2. Correlacionar datos (GPS↔ROTATIVO, ESTABILIDAD↔GPS)
 * 3. Detectar eventos con GPS
 * 4. Verificar calidad y cobertura
 */

import { PrismaClient } from '@prisma/client';
import fs from 'fs';
import path from 'path';
import { dataCorrelationService } from './src/services/DataCorrelationService';
import { eventDetectorWithGPS } from './src/services/EventDetectorWithGPS';
import { temporalCorrelationService } from './src/services/TemporalCorrelationService';
import { unifiedFileProcessor } from './src/services/UnifiedFileProcessor';
import { createLogger } from './src/utils/logger';

const logger = createLogger('TestFase3');
const prisma = new PrismaClient();

async function testFase3Completo() {
    try {
        logger.info('\n' + '='.repeat(100));
        logger.info('🧪 TEST COMPLETO FASE 3: CORRELACIÓN TEMPORAL Y EVENTOS');
        logger.info('='.repeat(100) + '\n');

        // ============================================
        // PASO 1: SUBIR ARCHIVOS (Caso normal)
        // ============================================
        logger.info('📤 PASO 1: SUBIDA DE ARCHIVOS\n');
        logger.info('Caso de prueba: DOBACK024 08/10/2025 (7 sesiones, GPS 79%)\n');

        const basePath = path.join(__dirname, 'data', 'datosDoback', 'CMadrid', 'doback024');

        const archivos = [
            {
                nombre: 'ESTABILIDAD_DOBACK024_20251008.txt',
                buffer: fs.readFileSync(path.join(basePath, 'estabilidad', 'ESTABILIDAD_DOBACK024_20251008.txt'))
            },
            {
                nombre: 'GPS_DOBACK024_20251008.txt',
                buffer: fs.readFileSync(path.join(basePath, 'GPS', 'GPS_DOBACK024_20251008.txt'))
            },
            {
                nombre: 'ROTATIVO_DOBACK024_20251008.txt',
                buffer: fs.readFileSync(path.join(basePath, 'ROTATIVO', 'ROTATIVO_DOBACK024_20251008.txt'))
            }
        ];

        // Obtener usuario de prueba
        const usuario = await prisma.user.findFirst({
            where: { email: 'test@bomberosmadrid.es' }
        });

        if (!usuario) {
            throw new Error('Usuario de prueba no encontrado');
        }

        const inicioSubida = Date.now();

        const resultadoSubida = await unifiedFileProcessor.procesarArchivos(
            archivos,
            usuario.organizationId || 'default-org',
            usuario.id
        );

        const duracionSubida = Date.now() - inicioSubida;

        logger.info('✅ Subida completada:');
        logger.info(`   Sesiones creadas: ${resultadoSubida.sesionesCreadas}`);
        logger.info(`   Session IDs: ${resultadoSubida.sessionIds.slice(0, 3).join(', ')}...`);
        logger.info(`   Duración: ${duracionSubida}ms\n`);

        // ============================================
        // PASO 2: CORRELACIÓN TEMPORAL
        // ============================================
        logger.info('='.repeat(100));
        logger.info('🔗 PASO 2: CORRELACIÓN TEMPORAL\n');

        // Usar la primera sesión para pruebas detalladas
        const sesionPrueba = resultadoSubida.sessionIds[0];

        logger.info(`Analizando sesión: ${sesionPrueba}\n`);

        const inicioCorrelacion = Date.now();

        const correlacion = await dataCorrelationService.correlacionarSesion(sesionPrueba);

        const duracionCorrelacion = Date.now() - inicioCorrelacion;

        logger.info('📊 Resultado de correlación:');
        logger.info(`   Puntos GPS totales: ${correlacion.estadisticas.puntosGPS}`);
        logger.info(`   GPS válidos (fix=1): ${correlacion.estadisticas.puntosGPSValidos}`);
        logger.info(`   Muestras ESTABILIDAD: ${correlacion.estadisticas.muestrasEstabilidad}`);
        logger.info(`   Cambios ROTATIVO: ${correlacion.estadisticas.cambiosRotativo}`);
        logger.info(`   Correlaciones GPS↔ROTATIVO: ${correlacion.estadisticas.correlacionesGPSRotativo}`);
        logger.info(`   Correlaciones ESTABILIDAD↔GPS: ${correlacion.estadisticas.correlacionesEstabilidadGPS}`);
        logger.info(`   Duración: ${duracionCorrelacion}ms\n`);

        // Verificar GPS con rotativo
        const puntosConRotativoON = correlacion.gpsConRotativo.filter(p => p.rotativoOn);
        logger.info(`✅ GPS con rotativo ON: ${puntosConRotativoON.length} de ${correlacion.gpsConRotativo.length} (${(puntosConRotativoON.length / correlacion.gpsConRotativo.length * 100).toFixed(1)}%)`);

        // Verificar estabilidad con GPS
        const estabilidadConCoords = correlacion.estabilidadConGPS.filter(e => e.lat !== 0 && e.lon !== 0);
        logger.info(`✅ ESTABILIDAD con GPS: ${estabilidadConCoords.length} de ${correlacion.estabilidadConGPS.length} (${(estabilidadConCoords.length / correlacion.estabilidadConGPS.length * 100).toFixed(1)}%)\n`);

        // ============================================
        // PASO 3: DETECCIÓN DE EVENTOS
        // ============================================
        logger.info('='.repeat(100));
        logger.info('⚠️  PASO 3: DETECCIÓN DE EVENTOS DE ESTABILIDAD\n');

        const inicioEventos = Date.now();

        const resultadoEventos = await eventDetectorWithGPS.detectarYGuardarEventos(sesionPrueba);

        const duracionEventos = Date.now() - inicioEventos;

        logger.info('📊 Resultado de detección:');
        logger.info(`   Total eventos detectados: ${resultadoEventos.total}`);
        logger.info(`   Eventos guardados en BD: ${resultadoEventos.guardados}`);
        logger.info(`   Duración: ${duracionEventos}ms\n`);

        if (resultadoEventos.guardados > 0) {
            // Consultar eventos guardados y agrupar por severidad
            const eventos = await prisma.stabilityEvent.findMany({
                where: { session_id: sesionPrueba },
                select: { severity: true, type: true, lat: true, lon: true }
            });

            const graves = eventos.filter(e => e.severity === 'GRAVE').length;
            const moderados = eventos.filter(e => e.severity === 'MODERADA').length;
            const leves = eventos.filter(e => e.severity === 'LEVE').length;
            const conGPS = eventos.filter(e => e.lat !== 0 && e.lon !== 0).length;

            logger.info('📊 Distribución de eventos:');
            logger.info(`   GRAVES (SI < 0.20): ${graves}`);
            logger.info(`   MODERADOS (0.20 ≤ SI < 0.35): ${moderados}`);
            logger.info(`   LEVES (0.35 ≤ SI < 0.50): ${leves}`);
            logger.info(`   Con coordenadas GPS: ${conGPS} (${(conGPS / eventos.length * 100).toFixed(1)}%)\n`);

            // Tipos de eventos detectados
            const tiposCont = new Map<string, number>();
            eventos.forEach(e => {
                const tipos = e.type.split(',');
                tipos.forEach(t => {
                    tiposCont.set(t, (tiposCont.get(t) || 0) + 1);
                });
            });

            logger.info('📊 Tipos de eventos:');
            Array.from(tiposCont.entries())
                .sort((a, b) => b[1] - a[1])
                .forEach(([tipo, count]) => {
                    logger.info(`   ${tipo}: ${count}`);
                });
            logger.info();
        }

        // ============================================
        // PASO 4: COBERTURA DE DATOS
        // ============================================
        logger.info('='.repeat(100));
        logger.info('📈 PASO 4: ANÁLISIS DE COBERTURA DE DATOS\n');

        const cobertura = await temporalCorrelationService.obtenerCoberturaDatos(sesionPrueba);

        logger.info('GPS:');
        logger.info(`   Total: ${cobertura.gps.total}`);
        logger.info(`   Válidos (fix=1): ${cobertura.gps.validos}`);
        logger.info(`   Interpolados: ${cobertura.gps.interpolados}`);
        logger.info(`   Calidad: ${cobertura.gps.porcentaje.toFixed(2)}%\n`);

        logger.info('ESTABILIDAD:');
        logger.info(`   Total: ${cobertura.estabilidad.total}`);
        logger.info(`   Con GPS: ${cobertura.estabilidad.conGPS}`);
        logger.info(`   % con ubicación: ${cobertura.estabilidad.porcentaje.toFixed(2)}%\n`);

        logger.info('ROTATIVO:');
        logger.info(`   Total mediciones: ${cobertura.rotativo.total}`);
        logger.info(`   Cambios de estado: ${cobertura.rotativo.cambios}\n`);

        // ============================================
        // PASO 5: PROCESAR TODAS LAS SESIONES
        // ============================================
        logger.info('='.repeat(100));
        logger.info('🔄 PASO 5: PROCESANDO TODAS LAS SESIONES\n');

        const inicioTodas = Date.now();

        let totalEventos = 0;

        for (const sessionId of resultadoSubida.sessionIds) {
            const resultado = await eventDetectorWithGPS.detectarYGuardarEventos(sessionId);
            totalEventos += resultado.guardados;
        }

        const duracionTodas = Date.now() - inicioTodas;

        logger.info(`✅ ${resultadoSubida.sessionIds.length} sesiones procesadas`);
        logger.info(`   Total eventos detectados: ${totalEventos}`);
        logger.info(`   Duración: ${duracionTodas}ms`);
        logger.info(`   Promedio: ${(duracionTodas / resultadoSubida.sessionIds.length).toFixed(0)}ms por sesión\n`);

        // ============================================
        // RESUMEN FINAL
        // ============================================
        logger.info('='.repeat(100));
        logger.info('📊 RESUMEN FINAL - FASE 3\n');

        logger.info('TIEMPOS:');
        logger.info(`   Subida: ${duracionSubida}ms`);
        logger.info(`   Correlación (1 sesión): ${duracionCorrelacion}ms`);
        logger.info(`   Eventos (1 sesión): ${duracionEventos}ms`);
        logger.info(`   Procesamiento completo (${resultadoSubida.sessionIds.length} sesiones): ${duracionTodas}ms`);
        logger.info(`   TOTAL: ${duracionSubida + duracionTodas}ms\n`);

        logger.info('DATOS PROCESADOS:');
        logger.info(`   GPS: ${resultadoSubida.estadisticas.gpsValido.toLocaleString()} válidas`);
        logger.info(`   ESTABILIDAD: ${resultadoSubida.estadisticas.estabilidadValida.toLocaleString()} válidas`);
        logger.info(`   ROTATIVO: ${resultadoSubida.estadisticas.rotativoValido.toLocaleString()} válidas`);
        logger.info(`   Eventos detectados: ${totalEventos.toLocaleString()}\n`);

        logger.info('='.repeat(100));
        logger.info('✅ FASE 3 COMPLETADA EXITOSAMENTE\n');

    } catch (error: any) {
        logger.error('\n❌ ERROR EN TEST:', error.message);
        logger.error(error.stack);
    } finally {
        await prisma.$disconnect();
    }
}

testFase3Completo();

