/**
 * 🔍 VERIFICAR: Segmentos de Clave 2 (Emergencia) para diagnóstico
 */

const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

const FECHA = '2025-12-07';
const ORG_ID = 'a5dfb0b4-c608-4a9e-b47b-d57a2e4d8c26';
const VEHICLE_ID = '57fb462e-129a-4d4b-b6d2-414deadc5ba6';

function formatearTiempoPanel(segundos) {
    if (segundos < 0) segundos = 0;
    const totalMinutes = Math.floor(segundos / 60);
    const days = Math.floor(totalMinutes / (24 * 60));
    const hours = Math.floor((totalMinutes % (24 * 60)) / 60);
    const minutes = totalMinutes % 60;
    return `${days}d:${hours.toString().padStart(2, '0')}h:${minutes.toString().padStart(2, '0')}m`;
}

async function verificar() {
    try {
        console.log('\n🔍 VERIFICANDO: Segmentos de Clave 2 (Emergencia)');
        console.log('='.repeat(80));
        console.log(`📅 Fecha: ${FECHA}`);
        console.log(`🚗 Vehicle ID: ${VEHICLE_ID}\n`);

        // 1. Buscar sesiones
        const dateFrom = new Date(FECHA);
        dateFrom.setUTCHours(0, 0, 0, 0);
        const dateToExclusive = new Date(FECHA);
        dateToExclusive.setUTCDate(dateToExclusive.getUTCDate() + 1);
        dateToExclusive.setUTCHours(0, 0, 0, 0);

        console.log(`   dateFrom: ${dateFrom.toISOString()}`);
        console.log(`   dateToExclusive: ${dateToExclusive.toISOString()}\n`);

        const sessions = await prisma.session.findMany({
            where: {
                organizationId: ORG_ID,
                vehicleId: VEHICLE_ID,
                AND: [
                    { startTime: { lt: dateToExclusive } },
                    {
                        OR: [
                            { endTime: null },
                            { endTime: { gt: dateFrom } }
                        ]
                    }
                ]
            },
            select: {
                id: true,
                startTime: true,
                endTime: true
            },
            orderBy: {
                startTime: 'asc'
            }
        });

        console.log(`📋 Sesiones encontradas: ${sessions.length}\n`);
        const sessionIds = sessions.map(s => s.id);

        // 2. Obtener TODOS los segmentos de Clave 2
        const allSegments = await prisma.operational_state_segments.findMany({
            where: {
                sessionId: { in: sessionIds },
                clave: 2
            },
            select: {
                id: true,
                sessionId: true,
                clave: true,
                startTime: true,
                endTime: true
            },
            orderBy: {
                startTime: 'asc'
            }
        });

        console.log(`📋 Segmentos de Clave 2 encontrados: ${allSegments.length}\n`);

        // 3. Mostrar cada segmento y calcular duración
        let totalSinRecorte = 0;
        let totalConRecorte = 0;

        allSegments.forEach((seg, idx) => {
            const segStart = seg.startTime;
            const segEnd = seg.endTime || seg.startTime;
            const durationSinRecorte = (segEnd.getTime() - segStart.getTime()) / 1000;
            totalSinRecorte += durationSinRecorte;

            // Recortar al día
            const clippedStart = segStart < dateFrom ? dateFrom : segStart;
            const clippedEnd = segEnd > dateToExclusive ? dateToExclusive : segEnd;
            const durationConRecorte = Math.max((clippedEnd.getTime() - clippedStart.getTime()) / 1000, 0);
            totalConRecorte += durationConRecorte;

            console.log(`   ${idx + 1}. Segmento ${seg.id}`);
            console.log(`      Session: ${seg.sessionId}`);
            console.log(`      Start: ${segStart.toISOString()}`);
            console.log(`      End: ${segEnd.toISOString()}`);
            console.log(`      Duración sin recorte: ${formatearTiempoPanel(durationSinRecorte)} (${Math.round(durationSinRecorte)}s)`);
            console.log(`      Duración con recorte: ${formatearTiempoPanel(durationConRecorte)} (${Math.round(durationConRecorte)}s)`);
            console.log(`      Clipped Start: ${clippedStart.toISOString()}`);
            console.log(`      Clipped End: ${clippedEnd.toISOString()}`);
            console.log('');
        });

        // 4. Resumen
        console.log('📊 RESUMEN:');
        console.log('='.repeat(80));
        console.log(`   Total sin recorte: ${formatearTiempoPanel(totalSinRecorte)} (${Math.round(totalSinRecorte)}s)`);
        console.log(`   Total con recorte: ${formatearTiempoPanel(totalConRecorte)} (${Math.round(totalConRecorte)}s)`);
        console.log(`   Esperado (del script anterior): 352s = 0d:00h:05m`);
        console.log(`   Calculado por backend: 238s = 0d:00h:03m`);
        console.log(`   Diferencia: ${Math.round(totalConRecorte - 238)}s\n`);

        // 5. Verificar si hay segmentos que se solapan con el rango pero no se están contando
        const segmentsInRange = allSegments.filter(seg => {
            const segStart = seg.startTime;
            const segEnd = seg.endTime || seg.startTime;
            return segStart < dateToExclusive && segEnd > dateFrom;
        });

        console.log(`📋 Segmentos que se solapan con el rango: ${segmentsInRange.length}`);
        if (segmentsInRange.length !== allSegments.length) {
            console.log(`   ⚠️ Hay ${allSegments.length - segmentsInRange.length} segmentos que NO se solapan`);
        }

    } catch (error) {
        console.error('❌ Error:', error);
    } finally {
        await prisma.$disconnect();
    }
}

verificar();
