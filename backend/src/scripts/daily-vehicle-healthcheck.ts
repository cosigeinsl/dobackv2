/**
 * HEALTH CHECK DIARIO DE DATOS POR VEHÍCULO
 *
 * Compara archivos raw en disco vs sesiones en BD.
 * Genera el Entregable 1 (revisión diaria) en formato markdown.
 * Opcionalmente publica en Trello.
 *
 * USO:
 *   npx tsx src/scripts/daily-vehicle-healthcheck.ts [orgId] [--trello] [--days N]
 *
 * ENV:
 *   TRELLO_KEY, TRELLO_TOKEN, TRELLO_CARD_ID — para publicar en Trello
 *   INGESTION_DATA_FOLDER — carpeta base de datos raw (default: /home/doback/datosDoback)
 */

import './regenerar-env';
import { prisma } from '../lib/prisma';
import { createLogger } from '../utils/logger';
import * as fs from 'fs';
import * as path from 'path';

const logger = createLogger('DailyHealthCheck');

interface VehicleReport {
    name: string;
    identifier: string;
    licensePlate: string;
    rawFileDates: Set<string>;
    dbSessionDates: Set<string>;
    missingInDb: string[];
    totalSessions: number;
    totalEvents: number;
    totalGps: number;
    lastRawDate: string;
    lastSessionDate: string;
    deviceActive: boolean;
    status: 'OK' | 'REVISAR' | 'ERROR' | 'INACTIVO';
    issues: string[];
}

function scanRawFiles(dataFolder: string, identifier: string): { dates: Set<string>; fileCount: number; lastDate: string } {
    const dates = new Set<string>();
    let fileCount = 0;
    let lastDate = '';

    const deviceFolder = path.join(dataFolder, 'CMadrid', identifier.toLowerCase());
    if (!fs.existsSync(deviceFolder)) {
        return { dates, fileCount, lastDate };
    }

    const subfolders = ['estabilidad', 'GPS', 'gps', 'CAN', 'can', 'ROTATIVO', 'rotativo'];
    for (const sub of subfolders) {
        const subPath = path.join(deviceFolder, sub);
        if (!fs.existsSync(subPath)) continue;

        const files = fs.readdirSync(subPath).filter(f => !f.includes('RealTime'));
        for (const file of files) {
            const match = file.match(/(2025\d{4}|2026\d{4})/);
            if (match) {
                const d = match[1];
                const formatted = `${d.substring(0, 4)}-${d.substring(4, 6)}-${d.substring(6, 8)}`;
                dates.add(formatted);
                if (formatted > lastDate) lastDate = formatted;
            }
            fileCount++;
        }
    }

    return { dates, fileCount, lastDate };
}

async function generateHealthCheck(organizationId: string, daysBack: number = 30): Promise<{ markdown: string; vehicles: VehicleReport[] }> {
    const now = new Date();
    const today = now.toISOString().split('T')[0];
    const cutoff = new Date(now.getTime() - daysBack * 24 * 60 * 60 * 1000);

    // Auto-detect data folder: try env vars, then common paths
    const candidates = [
        process.env.INGESTION_DATA_FOLDER,
        process.env.DATA_DIR,
        '/home/doback/datosDoback',
        path.resolve(process.cwd(), 'data/datosDoback'),
    ].filter(Boolean) as string[];
    const dataFolder = candidates.find(p => fs.existsSync(path.join(p, 'CMadrid'))) || candidates[0];

    // Get all vehicles for the org
    const vehicles = await prisma.vehicle.findMany({
        where: { organizationId },
        select: { id: true, name: true, identifier: true, licensePlate: true, status: true },
        orderBy: { name: 'asc' }
    });

    const reports: VehicleReport[] = [];

    for (const v of vehicles) {
        if (!v.identifier || !v.identifier.match(/^DOBACK\d{2,3}$/i)) continue;

        // Scan raw files
        const raw = scanRawFiles(dataFolder, v.identifier);

        // Query DB sessions
        const sessions = await prisma.session.findMany({
            where: { vehicleId: v.id, type: { not: 'TRAINING' } },
            select: { id: true, startTime: true },
        });

        const dbDates = new Set<string>();
        let lastSessionDate = '';
        for (const s of sessions) {
            if (s.startTime) {
                const d = s.startTime.toISOString().split('T')[0];
                dbDates.add(d);
                if (d > lastSessionDate) lastSessionDate = d;
            }
        }

        // Count events and GPS for recent sessions
        const recentSessionIds = sessions
            .filter(s => s.startTime && s.startTime >= cutoff)
            .map(s => s.id);

        let totalEvents = 0;
        let totalGps = 0;
        if (recentSessionIds.length > 0) {
            totalEvents = await prisma.stability_events.count({
                where: { session_id: { in: recentSessionIds } }
            });
            totalGps = await prisma.gpsMeasurement.count({
                where: { sessionId: { in: recentSessionIds } }
            });
        }

        // Find missing: dates with raw files but no session
        const missingInDb: string[] = [];
        for (const d of raw.dates) {
            if (!dbDates.has(d)) missingInDb.push(d);
        }
        missingInDb.sort();

        // Determine device activity (last raw file within 3 days)
        const threeDaysAgo = new Date(now.getTime() - 3 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
        const deviceActive = raw.lastDate >= threeDaysAgo;

        // Determine status
        const issues: string[] = [];
        let status: VehicleReport['status'] = 'OK';

        if (raw.dates.size === 0) {
            status = 'INACTIVO';
            issues.push('Sin archivos raw en disco');
        } else {
            const missingPct = raw.dates.size > 0 ? missingInDb.length / raw.dates.size * 100 : 0;

            if (missingPct > 20) {
                status = 'ERROR';
                issues.push(`${missingInDb.length}/${raw.dates.size} fechas raw sin sesión en BD (${missingPct.toFixed(0)}%)`);
            } else if (missingPct > 5) {
                status = 'REVISAR';
                issues.push(`${missingInDb.length}/${raw.dates.size} fechas raw sin sesión (${missingPct.toFixed(0)}%)`);
            }

            if (!deviceActive) {
                if (status === 'OK') status = 'REVISAR';
                issues.push(`Dispositivo inactivo desde ${raw.lastDate}`);
            }

            if (totalEvents === 0 && recentSessionIds.length > 0) {
                if (status === 'OK') status = 'REVISAR';
                issues.push(`0 eventos de estabilidad en ${recentSessionIds.length} sesiones recientes`);
            }

            // Check file permissions
            const devicePath = path.join(dataFolder, 'CMadrid', v.identifier.toLowerCase());
            if (fs.existsSync(devicePath)) {
                try {
                    const testFiles = fs.readdirSync(path.join(devicePath, 'estabilidad')).slice(-3);
                    for (const f of testFiles) {
                        try {
                            fs.accessSync(path.join(devicePath, 'estabilidad', f), fs.constants.R_OK);
                        } catch {
                            issues.push(`Archivo sin permisos de lectura: ${f}`);
                            if (status === 'OK') status = 'REVISAR';
                            break;
                        }
                    }
                } catch { /* no estabilidad folder */ }
            }
        }

        if (issues.length === 0 && status === 'OK') {
            issues.push('Datos completos');
        }

        reports.push({
            name: v.name,
            identifier: v.identifier,
            licensePlate: v.licensePlate || '—',
            rawFileDates: raw.dates,
            dbSessionDates: dbDates,
            missingInDb,
            totalSessions: sessions.length,
            totalEvents,
            totalGps,
            lastRawDate: raw.lastDate || '—',
            lastSessionDate: lastSessionDate || '—',
            deviceActive,
            status,
            issues,
        });
    }

    // Generate markdown
    const md = generateMarkdown(today, organizationId, reports, daysBack);

    return { markdown: md, vehicles: reports };
}

function generateMarkdown(date: string, orgId: string, reports: VehicleReport[], daysBack: number): string {
    const lines: string[] = [];

    lines.push(`# Revisión diaria de datos por vehículo — ${date}`);
    lines.push('');
    lines.push(`**Organización:** CMadrid | **Periodo análisis:** últimos ${daysBack} días | **Generado automáticamente**`);
    lines.push('');
    lines.push('## Resumen');
    lines.push('');
    lines.push('| Vehículo | Identifier | Matrícula | Raw dates | Sesiones | Eventos | Último dato | Estado |');
    lines.push('|----------|:----------:|:---------:|:---------:|:--------:|:-------:|:-----------:|:------:|');

    for (const r of reports) {
        const statusIcon = r.status === 'OK' ? 'OK' : r.status === 'REVISAR' ? 'REVISAR' : r.status === 'ERROR' ? 'ERROR' : '—';
        lines.push(`| ${r.name} | ${r.identifier} | ${r.licensePlate} | ${r.rawFileDates.size} | ${r.totalSessions} | ${r.totalEvents} | ${r.lastRawDate} | ${statusIcon} |`);
    }

    lines.push('');
    lines.push('## Incidencias');
    lines.push('');

    const withIssues = reports.filter(r => r.status !== 'OK' && r.status !== 'INACTIVO');
    if (withIssues.length === 0) {
        lines.push('Sin incidencias. Todos los vehículos activos tienen datos completos.');
    } else {
        lines.push('| # | Vehículo | Incidencia | Estado |');
        lines.push('|---|----------|-----------|--------|');
        let idx = 1;
        for (const r of withIssues) {
            for (const issue of r.issues) {
                lines.push(`| ${idx++} | ${r.name} (${r.identifier}) | ${issue} | ${r.status} |`);
            }
        }
    }

    // Missing dates detail
    const withMissing = reports.filter(r => r.missingInDb.length > 0);
    if (withMissing.length > 0) {
        lines.push('');
        lines.push('## Fechas con archivos raw sin sesión en BD');
        lines.push('');
        for (const r of withMissing) {
            lines.push(`**${r.name} (${r.identifier}):** ${r.missingInDb.slice(0, 10).join(', ')}${r.missingInDb.length > 10 ? ` (+${r.missingInDb.length - 10} más)` : ''}`);
        }
    }

    lines.push('');
    return lines.join('\n');
}

async function postToTrello(markdown: string, date: string): Promise<void> {
    const key = process.env.TRELLO_KEY;
    const token = process.env.TRELLO_TOKEN;
    const cardId = process.env.TRELLO_DAILY_CARD_ID;

    if (!key || !token || !cardId) {
        logger.warn('Trello credentials not configured — skipping post');
        return;
    }

    // Truncate for Trello comment (max ~16KB)
    const truncated = markdown.length > 15000 ? markdown.substring(0, 15000) + '\n\n... (truncado)' : markdown;

    const url = `https://api.trello.com/1/cards/${cardId}/actions/comments?key=${key}&token=${token}`;
    const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: `[${date}] Health Check Automático\n\n${truncated}` }),
    });

    if (response.ok) {
        logger.info('Health check posted to Trello');
    } else {
        logger.error(`Failed to post to Trello: ${response.status} ${response.statusText}`);
    }
}

// CLI execution
const organizationId = process.argv[2] || '9d91c088-5941-40d7-8ff0-7bcd104fd563';
const postTrello = process.argv.includes('--trello');
const daysIdx = process.argv.indexOf('--days');
const daysBack = daysIdx >= 0 && process.argv[daysIdx + 1] ? parseInt(process.argv[daysIdx + 1], 10) : 30;

(async () => {
    try {
        logger.info(`Running daily health check for org ${organizationId} (last ${daysBack} days)`);

        const { markdown, vehicles } = await generateHealthCheck(organizationId, daysBack);
        const date = new Date().toISOString().split('T')[0];

        // Save to file
        const outputDir = path.resolve(__dirname, '../../../docs/entregables');
        if (!fs.existsSync(outputDir)) fs.mkdirSync(outputDir, { recursive: true });
        const outputPath = path.join(outputDir, `${date}-revision-diaria-datos.md`);
        fs.writeFileSync(outputPath, markdown);
        logger.info(`Report saved: ${outputPath}`);

        // Console summary
        const errors = vehicles.filter(v => v.status === 'ERROR').length;
        const warnings = vehicles.filter(v => v.status === 'REVISAR').length;
        const ok = vehicles.filter(v => v.status === 'OK').length;
        logger.info(`Results: ${ok} OK, ${warnings} REVISAR, ${errors} ERROR`);

        if (errors > 0) {
            logger.error(`⚠️ ${errors} vehículo(s) con ERROR — revisar datos`);
        }

        // Post to Trello
        if (postTrello) {
            await postToTrello(markdown, date);
        }

        // Print to stdout
        console.log(markdown);

        await prisma.$disconnect();
    } catch (error) {
        logger.error('Health check failed:', error);
        await prisma.$disconnect();
        process.exit(1);
    }
})();
