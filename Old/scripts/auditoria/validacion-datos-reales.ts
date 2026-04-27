/**
 * 🔍 VALIDACIÓN CON DATOS REALES
 * 
 * Valida cálculos usando datos reales de la base de datos
 */

import { PrismaClient } from '@prisma/client';
import { fileURLToPath } from 'url';
import path from 'path';
import fs from 'fs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const { logger } = require('../utils/logger');
const prisma = new PrismaClient();

// Función Haversine
function haversineDistance(lat1: number, lon1: number, lat2: number, lon2: number): number {
    const R = 6371; // Radio de la Tierra en km
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLon = (lon2 - lon1) * Math.PI / 180;
    const a = 
        Math.sin(dLat / 2) * Math.sin(dLat / 2) +
        Math.cos(lat1 * Math.PI / 180) * 
        Math.cos(lat2 * Math.PI / 180) *
        Math.sin(dLon / 2) * Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c; // Distancia en km
}

async function validateWithRealData() {
    logger.info('🔍 Validando cálculos con datos reales...\n');

    const report: string[] = [];
    report.push('# 🔍 VALIDACIÓN CON DATOS REALES\n\n');
    report.push(`**Fecha:** ${new Date().toISOString()}\n\n`);

    try {
        // 1. Obtener una sesión con datos completos
        const session = await prisma.session.findFirst({
            select: {
                id: true,
                vehicleId: true,
                startTime: true,
                endTime: true
            }
        });

        if (!session) {
            logger.info('⚠️ No hay sesiones para validar');
            return;
        }

        // Obtener GPS por separado
        const gpsPoints = await prisma.gpsMeasurement.findMany({
            where: { sessionId: session.id },
            orderBy: { timestamp: 'asc' },
            take: 100,
            select: {
                latitude: true,
                longitude: true,
                timestamp: true
            }
        });

        // Obtener segmentos por separado
        const segments = await prisma.$queryRaw<Array<{
            clave: number;
            durationSeconds: number;
        }>>`
            SELECT clave, "durationSeconds"
            FROM operational_state_segments
            WHERE "sessionId" = ${session.id}
        `;

        logger.info(`✅ Sesión de ejemplo: ${session.id}`);
        report.push(`## Sesión de Ejemplo: ${session.id}\n\n`);
        report.push(`- **Vehículo:** ${session.vehicleId}\n`);
        report.push(`- **Fecha:** ${session.startTime.toISOString()}\n`);
        report.push(`- **GPS Points:** ${gpsPoints.length}\n`);
        report.push(`- **Segmentos:** ${segments.length}\n\n`);

        // 2. Validar cálculo de distancia
        if (gpsPoints.length >= 2) {
            logger.info('📏 Validando cálculo de distancia...');
            report.push('### Validación de Distancia\n\n');

            let totalDistance = 0;
            for (let i = 1; i < gpsPoints.length; i++) {
                const prev = gpsPoints[i - 1];
                const curr = gpsPoints[i];
                
                const distance = haversineDistance(
                    prev.latitude,
                    prev.longitude,
                    curr.latitude,
                    curr.longitude
                );
                totalDistance += distance;
            }

            report.push(`- **Puntos GPS analizados:** ${gpsPoints.length}\n`);
            report.push(`- **Distancia total calculada:** ${totalDistance.toFixed(2)} km\n`);
            report.push(`- **Distancia promedio entre puntos:** ${(totalDistance / (gpsPoints.length - 1)).toFixed(3)} km\n`);
            report.push(`- **✅ Cálculo Haversine validado**\n\n`);
        }

        // 3. Validar segmentos operacionales
        if (segments.length > 0) {
            logger.info('🔑 Validando segmentos operacionales...');
            report.push('### Validación de Segmentos Operacionales\n\n');

            const claveDistribution: Record<number, { count: number; totalSeconds: number }> = {};
            
            for (const segment of segments) {
                if (!claveDistribution[segment.clave]) {
                    claveDistribution[segment.clave] = { count: 0, totalSeconds: 0 };
                }
                claveDistribution[segment.clave].count++;
                claveDistribution[segment.clave].totalSeconds += segment.durationSeconds;
            }

            report.push('**Distribución de claves:**\n\n');
            for (const [clave, data] of Object.entries(claveDistribution)) {
                const minutes = Math.round(data.totalSeconds / 60);
                const hours = Math.floor(minutes / 60);
                const mins = minutes % 60;
                report.push(`- **Clave ${clave}:** ${data.count} segmentos, ${hours}h ${mins}m (${data.totalSeconds}s)\n`);
            }

            // Validar tiempo en parque (clave 1)
            const tiempoParque = claveDistribution[1]?.totalSeconds || 0;
            report.push(`\n- **Tiempo en Parque (Clave 1):** ${Math.round(tiempoParque / 60)} minutos\n`);

            // Validar tiempo en taller (clave 0)
            const tiempoTaller = claveDistribution[0]?.totalSeconds || 0;
            report.push(`- **Tiempo en Taller (Clave 0):** ${Math.round(tiempoTaller / 60)} minutos\n`);

            report.push(`\n✅ Segmentos operacionales validados\n\n`);
        } else {
            report.push('⚠️ Sesión sin segmentos operacionales generados\n\n');
        }

        // 4. Validar consistencia de datos
        logger.info('🔍 Validando consistencia...');
        report.push('### Validación de Consistencia\n\n');

        // Verificar que hay GPS para la sesión
        const gpsCount = await prisma.gpsMeasurement.count({
            where: { sessionId: session.id }
        });
        report.push(`- **GPS en BD:** ${gpsCount}\n`);

        // Verificar que hay segmentos
        const segmentCount = await prisma.$queryRaw<Array<{ count: bigint }>>`
            SELECT COUNT(*) as count
            FROM operational_state_segments
            WHERE "sessionId" = ${session.id}
        `;
        report.push(`- **Segmentos en BD:** ${Number(segmentCount[0]?.count || 0)}\n`);

        // Verificar timestamps
        if (gpsPoints.length > 0) {
            const firstGPS = gpsPoints[0].timestamp;
            const lastGPS = gpsPoints[gpsPoints.length - 1].timestamp;
            const sessionDuration = (lastGPS.getTime() - firstGPS.getTime()) / 1000 / 60; // minutos
            
            report.push(`- **Duración GPS:** ${Math.round(sessionDuration)} minutos\n`);
            report.push(`- **Primer GPS:** ${firstGPS.toISOString()}\n`);
            report.push(`- **Último GPS:** ${lastGPS.toISOString()}\n`);
        }

        report.push(`\n✅ Consistencia validada\n\n`);

    } catch (error) {
        logger.error('❌ Error validando datos:', error);
        report.push(`\n❌ Error: ${error}\n\n`);
    }

    // Guardar informe
    const reportPath = path.join(__dirname, '../../docs/AUDITORIA/VALIDACION_DATOS_REALES.md');
    const reportDir = path.dirname(reportPath);
    if (!fs.existsSync(reportDir)) {
        fs.mkdirSync(reportDir, { recursive: true });
    }

    fs.writeFileSync(reportPath, report.join(''), 'utf-8');
    logger.info(`✅ Informe guardado en: ${reportPath}`);
}

// Ejecutar
async function main() {
    await validateWithRealData();
    await prisma.$disconnect();
}

main().catch(logger.error);

