/**
 * Sanity report de negocio para el motor de velocidad (SE3.2).
 * Métricas: violaciones/100km, violaciones/hora, por rotativo/confirmation/roadType,
 * roadLimitReal vs finalLimit, top 10 sesiones por densidad, NOT_CONFIRMED por reasonCode.
 *
 * Usa el mismo filtro que validacion-motor-velocidad (analysisVersion + since).
 *
 * Uso:
 *   npm run sanity:report-motor-velocidad
 *   npm run sanity:report-motor-velocidad -- --all
 *   npm run sanity:report-motor-velocidad -- --since=24
 */

import * as path from 'path';
import * as fs from 'fs';
import './regenerar-env';
import { prisma } from '../lib/prisma';
import { logger } from '../utils/logger';
import { parseSpeedFilterArgs, buildSpeedFilterWhere } from './speed-filter-utils';

async function main() {
    const args = parseSpeedFilterArgs();
    const { where, since } = buildSpeedFilterWhere(args);

    if (!args.allHistorical) {
        logger.info(`Filtro: analysisVersion=SE3.2 y createdAt >= ${since.toISOString()} (últimas ${args.sinceHours}h)`);
    } else {
        logger.info('Modo --all: sin filtro (todo el histórico)');
    }

    const filterApplied = Object.keys(where).length > 0;

    const violations = await prisma.speedViolation.findMany({
        where: filterApplied ? where : undefined,
        select: {
            id: true,
            sessionId: true,
            violationType: true,
            ruleApplied: true,
            rotativoOn: true,
            confirmationStatus: true,
            roadType: true,
            speedLimit: true,
            limitSource: true,
            matchDistance: true,
            matchType: true,
            valhallaRoadClass: true,
            rawOsmTags: true,
            reasonCodes: true,
            timestamp: true,
            startTime: true,
            endTime: true,
            durationConsecutiveIntervalsSeconds: true
        }
    });

    if (violations.length === 0) {
        logger.info('No hay violaciones en la ventana. Ejecutar regeneración primero.');
        return;
    }

    const sessionIds = [...new Set(violations.map((v) => v.sessionId))];
    const sessions = await prisma.session.findMany({
        where: { id: { in: sessionIds } },
        select: {
            id: true,
            matcheddistance: true,
            matchedduration: true,
            startTime: true,
            endTime: true,
            organizationId: true
        }
    });

    // matcheddistance: metros. matchedduration: segundos (RouteProcessorService). Si null, usar endTime-startTime (ms→s)
    let totalKm = 0;
    let totalHours = 0;
    let sessionsWithDuration = 0;
    for (const s of sessions) {
        const distM = s.matcheddistance ?? 0;
        totalKm += distM / 1000;
        let durS = s.matchedduration ?? 0;
        if (durS <= 0 && s.startTime && s.endTime) {
            durS = (s.endTime.getTime() - s.startTime.getTime()) / 1000;
        }
        if (durS > 0) {
            totalHours += durS / 3600;
            sessionsWithDuration++;
        }
    }

    const violationsPer100km = totalKm > 0 ? (violations.length / totalKm) * 100 : 0;
    const violationsPerHour = totalHours > 0 ? violations.length / totalHours : 0;

    // Violaciones/100km por rotativoOn vs rotativoOff: sesiones con al menos 1 viol de cada tipo
    const sessionKm = new Map<string, number>();
    const sessionHours = new Map<string, number>();
    for (const s of sessions) {
        sessionKm.set(s.id, (s.matcheddistance ?? 0) / 1000);
        let durS = s.matchedduration ?? 0;
        if (durS <= 0 && s.startTime && s.endTime) durS = (s.endTime.getTime() - s.startTime.getTime()) / 1000;
        sessionHours.set(s.id, durS > 0 ? durS / 3600 : 0);
    }
    const sessionsWithRotOn = new Set<string>();
    const sessionsWithRotOff = new Set<string>();
    let violRotOn = 0;
    let violRotOff = 0;
    for (const v of violations) {
        if (v.rotativoOn) {
            violRotOn++;
            sessionsWithRotOn.add(v.sessionId);
        } else {
            violRotOff++;
            sessionsWithRotOff.add(v.sessionId);
        }
    }
    let kmRotOn = 0;
    let kmRotOff = 0;
    let hoursRotOn = 0;
    let hoursRotOff = 0;
    for (const sid of sessionsWithRotOn) {
        kmRotOn += sessionKm.get(sid) ?? 0;
        hoursRotOn += sessionHours.get(sid) ?? 0;
    }
    for (const sid of sessionsWithRotOff) {
        kmRotOff += sessionKm.get(sid) ?? 0;
        hoursRotOff += sessionHours.get(sid) ?? 0;
    }
    const per100kmRotOn = kmRotOn > 0 ? (violRotOn / kmRotOn) * 100 : 0;
    const per100kmRotOff = kmRotOff > 0 ? (violRotOff / kmRotOff) * 100 : 0;
    const perHourRotOn = hoursRotOn > 0 ? violRotOn / hoursRotOn : 0;
    const perHourRotOff = hoursRotOff > 0 ? violRotOff / hoursRotOff : 0;

    // Distribución roadLimitReal y finalLimit (speedLimit)
    const byRoadLimitReal: Record<number, number> = {};
    const byFinalLimit: Record<number, number> = {};
    for (const v of violations) {
        const raw = v.rawOsmTags as { roadLimitReal?: number } | null;
        const rlr = raw?.roadLimitReal;
        if (rlr != null && Number.isFinite(rlr)) {
            const k = Math.round(rlr);
            byRoadLimitReal[k] = (byRoadLimitReal[k] ?? 0) + 1;
        }
        const fl = v.speedLimit;
        if (fl != null && Number.isFinite(fl)) {
            const k = Math.round(fl);
            byFinalLimit[k] = (byFinalLimit[k] ?? 0) + 1;
        }
    }

    // Top 10 sesiones por densidad (violaciones/100km)
    const violationsBySession = new Map<string, number>();
    for (const v of violations) {
        violationsBySession.set(v.sessionId, (violationsBySession.get(v.sessionId) ?? 0) + 1);
    }
    const sessionDensities: Array<{ sessionId: string; violations: number; km: number; per100km: number }> = [];
    for (const [sid, count] of violationsBySession) {
        const km = sessionKm.get(sid) ?? 0;
        const per100km = km > 0 ? (count / km) * 100 : 0;
        sessionDensities.push({ sessionId: sid, violations: count, km, per100km });
    }
    sessionDensities.sort((a, b) => b.per100km - a.per100km);
    const top10Density = sessionDensities.slice(0, 10);

    // Buckets sesiones
    const buckets: Record<string, number> = { '1': 0, '2': 0, '3': 0, '4': 0, '5+': 0 };
    for (const [, count] of violationsBySession) {
        if (count === 1) buckets['1']++;
        else if (count === 2) buckets['2']++;
        else if (count === 3) buckets['3']++;
        else if (count === 4) buckets['4']++;
        else buckets['5+']++;
    }

    const pct = (n: number, tot: number) => ((n / tot) * 100).toFixed(1);

    logger.info('');
    logger.info('=== SANITY REPORT MOTOR VELOCIDAD (métricas de negocio) ===');
    logger.info(`Filtro: analysisVersion=SE3.2, createdAt >= ${since.toISOString()} (mismo que validacion)`);
    logger.info(`Total violaciones: ${violations.length}`);
    logger.info(`Sesiones distintas (con violaciones): ${violationsBySession.size}`);
    logger.info(`Total km (matcheddistance, metros→km): ${totalKm.toFixed(1)}`);
    logger.info(`Total horas: matchedduration (segundos) o endTime-startTime; sesiones con duración: ${sessionsWithDuration}/${sessions.length}`);
    logger.info(`  Total horas: ${totalHours.toFixed(1)}${totalHours === 0 ? ' (matchedduration null en BD; usar endTime-startTime si disponible)' : ''}`);
    if (totalHours === 0 && sessions.length > 0) {
        logger.warn('  ⚠️ BUG: totalHours=0 con sesiones. Verificar matchedduration en Session (RouteProcessorService).');
    }
    logger.info('');
    logger.info('--- Violaciones por 100 km / por hora ---');
    logger.info(`  Global: ${violationsPer100km.toFixed(1)} / 100 km, ${violationsPerHour.toFixed(1)} / hora`);
    logger.info(`  rotativoOn:  ${per100kmRotOn.toFixed(1)} / 100 km, ${perHourRotOn.toFixed(1)} / hora (${violRotOn} viol, ${kmRotOn.toFixed(1)} km)`);
    logger.info(`  rotativoOff: ${per100kmRotOff.toFixed(1)} / 100 km, ${perHourRotOff.toFixed(1)} / hora (${violRotOff} viol, ${kmRotOff.toFixed(1)} km)`);
    const ratioRotOff = per100kmRotOn > 0 ? per100kmRotOff / per100kmRotOn : 0;
    if (ratioRotOff > 1.2) {
        logger.info(`  ⚠️ rotativoOff más alto que rotativoOn (ratio ${ratioRotOff.toFixed(2)}). Revisar: ¿cliente conduce así o falsos positivos por límite bajo mal asignado?`);
    } else {
        logger.info(`  ✓ rotativoOff/rotativoOn ratio: ${ratioRotOff.toFixed(2)}`);
    }
    logger.info('');
    logger.info('--- Distribución roadLimitReal (límite OSM/vía) ---');
    if (Object.keys(byRoadLimitReal).length > 0) {
        for (const [k, c] of Object.entries(byRoadLimitReal).sort((a, b) => Number(a[0]) - Number(b[0]))) {
            logger.info(`  ${k} km/h: ${c} (${pct(c, violations.length)}%)`);
        }
    } else {
        logger.info('  (sin datos en rawOsmTags.roadLimitReal)');
    }
    logger.info('');
    logger.info('--- Distribución finalLimit (speedLimit aplicado) ---');
    for (const [k, c] of Object.entries(byFinalLimit).sort((a, b) => Number(a[0]) - Number(b[0]))) {
        logger.info(`  ${k} km/h: ${c} (${pct(c, violations.length)}%)`);
    }
    logger.info('');
    logger.info('--- Por rotativoOn ---');
    logger.info(`  rotativoOn: ${violRotOn} (${pct(violRotOn, violations.length)}%)`);
    logger.info(`  rotativoOff: ${violRotOff} (${pct(violRotOff, violations.length)}%)`);
    logger.info('');
    logger.info('--- Por confirmationStatus ---');
    const byConfirmation: Record<string, number> = {};
    for (const v of violations) {
        const k = v.confirmationStatus ?? 'null';
        byConfirmation[k] = (byConfirmation[k] ?? 0) + 1;
    }
    for (const [k, c] of Object.entries(byConfirmation).sort((a, b) => b[1] - a[1])) {
        logger.info(`  ${k}: ${c} (${pct(c, violations.length)}%)`);
    }
    // NOT_CONFIRMED: breakdown por reasonCode (CONTINUITY_WEAK/LIMIT_CONFLICT esperable; MATCH_DISTANCE_HIGH masivo = problema match/GPS)
    const notConfirmed = violations.filter((v) => v.confirmationStatus === 'NOT_CONFIRMED');
    if (notConfirmed.length > 0) {
        const byReasonCode: Record<string, number> = {};
        for (const v of notConfirmed) {
            const codes = (v.reasonCodes as string[] | null) ?? [];
            for (const code of codes) {
                byReasonCode[code] = (byReasonCode[code] ?? 0) + 1;
            }
        }
        logger.info('');
        logger.info('--- NOT_CONFIRMED: reasonCodes (esperable: CONTINUITY_WEAK, LIMIT_CONFLICT; MATCH_DISTANCE_HIGH masivo = problema) ---');
        for (const [code, c] of Object.entries(byReasonCode).sort((a, b) => b[1] - a[1])) {
            logger.info(`  ${code}: ${c} (${pct(c, notConfirmed.length)}% de NOT_CONFIRMED)`);
        }
        const matchDistHigh = byReasonCode['MATCH_DISTANCE_HIGH'] ?? 0;
        if (matchDistHigh > notConfirmed.length * 0.5) {
            logger.info(`  ⚠️ MATCH_DISTANCE_HIGH masivo (${pct(matchDistHigh, notConfirmed.length)}%) → revisar match/GPS`);
        }
        // Desglose CONTINUITY_WEAK: matchType, buckets matchDistance, valhallaRoadClass
        const continuityWeak = notConfirmed.filter((v) => {
            const codes = (v.reasonCodes as string[] | null) ?? [];
            return codes.includes('CONTINUITY_WEAK');
        });
        if (continuityWeak.length > 0) {
            logger.info('');
            logger.info('--- CONTINUITY_WEAK: desglose (matchType, matchDistance, valhallaRoadClass) ---');
            const byMatchType: Record<string, number> = {};
            const matchDistBuckets: Record<string, number> = { '0-10m': 0, '10-20m': 0, '20-30m': 0, '30-50m': 0, '>50m': 0 };
            const byValhallaRoadClass: Record<string, number> = {};
            for (const v of continuityWeak) {
                const mt = v.matchType ?? 'null';
                byMatchType[mt] = (byMatchType[mt] ?? 0) + 1;
                const md = v.matchDistance ?? 0;
                if (md <= 10) matchDistBuckets['0-10m']++;
                else if (md <= 20) matchDistBuckets['10-20m']++;
                else if (md <= 30) matchDistBuckets['20-30m']++;
                else if (md <= 50) matchDistBuckets['30-50m']++;
                else matchDistBuckets['>50m']++;
                const vrc = v.valhallaRoadClass ?? 'null';
                byValhallaRoadClass[vrc] = (byValhallaRoadClass[vrc] ?? 0) + 1;
            }
            logger.info('  Por matchType:');
            for (const [k, c] of Object.entries(byMatchType).sort((a, b) => b[1] - a[1])) {
                logger.info(`    ${k}: ${c} (${pct(c, continuityWeak.length)}%)`);
            }
            logger.info('  Por matchDistance (m):');
            for (const [k, c] of Object.entries(matchDistBuckets)) {
                if (c > 0) logger.info(`    ${k}: ${c} (${pct(c, continuityWeak.length)}%)`);
            }
            logger.info('  Por valhallaRoadClass:');
            for (const [k, c] of Object.entries(byValhallaRoadClass).sort((a, b) => b[1] - a[1])) {
                logger.info(`    ${k}: ${c} (${pct(c, continuityWeak.length)}%)`);
            }
            const interpolatedOver30 = continuityWeak.filter(
                (v) => (v.matchType === 'interpolated' || v.matchType === 'extrapolated') && (v.matchDistance ?? 0) > 30
            ).length;
            if (interpolatedOver30 > 0) {
                logger.info(`  ⚠️ interpolated/extrapolated + >30m: ${interpolatedOver30} (${pct(interpolatedOver30, continuityWeak.length)}%) → concentración posible`);
            }
        }
        // Promoción por segment_consistency vs bloqueo por CONTINUITY_WEAK
        const matchDistHighAndContinuity = notConfirmed.filter((v) => {
            const codes = (v.reasonCodes as string[] | null) ?? [];
            return codes.includes('MATCH_DISTANCE_HIGH') && codes.includes('CONTINUITY_WEAK');
        });
        if (matchDistHighAndContinuity.length > 0) {
            logger.info('');
            logger.info('--- promoted_by_segment_consistency: candidatos bloqueados por CONTINUITY_WEAK ---');
            logger.info(`  NOT_CONFIRMED con MATCH_DISTANCE_HIGH + CONTINUITY_WEAK: ${matchDistHighAndContinuity.length}`);
            logger.info('  (podrían promocionar si se relajara CONTINUITY_WEAK; revisar umbral saltosViaEnVentana>=3 y transitionCost>=50)');
        }
    }
    // Checks de integridad: timestamp en [startTime,endTime], duration vs (endTime-startTime)
    const withDuration = violations.filter(
        (v) =>
            v.durationConsecutiveIntervalsSeconds != null &&
            v.startTime != null &&
            v.endTime != null
    );
    if (withDuration.length > 0) {
        const timestampOutOfRange = withDuration.filter((v) => {
            const ts = v.timestamp.getTime();
            const start = v.startTime!.getTime();
            const end = v.endTime!.getTime();
            return ts < start || ts > end;
        });
        const durationMismatch = withDuration.filter((v) => {
            const dur = v.durationConsecutiveIntervalsSeconds!;
            const spanSec = (v.endTime!.getTime() - v.startTime!.getTime()) / 1000;
            return Math.abs(dur - spanSec) > 1;
        });
        logger.info('');
        logger.info('--- Checks de integridad (violaciones con duration != null) ---');
        logger.info(`  % timestamp fuera [startTime,endTime]: ${pct(timestampOutOfRange.length, withDuration.length)}% (${timestampOutOfRange.length}/${withDuration.length})`);
        logger.info(`  % duration != (endTime-startTime) ±1s: ${pct(durationMismatch.length, withDuration.length)}% (${durationMismatch.length}/${withDuration.length})`);
        if (timestampOutOfRange.length > 0 || durationMismatch.length > 0) {
            logger.warn('  ⚠️ Revisar lógica de persistencia de episodios (timestamp, startTime, endTime, duration).');
        }
    }
    logger.info('');
    logger.info('--- Por roadType ---');
    const byRoadType: Record<string, number> = {};
    for (const v of violations) {
        const k = v.roadType ?? 'null';
        byRoadType[k] = (byRoadType[k] ?? 0) + 1;
    }
    for (const [k, c] of Object.entries(byRoadType).sort((a, b) => b[1] - a[1])) {
        logger.info(`  ${k}: ${c} (${pct(c, violations.length)}%)`);
    }
    logger.info('');
    logger.info('--- Sesiones por número de violaciones ---');
    logger.info(`  1: ${buckets['1']} | 2: ${buckets['2']} | 3: ${buckets['3']} | 4: ${buckets['4']} | 5+: ${buckets['5+']}`);
    logger.info('');
    logger.info('--- Top 10 sesiones por densidad (violaciones/100km) - inspección manual ---');
    for (let i = 0; i < top10Density.length; i++) {
        const t = top10Density[i]!;
        logger.info(`  ${i + 1}. ${t.sessionId} | ${t.violations} viol | ${t.km.toFixed(1)} km | ${t.per100km.toFixed(1)}/100km`);
    }
    // Exportar auditoría top 10 para visor (roadLimitReal, source, matchDistance, corridorConflict proxy vía LIMIT_CONFLICT)
    const top10Ids = top10Density.map((t) => t.sessionId);
    const top10Violations = violations.filter((v) => top10Ids.includes(v.sessionId));
    const auditBySession: Record<string, Array<{ truckLimitDgt?: number; roadLimitReal?: number; roadLimitSource?: string; limitSource?: string; matchDistance?: number; valhallaRoadClass?: string; roadType: string; highway?: string; reasonCodes?: string[]; hasLimitConflict?: boolean; conflictSource?: string }>> = {};
    for (const v of top10Violations) {
        const raw = v.rawOsmTags as { truckLimitDgt?: number; roadLimitReal?: number; roadLimitSource?: string; highway?: string } | null;
        const codes = (v.reasonCodes as string[] | null) ?? [];
        if (!auditBySession[v.sessionId]) auditBySession[v.sessionId] = [];
        auditBySession[v.sessionId].push({
            truckLimitDgt: raw?.truckLimitDgt,
            roadLimitReal: raw?.roadLimitReal,
            roadLimitSource: raw?.roadLimitSource ?? v.limitSource ?? undefined,
            limitSource: v.limitSource ?? undefined,
            matchDistance: v.matchDistance ?? undefined,
            valhallaRoadClass: v.valhallaRoadClass ?? undefined,
            roadType: v.roadType,
            highway: raw?.highway ?? undefined,
            reasonCodes: codes.length > 0 ? codes : undefined,
            hasLimitConflict: codes.includes('LIMIT_CONFLICT_WITH_CORRIDOR'),
            conflictSource: codes.includes('LIMIT_CONFLICT_WITH_CORRIDOR')
                ? (raw?.roadLimitSource ?? v.limitSource ?? undefined)
                : undefined
        });
    }
    const auditDir = path.join(__dirname, '../audit');
    if (!fs.existsSync(auditDir)) fs.mkdirSync(auditDir, { recursive: true });
    const auditPath = path.join(auditDir, `top10-density-audit-${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
    fs.writeFileSync(auditPath, JSON.stringify({ top10Sessions: top10Density, auditBySession }, null, 2), 'utf-8');
    logger.info(`  📄 Auditoría top 10 guardada: ${auditPath} (visor + roadLimitReal, limitSource, matchDistance, reasonCodes)`);
    logger.info('');
    logger.info('--- DoD SE3.2 ---');
    logger.info('  NO_EVIDENCE < 5%, motorway/trunk matched dist<15 NO_EVIDENCE ~0');
    logger.info('  Ejecutar validacion:motor-velocidad para verificación técnica.');
}

main()
    .then(() => process.exit(0))
    .catch((e) => {
        logger.error(e);
        process.exit(1);
    });
