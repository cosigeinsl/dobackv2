/**
 * Script de Validación de Categorización de Eventos
 * 
 * Analiza eventos existentes en la base de datos para detectar:
 * 1. Eventos con múltiples categorías (separadas por comas)
 * 2. Eventos duplicados en el mismo segundo
 * 3. Inconsistencias entre categorización y valores de SI/SIF/aceleraciones
 * 
 * Uso:
 *   npx ts-node scripts/analisis/validar-categorizacion-eventos.ts [sessionId]
 */

import { PrismaClient } from '@prisma/client';
import { createLogger } from '../../backend/src/utils/logger';

const prisma = new PrismaClient();
const logger = createLogger('ValidarCategorizacionEventos');

interface EventoAnalisis {
    id: string;
    session_id: string;
    timestamp: Date;
    type: string;
    severity: string | null;
    details: any;
    lat: number | null;
    lon: number | null;
}

interface ProblemaDetectado {
    tipo: 'MULTIPLES_CATEGORIAS' | 'DUPLICADO_SEGUNDO' | 'INCONSISTENCIA_VALORES';
    eventoId: string;
    sessionId: string;
    timestamp: Date;
    descripcion: string;
    datos: any;
}

/**
 * Analiza eventos de una sesión específica o todas las sesiones
 */
async function analizarEventos(sessionId?: string): Promise<void> {
    logger.info(`🔍 Iniciando análisis de categorización de eventos${sessionId ? ` para sesión ${sessionId}` : ' (todas las sesiones)'}`);

    // Obtener eventos
    const whereClause = sessionId ? { session_id: sessionId } : {};
    const eventos = await prisma.stability_events.findMany({
        where: whereClause,
        orderBy: [
            { session_id: 'asc' },
            { timestamp: 'asc' }
        ],
        select: {
            id: true,
            session_id: true,
            timestamp: true,
            type: true,
            severity: true,
            details: true,
            lat: true,
            lon: true
        }
    }) as EventoAnalisis[];

    logger.info(`📊 Total de eventos a analizar: ${eventos.length}`);

    const problemas: ProblemaDetectado[] = [];

    // 1. Detectar eventos con múltiples categorías
    logger.info('🔍 Analizando eventos con múltiples categorías...');
    const eventosMultiplesCategorias = eventos.filter(e => e.type.includes(','));
    logger.info(`   Encontrados ${eventosMultiplesCategorias.length} eventos con múltiples categorías`);

    for (const evento of eventosMultiplesCategorias) {
        const tipos = evento.type.split(',').map(t => t.trim());
        problemas.push({
            tipo: 'MULTIPLES_CATEGORIAS',
            eventoId: evento.id,
            sessionId: evento.session_id,
            timestamp: evento.timestamp,
            descripcion: `Evento con ${tipos.length} categorías: ${evento.type}`,
            datos: {
                tipos: tipos,
                cantidad: tipos.length
            }
        });
    }

    // 2. Detectar eventos duplicados en el mismo segundo
    logger.info('🔍 Analizando eventos duplicados en el mismo segundo...');
    const eventosPorSegundo = new Map<string, EventoAnalisis[]>();

    for (const evento of eventos) {
        // Redondear timestamp al segundo
        const timestampRedondeado = new Date(evento.timestamp);
        timestampRedondeado.setMilliseconds(0);
        const segundoKey = `${evento.session_id}_${timestampRedondeado.toISOString()}`;

        if (!eventosPorSegundo.has(segundoKey)) {
            eventosPorSegundo.set(segundoKey, []);
        }
        eventosPorSegundo.get(segundoKey)!.push(evento);
    }

    let eventosDuplicados = 0;
    for (const [segundoKey, eventosDelSegundo] of eventosPorSegundo.entries()) {
        if (eventosDelSegundo.length > 1) {
            eventosDuplicados += eventosDelSegundo.length - 1; // -1 porque uno es válido
            
            for (let i = 1; i < eventosDelSegundo.length; i++) {
                const evento = eventosDelSegundo[i];
                problemas.push({
                    tipo: 'DUPLICADO_SEGUNDO',
                    eventoId: evento.id,
                    sessionId: evento.session_id,
                    timestamp: evento.timestamp,
                    descripcion: `${eventosDelSegundo.length} eventos en el mismo segundo (${timestampRedondeado.toISOString()})`,
                    datos: {
                        eventosEnSegundo: eventosDelSegundo.map(e => ({
                            id: e.id,
                            type: e.type,
                            severity: e.severity
                        })),
                        timestampRedondeado: timestampRedondeado.toISOString()
                    }
                });
            }
        }
    }
    logger.info(`   Encontrados ${eventosDuplicados} eventos duplicados en el mismo segundo`);

    // 3. Validar consistencia entre categorización y valores
    logger.info('🔍 Validando consistencia entre categorización y valores...');
    let inconsistencias = 0;

    for (const evento of eventos) {
        const detalles = evento.details as any;
        const si = detalles?.si ?? detalles?.valores?.si ?? detalles?.si_clamped ?? null;
        const sif = detalles?.sif ?? detalles?.valores?.sif ?? null;
        const ax = detalles?.ax ?? detalles?.valores?.ax ?? null;
        const ay = detalles?.ay ?? detalles?.valores?.ay ?? null;
        const gx = detalles?.gx ?? detalles?.valores?.gx ?? null;
        const roll = detalles?.roll ?? detalles?.valores?.roll ?? null;

        if (si === null) {
            continue; // No se puede validar sin SI
        }

        const tipo = evento.type.toUpperCase();
        const problemasTipo: string[] = [];

        // Validar VUELCO_FRONTAL_CRITICO (debe tener SIF < 0.17)
        if (tipo.includes('VUELCO_FRONTAL_CRITICO')) {
            if (sif === null || sif >= 0.17) {
                problemasTipo.push(`VUELCO_FRONTAL_CRITICO requiere SIF < 0.17, pero SIF=${sif}`);
            }
        }

        // Validar VUELCO_CRITICO (debe tener SI < 0.17)
        if (tipo.includes('VUELCO_CRITICO') && !tipo.includes('FRONTAL')) {
            if (si >= 0.17) {
                problemasTipo.push(`VUELCO_CRITICO requiere SI < 0.17, pero SI=${si}`);
            }
        }

        // Validar VUELCO_INMINENTE (debe tener SI < 0.10)
        if (tipo.includes('VUELCO_INMINENTE')) {
            if (si >= 0.10) {
                problemasTipo.push(`VUELCO_INMINENTE requiere SI < 0.10, pero SI=${si}`);
            }
        }

        // Validar DERIVA_PELIGROSA (debe tener |gx| > 45)
        if (tipo.includes('DERIVA_PELIGROSA')) {
            if (gx === null || Math.abs(gx) <= 45) {
                problemasTipo.push(`DERIVA_PELIGROSA requiere |gx| > 45, pero gx=${gx}`);
            }
        }

        // Validar FRENADA_SEVERA (debe tener ay < -5.0)
        if (tipo.includes('FRENADA_SEVERA')) {
            if (ay === null || ay >= -5.0) {
                problemasTipo.push(`FRENADA_SEVERA requiere ay < -5.0, pero ay=${ay}`);
            }
        }

        // Validar ACELERACION_SEVERA (debe tener ay > 5.0)
        if (tipo.includes('ACELERACION_SEVERA')) {
            if (ay === null || ay <= 5.0) {
                problemasTipo.push(`ACELERACION_SEVERA requiere ay > 5.0, pero ay=${ay}`);
            }
        }

        // Validar RIESGO_VUELCO (debe tener SI < 0.30)
        if (tipo.includes('RIESGO_VUELCO')) {
            if (si >= 0.30) {
                problemasTipo.push(`RIESGO_VUELCO requiere SI < 0.30, pero SI=${si}`);
            }
        }

        if (problemasTipo.length > 0) {
            inconsistencias++;
            problemas.push({
                tipo: 'INCONSISTENCIA_VALORES',
                eventoId: evento.id,
                sessionId: evento.session_id,
                timestamp: evento.timestamp,
                descripcion: `Inconsistencias en valores: ${problemasTipo.join('; ')}`,
                datos: {
                    tipo: evento.type,
                    si,
                    sif,
                    ax,
                    ay,
                    gx,
                    roll,
                    problemas: problemasTipo
                }
            });
        }
    }
    logger.info(`   Encontradas ${inconsistencias} inconsistencias entre categorización y valores`);

    // Generar reporte
    logger.info('\n📊 RESUMEN DE ANÁLISIS:');
    logger.info(`   Total eventos analizados: ${eventos.length}`);
    logger.info(`   Eventos con múltiples categorías: ${eventosMultiplesCategorias.length}`);
    logger.info(`   Eventos duplicados en mismo segundo: ${eventosDuplicados}`);
    logger.info(`   Inconsistencias valores: ${inconsistencias}`);
    logger.info(`   Total problemas detectados: ${problemas.length}`);

    // Agrupar problemas por tipo
    const problemasPorTipo = problemas.reduce((acc, p) => {
        acc[p.tipo] = (acc[p.tipo] || 0) + 1;
        return acc;
    }, {} as Record<string, number>);

    logger.info('\n📋 PROBLEMAS POR TIPO:');
    for (const [tipo, cantidad] of Object.entries(problemasPorTipo)) {
        logger.info(`   ${tipo}: ${cantidad}`);
    }

    // Mostrar ejemplos de problemas
    if (problemas.length > 0) {
        logger.info('\n🔍 EJEMPLOS DE PROBLEMAS:');
        const ejemplos = problemas.slice(0, 10);
        for (const problema of ejemplos) {
            logger.info(`   [${problema.tipo}] ${problema.descripcion}`);
            logger.info(`      Evento: ${problema.eventoId.substring(0, 8)}...`);
            logger.info(`      Sesión: ${problema.sessionId.substring(0, 8)}...`);
            logger.info(`      Timestamp: ${problema.timestamp.toISOString()}`);
        }
        if (problemas.length > 10) {
            logger.info(`   ... y ${problemas.length - 10} problemas más`);
        }
    }

    // Guardar reporte en archivo JSON
    const reporte = {
        fechaAnalisis: new Date().toISOString(),
        sessionId: sessionId || 'TODAS',
        totalEventos: eventos.length,
        resumen: {
            eventosMultiplesCategorias: eventosMultiplesCategorias.length,
            eventosDuplicados: eventosDuplicados,
            inconsistencias: inconsistencias,
            totalProblemas: problemas.length
        },
        problemasPorTipo,
        problemas: problemas.slice(0, 100) // Limitar a 100 para no hacer el archivo muy grande
    };

    const fs = require('fs');
    const path = require('path');
    const reportePath = path.join(__dirname, '../../temp/validacion-categorizacion-eventos.json');
    fs.mkdirSync(path.dirname(reportePath), { recursive: true });
    fs.writeFileSync(reportePath, JSON.stringify(reporte, null, 2));
    logger.info(`\n💾 Reporte guardado en: ${reportePath}`);
}

/**
 * Función principal
 */
async function main() {
    try {
        const sessionId = process.argv[2]; // Opcional: sessionId como argumento
        await analizarEventos(sessionId);
    } catch (error: any) {
        logger.error('❌ Error en análisis:', error);
        process.exit(1);
    } finally {
        await prisma.$disconnect();
    }
}

// Ejecutar si se llama directamente
if (require.main === module) {
    main();
}

export { analizarEventos };
