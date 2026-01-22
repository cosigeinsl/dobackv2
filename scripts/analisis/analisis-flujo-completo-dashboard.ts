/**
 * 🔍 ANÁLISIS EXHAUSTIVO DEL FLUJO COMPLETO
 * 
 * Analiza todo el flujo desde la subida hasta la visualización:
 * 1. Eventos guardados en BD
 * 2. Clasificación por severity guardada
 * 3. Reclasificación por SI en dashboard
 * 4. Comparación de métricas
 * 
 * Uso: npx ts-node scripts/analisis/analisis-flujo-completo-dashboard.ts
 */

import { PrismaClient, Prisma } from '@prisma/client';

// Función normalizeSI copiada para evitar problemas de importación
function normalizeSI(rawSi: unknown): number | null {
    if (rawSi === null || rawSi === undefined) return null;
    
    const value = Number(rawSi);
    if (!Number.isFinite(value) || value < 0) return null;

    // Valores muy pequeños (0.009 → 0.9) se escalan
    if (value > 0 && value < 0.2) {
        const scaled = value * 100;
        if (scaled <= 1.2) {
            return Math.min(Math.max(scaled, 0), 1);
        }
    }

    // Valores como porcentajes (90 → 0.9)
    if (value > 1 && value <= 120) {
        return Math.min(Math.max(value / 100, 0), 1);
    }

    return Math.min(Math.max(value, 0), 1);
}

const prisma = new PrismaClient();

interface EventAnalysis {
    id: string;
    sessionId: string;
    timestamp: Date;
    severity: string | null;
    rawSi: number | null;
    normalizedSi: number | null;
    classifiedBySeverity: 'grave' | 'moderada' | 'leve';
    classifiedBySi: 'grave' | 'moderada' | 'leve' | 'fuera_rango' | 'sin_si';
    details: any;
}

const SEVERITY_THRESHOLDS = {
    GRAVE_MAX: 0.20,
    MODERADA_MAX: 0.35,
    LEVE_MAX: 0.50
};

function classifyBySi(si: number | null): 'grave' | 'moderada' | 'leve' | 'fuera_rango' | 'sin_si' {
    if (si === null || si === undefined || isNaN(si) || si === 0) {
        return 'sin_si';
    }
    
    if (si > 0.50) {
        return 'fuera_rango';
    }
    
    if (si <= SEVERITY_THRESHOLDS.GRAVE_MAX) {
        return 'grave';
    }
    
    if (si <= SEVERITY_THRESHOLDS.MODERADA_MAX) {
        return 'moderada';
    }
    
    return 'leve';
}

function classifyBySeverityString(severity: string | null): 'grave' | 'moderada' | 'leve' {
    if (!severity) return 'leve';
    
    const normalized = severity
        .normalize('NFD')
        .replace(/\p{Diacritic}/gu, '')
        .toLowerCase()
        .trim();
    
    if (
        normalized.includes('grave') ||
        normalized.includes('critica') ||
        normalized.includes('critical') ||
        normalized === 'g'
    ) {
        return 'grave';
    }
    
    if (
        normalized.includes('moderada') ||
        normalized.includes('moderado') ||
        normalized.includes('moderate') ||
        normalized === 'm'
    ) {
        return 'moderada';
    }
    
    return 'leve';
}

async function analyzeFlow() {
    console.log('🔍 INICIANDO ANÁLISIS EXHAUSTIVO DEL FLUJO COMPLETO\n');
    console.log('='.repeat(80));
    
    try {
        // 1. Buscar vehículo DOBACK028
        const vehicle = await prisma.vehicle.findFirst({
            where: {
                identifier: 'DOBACK028'
            }
        });
        
        if (!vehicle) {
            console.error('❌ Vehículo DOBACK028 no encontrado');
            return;
        }
        
        console.log(`✅ Vehículo encontrado: ${vehicle.name} (${vehicle.identifier})`);
        console.log(`   ID: ${vehicle.id}\n`);
        
        // 2. Buscar sesiones del 2025-12-07
        const dateFrom = new Date('2025-12-07T00:00:00Z');
        const dateTo = new Date('2025-12-08T00:00:00Z');
        
        const sessions = await prisma.session.findMany({
            where: {
                vehicleId: vehicle.id,
                startTime: {
                    gte: dateFrom,
                    lt: dateTo
                }
            },
            orderBy: {
                startTime: 'asc'
            }
        });
        
        console.log(`📊 Sesiones encontradas: ${sessions.length}`);
        sessions.forEach((s, i) => {
            console.log(`   ${i + 1}. ${s.id.substring(0, 8)}... - ${s.startTime.toISOString()}`);
        });
        console.log();
        
        if (sessions.length === 0) {
            console.error('❌ No se encontraron sesiones para el 2025-12-07');
            return;
        }
        
        const sessionIds = sessions.map(s => s.id);
        
        // 3. Obtener TODOS los eventos de estabilidad
        const allEvents = await prisma.stability_events.findMany({
            where: {
                session_id: { in: sessionIds }
            },
            orderBy: {
                timestamp: 'asc'
            }
        });
        
        console.log(`📦 Total de eventos en BD: ${allEvents.length}\n`);
        
        // 4. Analizar cada evento
        const analysis: EventAnalysis[] = [];
        const countsBySeverity: Record<string, number> = {
            GRAVE: 0,
            MODERADA: 0,
            LEVE: 0,
            null: 0
        };
        
        const countsBySiClassification: Record<string, number> = {
            grave: 0,
            moderada: 0,
            leve: 0,
            fuera_rango: 0,
            sin_si: 0
        };
        
        const countsBySeverityString: Record<string, number> = {
            grave: 0,
            moderada: 0,
            leve: 0
        };
        
        for (const event of allEvents) {
            // Extraer SI
            const details = event.details as any;
            const rawSi = details?.si ?? details?.valores?.si ?? null;
            const normalizedSi = normalizeSI(rawSi);
            
            // Clasificación por severity guardada
            const classifiedBySeverity = classifyBySeverityString(event.severity);
            
            // Clasificación por SI
            const classifiedBySi = classifyBySi(normalizedSi);
            
            analysis.push({
                id: event.id,
                sessionId: event.session_id,
                timestamp: event.timestamp,
                severity: event.severity,
                rawSi: rawSi ? Number(rawSi) : null,
                normalizedSi,
                classifiedBySeverity,
                classifiedBySi,
                details
            });
            
            // Contar por severity guardada
            if (event.severity) {
                const upper = event.severity.toUpperCase();
                if (upper.includes('GRAVE') || upper.includes('CRITIC')) {
                    countsBySeverity.GRAVE++;
                } else if (upper.includes('MODERAD')) {
                    countsBySeverity.MODERADA++;
                } else {
                    countsBySeverity.LEVE++;
                }
            } else {
                countsBySeverity.null++;
            }
            
            // Contar por clasificación SI
            countsBySiClassification[classifiedBySi]++;
            
            // Contar por severity string normalizado
            countsBySeverityString[classifiedBySeverity]++;
        }
        
        // 5. Mostrar resumen
        console.log('='.repeat(80));
        console.log('📊 RESUMEN DE CLASIFICACIÓN\n');
        
        console.log('Por SEVERITY guardada en BD:');
        console.log(`   GRAVE: ${countsBySeverity.GRAVE}`);
        console.log(`   MODERADA: ${countsBySeverity.MODERADA}`);
        console.log(`   LEVE: ${countsBySeverity.LEVE}`);
        console.log(`   NULL: ${countsBySeverity.null}`);
        console.log();
        
        console.log('Por SEVERITY string normalizado:');
        console.log(`   grave: ${countsBySeverityString.grave}`);
        console.log(`   moderada: ${countsBySeverityString.moderada}`);
        console.log(`   leve: ${countsBySeverityString.leve}`);
        console.log();
        
        console.log('Por SI (clasificación del dashboard):');
        console.log(`   grave: ${countsBySiClassification.grave}`);
        console.log(`   moderada: ${countsBySiClassification.moderada}`);
        console.log(`   leve: ${countsBySiClassification.leve}`);
        console.log(`   fuera_rango (SI > 0.50): ${countsBySiClassification.fuera_rango}`);
        console.log(`   sin_si: ${countsBySiClassification.sin_si}`);
        console.log();
        
        // 6. Comparar con lo que muestra el dashboard
        console.log('='.repeat(80));
        console.log('🔍 COMPARACIÓN CON DASHBOARD\n');
        
        // Dashboard muestra solo eventos con SI válido y SI <= 0.50
        const dashboardTotal = countsBySiClassification.grave + 
                              countsBySiClassification.moderada + 
                              countsBySiClassification.leve;
        
        console.log(`Dashboard debería mostrar:`);
        console.log(`   Graves: ${countsBySiClassification.grave}`);
        console.log(`   Moderadas: ${countsBySiClassification.moderada}`);
        console.log(`   Leves: ${countsBySiClassification.leve}`);
        console.log(`   Total: ${dashboardTotal}`);
        console.log();
        
        console.log(`Backend de subida reportó:`);
        console.log(`   GRAVE: 35`);
        console.log(`   MODERADA: 163`);
        console.log(`   LEVE: 29691`);
        console.log(`   Total: 29889`);
        console.log();
        
        console.log(`Dashboard muestra:`);
        console.log(`   Graves: 0`);
        console.log(`   Moderadas: 64`);
        console.log(`   Leves: 265`);
        console.log(`   Total: 329`);
        console.log();
        
        // 7. Análisis de discrepancias
        console.log('='.repeat(80));
        console.log('⚠️ DISCREPANCIAS DETECTADAS\n');
        
        const discrepancyGrave = countsBySiClassification.grave - 0;
        const discrepancyModerada = countsBySiClassification.moderada - 64;
        const discrepancyLeve = countsBySiClassification.leve - 265;
        
        console.log(`Graves: BD tiene ${countsBySiClassification.grave}, Dashboard muestra 0 (diferencia: ${discrepancyGrave})`);
        console.log(`Moderadas: BD tiene ${countsBySiClassification.moderada}, Dashboard muestra 64 (diferencia: ${discrepancyModerada})`);
        console.log(`Leves: BD tiene ${countsBySiClassification.leve}, Dashboard muestra 265 (diferencia: ${discrepancyLeve})`);
        console.log();
        
        // 8. Análisis detallado de eventos sin SI
        const eventsWithoutSi = analysis.filter(e => e.classifiedBySi === 'sin_si');
        const eventsOutOfRange = analysis.filter(e => e.classifiedBySi === 'fuera_rango');
        
        console.log('='.repeat(80));
        console.log('📋 ANÁLISIS DETALLADO\n');
        
        console.log(`Eventos sin SI válido: ${eventsWithoutSi.length}`);
        if (eventsWithoutSi.length > 0) {
            const severityBreakdown = eventsWithoutSi.reduce((acc, e) => {
                acc[e.classifiedBySeverity] = (acc[e.classifiedBySeverity] || 0) + 1;
                return acc;
            }, {} as Record<string, number>);
            
            console.log('   Desglose por severity guardada:');
            Object.entries(severityBreakdown).forEach(([sev, count]) => {
                console.log(`     ${sev}: ${count}`);
            });
        }
        console.log();
        
        console.log(`Eventos con SI > 0.50 (fuera de rango): ${eventsOutOfRange.length}`);
        if (eventsOutOfRange.length > 0) {
            const siValues = eventsOutOfRange.map(e => e.normalizedSi).filter(si => si !== null) as number[];
            if (siValues.length > 0) {
                console.log(`   SI mínimo: ${Math.min(...siValues).toFixed(4)}`);
                console.log(`   SI máximo: ${Math.max(...siValues).toFixed(4)}`);
                console.log(`   SI promedio: ${(siValues.reduce((a, b) => a + b, 0) / siValues.length).toFixed(4)}`);
            }
        }
        console.log();
        
        // 9. Muestra de eventos problemáticos
        console.log('='.repeat(80));
        console.log('🔍 MUESTRA DE EVENTOS (primeros 20)\n');
        
        const sampleEvents = analysis.slice(0, 20);
        console.log('ID (corto) | Severity BD | SI raw | SI norm | Clasif SI | Clasif Severity');
        console.log('-'.repeat(80));
        
        sampleEvents.forEach(e => {
            const idShort = e.id.substring(0, 8);
            const severityBd = e.severity || 'NULL';
            const siRaw = e.rawSi !== null ? e.rawSi.toFixed(4) : 'NULL';
            const siNorm = e.normalizedSi !== null ? e.normalizedSi.toFixed(4) : 'NULL';
            
            console.log(
                `${idShort}... | ${severityBd.padEnd(12)} | ${siRaw.padEnd(7)} | ${siNorm.padEnd(8)} | ${e.classifiedBySi.padEnd(10)} | ${e.classifiedBySeverity}`
            );
        });
        console.log();
        
        // 10. Verificar consulta del dashboard
        console.log('='.repeat(80));
        console.log('🔍 VERIFICANDO CONSULTA DEL DASHBOARD\n');
        
        // Simular la consulta que hace UnifiedMetricsService
        const dashboardQuery = await prisma.$queryRaw<Array<{
            total: bigint;
            grave: bigint;
            moderada: bigint;
            leve: bigint;
        }>>`
            WITH events_with_si AS (
                SELECT 
                    se.id,
                    se.severity,
                    COALESCE(
                        NULLIF(se.details->>'si', '')::numeric,
                        NULLIF(se.details#>>'{valores,si}', '')::numeric
                    ) as raw_si
                FROM stability_events se
                JOIN "Session" s ON se."session_id" = s.id
                WHERE se."session_id" = ANY(ARRAY[${Prisma.join(sessionIds.map(id => Prisma.sql`${id}`), ', ')}]::text[])
            ),
            classified AS (
                SELECT
                    id,
                    severity,
                    raw_si,
                    CASE
                        WHEN raw_si IS NOT NULL 
                             AND raw_si > 0 
                             AND raw_si <= 1 THEN
                            CASE
                                WHEN raw_si <= 0.20 THEN 'grave'
                                WHEN raw_si <= 0.35 THEN 'moderada'
                                ELSE 'leve'
                            END
                        WHEN raw_si IS NOT NULL 
                             AND raw_si > 1 
                             AND raw_si <= 120 THEN
                            CASE
                                WHEN raw_si / 100 <= 0.20 THEN 'grave'
                                WHEN raw_si / 100 <= 0.35 THEN 'moderada'
                                ELSE 'leve'
                            END
                        WHEN raw_si IS NOT NULL 
                             AND raw_si > 0 
                             AND raw_si < 0.2 THEN
                            CASE
                                WHEN raw_si * 100 <= 0.20 THEN 'grave'
                                WHEN raw_si * 100 <= 0.35 THEN 'moderada'
                                ELSE 'leve'
                            END
                        WHEN UPPER(COALESCE(severity, '')) IN ('CRÍTICA', 'CRITICA', 'GRAVE', 'G', 'CRITICAL', 'HIGH') THEN 'grave'
                        WHEN UPPER(COALESCE(severity, '')) IN ('MODERADA', 'MODERADO', 'M', 'MODERATE', 'MEDIUM') THEN 'moderada'
                        ELSE 'leve'
                    END as classified_severity
                FROM events_with_si
            )
            SELECT
                COUNT(*)::bigint as total,
                SUM(CASE WHEN classified_severity = 'grave' THEN 1 ELSE 0 END)::bigint as grave,
                SUM(CASE WHEN classified_severity = 'moderada' THEN 1 ELSE 0 END)::bigint as moderada,
                SUM(CASE WHEN classified_severity = 'leve' THEN 1 ELSE 0 END)::bigint as leve
            FROM classified
        `;
        
        if (dashboardQuery.length > 0) {
            const result = dashboardQuery[0];
            console.log('Resultado de la consulta del dashboard:');
            console.log(`   Total: ${result.total}`);
            console.log(`   Grave: ${result.grave}`);
            console.log(`   Moderada: ${result.moderada}`);
            console.log(`   Leve: ${result.leve}`);
            console.log();
            
            console.log('Comparación:');
            console.log(`   Dashboard muestra: 0 graves, 64 moderadas, 265 leves`);
            console.log(`   Consulta devuelve: ${result.grave} graves, ${result.moderada} moderadas, ${result.leve} leves`);
        }
        
        console.log('='.repeat(80));
        console.log('✅ ANÁLISIS COMPLETADO\n');
        
    } catch (error) {
        console.error('❌ Error en análisis:', error);
        throw error;
    } finally {
        await prisma.$disconnect();
    }
}

// Ejecutar
analyzeFlow().catch(console.error);
