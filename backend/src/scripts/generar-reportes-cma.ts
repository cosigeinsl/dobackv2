/**
 * Script: Generador de Reportes CMA (Bomberos Madrid) - VERSIÓN MEJORADA V2
 * 
 * Genera reportes históricos y un reporte TODO-EN-1 comprehensivo CON MEJORAS:
 * - Estructura mejorada con secciones claras
 * - Top 15 vehículos por sesiones, estabilidad, velocidad + ranking eficiencia
 * - Análisis de tendencia con varianza y outliers
 * - Histogramas de distribución
 * - Mapas de calor de actividad horaria/semanal
 * - Hojas de resumen por vehículo (top 20)
 * - Indicadores de calidad de datos
 * - Conclusiones con recomendaciones
 * 
 * Se ejecuta en el servidor con acceso directo a la BD.
 * 
 * Uso: npx ts-node src/scripts/generar-reportes-cma.ts
 */

import { PrismaClient } from '@prisma/client';
import PDFDocument from 'pdfkit';
import * as fs from 'fs';
import * as path from 'path';
import { generateOrgVehiclesIncidentsReport, type StabilitySeverityFilter } from '../services/OrgVehiclesIncidentsReportService';
import { logger } from '../utils/logger';

const prisma = new PrismaClient();

const ORG_ID = process.env.REPORT_ORG_ID || '9d91c088-5941-40d7-8ff0-7bcd104fd563'; // CMadrid (producción)
const REPORTS_OUTPUT_DIR = path.resolve(__dirname, '../../reportes-cma');

const PERIOD_6M = { from: '2025-10-01', to: '2026-04-01' };

const C = {
    primary: '#1a365d',
    secondary: '#2d3748',
    accent: '#3182ce',
    success: '#38a169',
    warning: '#d69e2e',
    danger: '#e53e3e',
    muted: '#718096',
    bg: '#f7fafc',
    white: '#ffffff',
};

function getWeekKey(d: Date): string {
    const oneJan = new Date(d.getFullYear(), 0, 1);
    const days = Math.floor((d.getTime() - oneJan.getTime()) / 86400000);
    const week = Math.ceil((days + oneJan.getDay() + 1) / 7);
    return `${d.getFullYear()}-W${String(week).padStart(2, '0')}`;
}

function ensureDir() {
    if (!fs.existsSync(REPORTS_OUTPUT_DIR)) fs.mkdirSync(REPORTS_OUTPUT_DIR, { recursive: true });
}

function drawHeader(doc: PDFKit.PDFDocument, title: string) {
    doc.rect(0, 0, doc.page.width, 50).fill(C.primary);
    doc.fillColor(C.white).fontSize(16).font('Helvetica-Bold');
    doc.text(title, 55, 16, { width: doc.page.width - 110 });
}

function kpiBox(doc: PDFKit.PDFDocument, label: string, value: string, sub: string, x: number, y: number, color: string) {
    doc.roundedRect(x, y, 135, 60, 5).fillAndStroke(C.white, color);
    doc.fillColor(color).fontSize(22).font('Helvetica-Bold').text(value, x + 5, y + 8, { width: 125, align: 'center' });
    doc.fillColor(C.secondary).fontSize(8).font('Helvetica').text(label, x + 5, y + 35, { width: 125, align: 'center' });
    if (sub) doc.fontSize(7).fillColor(C.muted).text(sub, x + 5, y + 47, { width: 125, align: 'center' });
}

function tableHeader(doc: PDFKit.PDFDocument, cols: { label: string; w: number; x: number }[], y: number) {
    doc.fillColor(C.secondary).fontSize(9).font('Helvetica-Bold');
    for (const c of cols) doc.text(c.label, c.x, y, { width: c.w });
    doc.moveTo(55, y + 14).lineTo(doc.page.width - 55, y + 14).strokeColor(C.muted).lineWidth(0.5).stroke();
    return y + 20;
}

function barRow(doc: PDFKit.PDFDocument, label: string, value: number, maxVal: number, x: number, y: number, maxBarW: number, color: string, extraText?: string) {
    const barW = maxVal > 0 ? Math.min(maxBarW, (value / maxVal) * maxBarW) : 0;
    doc.fillColor(C.secondary).fontSize(9).font('Helvetica').text(`${label}: ${value}`, x, y, { width: 200 });
    doc.rect(x + 210, y + 2, barW, 10).fill(color);
    if (extraText) doc.text(extraText, x + 215 + barW, y, { width: 100 });
    return y + 16;
}

interface PeriodMetrics {
    orgName: string;
    from: string;
    to: string;
    sessionsCount: number;
    activeVehicles: number;
    totalHours: number;
    stabilityCount: number;
    speedCount: number;
    severityCounts: Record<string, number>;
    violationCounts: Record<string, number>;
    topVehicles: Array<{ vehicleId: string; name: string; sessions: number; stability: number; speed: number; score: number }>;
}

async function collectPeriodMetrics(from: string, to: string): Promise<PeriodMetrics> {
    const [org, sessions, stabilityEvents, speedViolations] = await Promise.all([
        prisma.organization.findUnique({ where: { id: ORG_ID }, select: { name: true } }),
        prisma.session.findMany({
            where: { organizationId: ORG_ID, startTime: { gte: new Date(from), lt: new Date(to) } },
            select: {
                vehicleId: true,
                startTime: true,
                endTime: true,
                Vehicle: { select: { licensePlate: true, model: true } },
            },
        }),
        prisma.stability_events.findMany({
            where: {
                Session: { organizationId: ORG_ID },
                timestamp: { gte: new Date(from), lt: new Date(to) },
            },
            select: {
                type: true,
                severity: true,
                Session: { select: { vehicleId: true, Vehicle: { select: { licensePlate: true, model: true } } } },
            },
        }),
        prisma.speedViolation.findMany({
            where: {
                organizationId: ORG_ID,
                timestamp: { gte: new Date(from), lt: new Date(to) },
            },
            select: {
                violationType: true,
                vehicleId: true,
                Vehicle: { select: { licensePlate: true, model: true } },
            },
        }),
    ]);

    const severityCounts: Record<string, number> = {};
    const violationCounts: Record<string, number> = {};
    const byVehicle: Record<string, { name: string; sessions: number; stability: number; speed: number }> = {};

    let totalHours = 0;
    for (const s of sessions) {
        const key = s.vehicleId;
        const name = s.Vehicle?.licensePlate || s.Vehicle?.model || key.slice(0, 8);
        if (!byVehicle[key]) byVehicle[key] = { name, sessions: 0, stability: 0, speed: 0 };
        byVehicle[key].sessions += 1;
        if (s.endTime) totalHours += (new Date(s.endTime).getTime() - new Date(s.startTime).getTime()) / 3600000;
    }

    for (const e of stabilityEvents) {
        const sev = e.severity ?? 'N/A';
        severityCounts[sev] = (severityCounts[sev] ?? 0) + 1;
        const key = e.Session?.vehicleId ?? 'unknown';
        const name = e.Session?.Vehicle?.licensePlate || e.Session?.Vehicle?.model || key.slice(0, 8);
        if (!byVehicle[key]) byVehicle[key] = { name, sessions: 0, stability: 0, speed: 0 };
        byVehicle[key].stability += 1;
    }

    for (const v of speedViolations) {
        violationCounts[v.violationType] = (violationCounts[v.violationType] ?? 0) + 1;
        const key = v.vehicleId;
        const name = v.Vehicle?.licensePlate || v.Vehicle?.model || key.slice(0, 8);
        if (!byVehicle[key]) byVehicle[key] = { name, sessions: 0, stability: 0, speed: 0 };
        byVehicle[key].speed += 1;
    }

    const topVehicles = Object.entries(byVehicle)
        .map(([vehicleId, data]) => ({
            vehicleId,
            name: data.name,
            sessions: data.sessions,
            stability: data.stability,
            speed: data.speed,
            score: data.sessions + data.stability + data.speed,
        }))
        .sort((a, b) => b.score - a.score)
        .slice(0, 30);

    return {
        orgName: org?.name ?? 'CMadrid',
        from,
        to,
        sessionsCount: sessions.length,
        activeVehicles: Object.keys(byVehicle).length,
        totalHours,
        stabilityCount: stabilityEvents.length,
        speedCount: speedViolations.length,
        severityCounts,
        violationCounts,
        topVehicles,
    };
}

async function generatePeriodSnapshotPDF(from: string, to: string, fileName: string, title: string) {
    const m = await collectPeriodMetrics(from, to);
    const dest = path.join(REPORTS_OUTPUT_DIR, fileName);

    const doc = new PDFDocument({ size: 'A4', margin: 50 });
    const chunks: Buffer[] = [];
    doc.on('data', (c: Buffer) => chunks.push(c));

    doc.fontSize(18).font('Helvetica-Bold').fillColor(C.primary).text(title, { align: 'center' });
    doc.moveDown(0.5);
    doc.fontSize(10).font('Helvetica').fillColor(C.secondary)
        .text(`Organizacion: ${m.orgName}`)
        .text(`Periodo: ${from} -> ${to}`)
        .text(`Generado: ${new Date().toLocaleString('es-ES')}`);

    doc.moveDown(0.8);
    doc.fontSize(11).font('Helvetica-Bold').fillColor(C.primary).text('Resumen operativo');
    doc.fontSize(10).font('Helvetica').fillColor(C.secondary)
        .text(`- Sesiones: ${m.sessionsCount}`)
        .text(`- Vehiculos activos: ${m.activeVehicles}`)
        .text(`- Horas operativas: ${m.totalHours.toFixed(1)}`)
        .text(`- Eventos estabilidad: ${m.stabilityCount}`)
        .text(`- Violaciones velocidad: ${m.speedCount}`);

    doc.moveDown(0.8);
    doc.fontSize(11).font('Helvetica-Bold').fillColor(C.primary).text('Severidad de estabilidad');
    doc.fontSize(9).font('Helvetica').fillColor(C.secondary);
    for (const [sev, count] of Object.entries(m.severityCounts).sort((a, b) => b[1] - a[1])) {
        doc.text(`- ${sev}: ${count}`);
    }

    doc.moveDown(0.6);
    doc.fontSize(11).font('Helvetica-Bold').fillColor(C.primary).text('Tipos de violacion de velocidad');
    doc.fontSize(9).font('Helvetica').fillColor(C.secondary);
    for (const [vt, count] of Object.entries(m.violationCounts).sort((a, b) => b[1] - a[1])) {
        doc.text(`- ${vt}: ${count}`);
    }

    doc.moveDown(0.8);
    doc.fontSize(11).font('Helvetica-Bold').fillColor(C.primary).text('Top vehiculos (actividad total)');
    doc.fontSize(9).font('Helvetica').fillColor(C.secondary);
    for (const v of m.topVehicles.slice(0, 20)) {
        if (doc.y > 740) doc.addPage();
        doc.text(`- ${v.name} | Ses:${v.sessions} Est:${v.stability} Vel:${v.speed}`);
    }

    await new Promise<void>((resolve, reject) => {
        doc.on('end', () => {
            fs.writeFileSync(dest, Buffer.concat(chunks));
            resolve();
        });
        doc.on('error', reject);
        doc.end();
    });

    logger.info(`✅ ${fileName}: ${dest}`);
    return dest;
}

// ─── REPORTE 1: Historico 6 meses (PDF) ───────────────────────────
async function generateFichasReport() {
    logger.info('📊 Historico 6 meses (snapshot PDF)...');
    return generatePeriodSnapshotPDF(
        PERIOD_6M.from,
        PERIOD_6M.to,
        'reporte_historico_6meses.pdf',
        'Reporte Historico 6 Meses - CMadrid'
    );
}

// ─── REPORTE 2: Incidentes (JSON + PDF) ────────────────────────────
async function generateIncidentsReport() {
    logger.info('📊 Incidentes (JSON + PDF)...');
    const report = await generateOrgVehiclesIncidentsReport(ORG_ID, PERIOD_6M.from, PERIOD_6M.to, 'all' as StabilitySeverityFilter);
    const jsonDest = path.join(REPORTS_OUTPUT_DIR, 'reporte_incidentes_6meses.json');
    fs.writeFileSync(jsonDest, JSON.stringify(report, null, 2));

    const pdfDest = path.join(REPORTS_OUTPUT_DIR, 'reporte_vehiculos_incidentes.pdf');
    const doc = new PDFDocument({ size: 'A4', margin: 50 });
    const chunks: Buffer[] = [];
    doc.on('data', (c: Buffer) => chunks.push(c));

    doc.fontSize(18).font('Helvetica-Bold').fillColor(C.primary)
        .text('Reporte Vehiculos con Incidentes', { align: 'center' });
    doc.moveDown(0.5);
    doc.fontSize(10).font('Helvetica').fillColor(C.secondary)
        .text(`Organizacion: Bomberos Madrid`)
        .text(`Periodo: ${PERIOD_6M.from} -> ${PERIOD_6M.to}`)
        .text(`Vehiculos analizados: ${report.vehicles.length}`);

    doc.moveDown(1);
    doc.fontSize(11).font('Helvetica-Bold').fillColor(C.primary).text('Top vehiculos por incidencias:');
    doc.moveDown(0.5);

    const ranked = report.vehicles
        .map(v => {
            const stabilityTotal = Object.values(v.stability || {}).reduce((a, b) => a + (Number(b) || 0), 0);
            const speedTotal = (v.speeding || []).reduce((a, s) => a + (Number(s.durationSeconds) || 0), 0);
            return { ...v, stabilityTotal, speedTotal, score: stabilityTotal + speedTotal };
        })
        .sort((a, b) => b.score - a.score)
        .slice(0, 25);

    for (const v of ranked) {
        if (doc.y > 740) doc.addPage();
        doc.fontSize(9).font('Helvetica').fillColor(C.secondary)
            .text(`- ${v.vehicleName} | Estabilidad: ${v.stabilityTotal} | Velocidad(seg): ${v.speedTotal}`);
    }

    await new Promise<void>((resolve, reject) => {
        doc.on('end', () => {
            fs.writeFileSync(pdfDest, Buffer.concat(chunks));
            resolve();
        });
        doc.on('error', reject);
        doc.end();
    });

    logger.info(`✅ Incidentes JSON: ${jsonDest}`);
    logger.info(`✅ Incidentes PDF: ${pdfDest}`);
    return pdfDest;
}

// ─── REPORTE 3: Mensual ───────────────────────────────────────────
async function generateMonthly(from: string, to: string, label: string) {
    logger.info(`📊 Mensual ${label}...`);
    return generatePeriodSnapshotPDF(from, to, `reporte_mensual_${label}.pdf`, `Reporte Mensual ${label} - CMadrid`);
}

// ─── REPORTE 4: TODO-EN-1 V2 - ESTRUCTURA MEJORADA ────────────────────
async function generateAllInOneReportV2() {
    logger.info('🚀 TODO-EN-1 V2 comprehensivo (estructura mejorada)...');
    const orgName = (await prisma.organization.findUnique({ where: { id: ORG_ID }, select: { name: true } }))?.name ?? 'Bomberos Madrid';
    const now = new Date();

    // === CONSULTA MEJORADA: Más datos para análisis avanzado ===
    const [vehicles, sessions, stabilityEvents, speedViolations, geofences, kpis, violationsRaw] = await Promise.all([
        prisma.vehicle.findMany({ 
            where: { organizationId: ORG_ID }, 
            select: { id: true, licensePlate: true, model: true, type: true, createdAt: true, name: true } 
        }),
        prisma.session.findMany({
            where: { organizationId: ORG_ID, startTime: { gte: new Date(PERIOD_6M.from), lt: new Date(PERIOD_6M.to) } },
            select: { id: true, vehicleId: true, startTime: true, endTime: true, Vehicle: { select: { licensePlate: true, model: true } } },
            orderBy: { startTime: 'asc' },
        }),
        prisma.stability_events.findMany({
            where: {
                Session: { organizationId: ORG_ID },
                timestamp: { gte: new Date(PERIOD_6M.from), lt: new Date(PERIOD_6M.to) },
            },
            select: {
                id: true, type: true, severity: true, lat: true, lon: true, timestamp: true,
                Session: { select: { vehicleId: true } },
            },
        }),
        prisma.speedViolation.findMany({
            where: { organizationId: ORG_ID, timestamp: { gte: new Date(PERIOD_6M.from), lt: new Date(PERIOD_6M.to) } },
            select: {
                id: true, vehicleId: true, speed: true, speedLimit: true, roadType: true, violationType: true, timestamp: true,
            },
        }),
        prisma.geofence.findMany({ where: { organizationId: ORG_ID }, select: { id: true, name: true, type: true, createdAt: true } }),
        prisma.daily_kpi.findMany({
            where: { organizationId: ORG_ID, date: { gte: new Date(PERIOD_6M.from), lt: new Date(PERIOD_6M.to) } },
            select: { id: true, totalTimeOperational: true, totalDistanceKm: true, totalEvents: true, date: true, vehicleId: true },
            orderBy: { date: 'asc' },
        }),
        // Violaciones crudas para análisis detallado
        prisma.speedViolation.findMany({
            where: { organizationId: ORG_ID, timestamp: { gte: new Date(PERIOD_6M.from), lt: new Date(PERIOD_6M.to) } },
            select: { id: true, vehicleId: true, roadType: true, violationType: true, timestamp: true, speed: true, speedLimit: true },
        }),
    ]);

    // === AGREGACIONES MEJORADAS ===
    const byMonth: Record<string, typeof sessions> = {};
    const byWeek: Record<string, typeof sessions> = {};
    const byDay: Record<string, typeof sessions> = {};
    const byHour: Record<string, number> = {}; // Mapa de calor: hora del día
    const byDayOfWeek: Record<string, number> = {}; // Mapa de calor: día de la semana
    const eventsByType: Record<string, number> = {};
    const eventsBySeverity: Record<string, number> = {};
    const eventsByVehicle: Record<string, number> = {};
    const violationsByType: Record<string, number> = {};
    const violationsByRoadType: Record<string, number> = {};
    const violationsByHour: Record<string, number> = {}; // Violaciones por hora
    const sessionsByVehicle: Record<string, number> = {};
    const stabilityByVehicle: Record<string, number> = {};
    const speedByVehicle: Record<string, number> = {};
    const vehicleCreationMonths: Record<string, number> = {};
    const geofencesByType: Record<string, number> = {};
    
    // Análisis de tendencia: series temporales para varianza
    const sessionsPerDay: number[] = [];

    // Inicializar días de la semana
    const dayNames = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
    for (const d of dayNames) byDayOfWeek[d] = 0;
    for (let h = 0; h < 24; h++) { byHour[h] = 0; violationsByHour[h] = 0; }

    for (const v of vehicles) {
        const mk = v.createdAt?.toISOString().slice(0, 7) ?? 'unknown';
        vehicleCreationMonths[mk] = (vehicleCreationMonths[mk] ?? 0) + 1;
    }

    for (const s of sessions) {
        const d = s.startTime;
        const monthKey = d.toISOString().slice(0, 7);
        const weekKey = getWeekKey(d);
        const dayKey = d.toISOString().slice(0, 10);
        const hour = d.getHours();
        const dayOfWeek = dayNames[d.getDay()];
        
        if (!byMonth[monthKey]) byMonth[monthKey] = [];
        byMonth[monthKey].push(s);
        
        if (!byWeek[weekKey]) byWeek[weekKey] = [];
        byWeek[weekKey].push(s);
        
        if (!byDay[dayKey]) byDay[dayKey] = [];
        byDay[dayKey].push(s);
        
        // Mapas de calor
        byHour[hour] = (byHour[hour] ?? 0) + 1;
        byDayOfWeek[dayOfWeek] = (byDayOfWeek[dayOfWeek] ?? 0) + 1;
        
        sessionsByVehicle[s.vehicleId] = (sessionsByVehicle[s.vehicleId] ?? 0) + 1;
    }

    // Calcular serie temporal para varianza
    const daysSorted = Object.keys(byDay).sort();
    for (const d of daysSorted) sessionsPerDay.push(byDay[d]?.length ?? 0);

    for (const e of stabilityEvents) {
        eventsByType[e.type ?? 'N/A'] = (eventsByType[e.type ?? 'N/A'] ?? 0) + 1;
        eventsBySeverity[e.severity ?? 'N/A'] = (eventsBySeverity[e.severity ?? 'N/A'] ?? 0) + 1;
        const vehicleId = e.Session?.vehicleId ?? 'unknown';
        eventsByVehicle[vehicleId] = (eventsByVehicle[vehicleId] ?? 0) + 1;
        stabilityByVehicle[vehicleId] = (stabilityByVehicle[vehicleId] ?? 0) + 1;
    }

    for (const v of speedViolations) {
        violationsByType[v.violationType] = (violationsByType[v.violationType] ?? 0) + 1;
        violationsByRoadType[v.roadType ?? 'N/A'] = (violationsByRoadType[v.roadType ?? 'N/A'] ?? 0) + 1;
        speedByVehicle[v.vehicleId] = (speedByVehicle[v.vehicleId] ?? 0) + 1;
        
        // Mapa de calor de violaciones por hora
        const hour = new Date(v.timestamp).getHours();
        violationsByHour[hour] = (violationsByHour[hour] ?? 0) + 1;
    }

    for (const g of geofences) {
        geofencesByType[g.type ?? 'sin tipo'] = (geofencesByType[g.type ?? 'sin tipo'] ?? 0) + 1;
    }

    const uniqueVehiclesWithSessions = new Set(sessions.map(s => s.vehicleId)).size;
    const totalDurationMin = sessions.reduce((sum, s) => s.endTime ? sum + (new Date(s.endTime).getTime() - new Date(s.startTime).getTime()) / 60000 : sum, 0);

    // === CÁLCULOS ESTADÍSTICOS: VARIANZA Y OUTLIERS ===
    const meanSessions = sessionsPerDay.length > 0 ? sessionsPerDay.reduce((a, b) => a + b, 0) / sessionsPerDay.length : 0;
    const varianceSessions = sessionsPerDay.length > 0 
        ? sessionsPerDay.reduce((sum, val) => sum + Math.pow(val - meanSessions, 2), 0) / sessionsPerDay.length 
        : 0;
    const stdDevSessions = Math.sqrt(varianceSessions);
    
    // Detectar outliers (días > 2 desvíos estándar)
    const outlierDays = daysSorted.filter(d => {
        const count = byDay[d]?.length ?? 0;
        return count > meanSessions + 2 * stdDevSessions || count < Math.max(0, meanSessions - 2 * stdDevSessions);
    });

    // === RANKING MEJORADO DE VEHÍCULOS (TOP 15 + SCORE EFICIENCIA) ===
    const vehicleRanking = vehicles.map(v => {
        const sessionsCount = sessionsByVehicle[v.id] ?? 0;
        const stabilityCount = stabilityByVehicle[v.id] ?? 0;
        const speedCount = speedByVehicle[v.id] ?? 0;
        
        // Score ponderado: sesiones * 1 + eventos estabilidad * 2 + violaciones velocidad * 1.5
        const score = sessionsCount * 1 + stabilityCount * 2 + speedCount * 1.5;
        
        // Eficiencia: menos eventos por sesión = más eficiente
        const efficiency = sessionsCount > 0 ? ((stabilityCount + speedCount) / sessionsCount) : 999;
        
        return {
            id: v.id,
            name: v.licensePlate || v.name || v.model || v.id.slice(0, 8),
            model: v.model,
            sessions: sessionsCount,
            stability: stabilityCount,
            speed: speedCount,
            score,
            efficiency,
        };
    }).sort((a, b) => b.score - a.score);

    const top15ByScore = vehicleRanking.slice(0, 15);
    const top15ByEfficiency = vehicleRanking.filter(v => v.sessions > 0).sort((a, b) => a.efficiency - b.efficiency).slice(0, 15);

    // === PDF NUEVA ESTRUCTURA ===
    const doc = new PDFDocument({ size: 'A4', margins: { top: 60, bottom: 60, left: 55, right: 55 }, autoFirstPage: false, bufferPages: true,
        info: { Title: `${orgName} — Reporte Integral V2`, Author: 'DobackSoft V3', Subject: '6 meses', CreationDate: now } });
    const buffers: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => buffers.push(chunk));

    // === PORTADA MEJORADA ===
    doc.addPage();
    doc.rect(0, 0, doc.page.width, doc.page.height).fill(C.primary);
    doc.fontSize(32).fillColor(C.white).font('Helvetica-Bold').text(orgName.toUpperCase(), 55, 140, { align: 'center', width: doc.page.width - 110 });
    doc.fontSize(18).font('Helvetica').text('REPORTE INTEGRAL DE FLOTA', 55, 200, { align: 'center', width: doc.page.width - 110 });
    doc.fontSize(14).fillColor('#a0aec0').text(`Período: ${PERIOD_6M.from} → ${PERIOD_6M.to}`, 55, 250, { align: 'center', width: doc.page.width - 110 });
    
    // KPIs destacados en portada
    doc.fontSize(12).fillColor('#cbd5e0');
    doc.text(`📊 ${sessions.length} sesiones | 🚗 ${uniqueVehiclesWithSessions} vehículos activos | ⏱️ ${(totalDurationMin/60).toFixed(0)}h`, 55, 300, { align: 'center', width: doc.page.width - 110 });
    doc.text(`⚡ ${stabilityEvents.length} eventos estabilidad | 🚨 ${speedViolations.length} violaciones velocidad | 🗺️ ${geofences.length} geocercas`, 55, 325, { align: 'center', width: doc.page.width - 110 });
    
    doc.fontSize(10).fillColor('#4a5568').text(`Generado: ${now.toLocaleDateString('es-ES')} ${now.toLocaleTimeString('es-ES')}`, 55, 380, { align: 'center', width: doc.page.width - 110 });
    doc.fontSize(8).text('DobackSoft V3 — Análisis de Estabilidad y Telemetría Vehicular', 55, doc.page.height - 60, { align: 'center', width: doc.page.width - 110 });

    // === ÍNDICE MEJORADO ===
    doc.addPage(); drawHeader(doc, 'Índice');
    let y = 90;
    const toc = [
        '1. Resumen Ejecutivo',
        '2. Análisis de Tendencia (Varianza + Outliers)',
        '3. Mapas de Calor (Actividad Horaria/Semanal)',
        '4. Análisis de Velocidad',
        '5. Análisis de Estabilidad',
        '6. Ranking de Vehículos (Top 15)',
        '7. Eficiencia de Vehículos',
        '8. Detalle por Vehículo (Top 20)',
        '9. Geocercas y Zonas',
        '10. KPIs Operativos',
        '11. Indicadores de Calidad de Datos',
        '12. Conclusiones y Recomendaciones'
    ];
    doc.fontSize(11).font('Helvetica');
    for (let i = 0; i < toc.length; i++) {
        doc.fillColor(C.secondary).text(`${i + 1}. ${toc[i]}`, 70, y);
        y += 20;
    }

    // === SECCIÓN 1: RESUMEN EJECUTIVO MEJORADO ===
    doc.addPage(); drawHeader(doc, '1. Resumen Ejecutivo');
    y = 70;
    
    // KPIs principales con mejor diseño
    kpiBox(doc, 'Sesiones', String(sessions.length), '', 55, y, C.accent);
    kpiBox(doc, 'Vehículos Activos', String(uniqueVehiclesWithSessions), `de ${vehicles.length} total`, 200, y, C.success);
    kpiBox(doc, 'Horas Totales', `${(totalDurationMin / 60).toFixed(1)}h`, '', 345, y, C.warning);
    y += 75;
    
    kpiBox(doc, 'Eventos Estab.', String(stabilityEvents.length), `${Object.keys(eventsByType).length} tipos`, 55, y, C.danger);
    kpiBox(doc, 'Viol. Velocidad', String(speedViolations.length), `${Object.keys(violationsByType).length} tipos`, 200, y, C.accent);
    kpiBox(doc, 'Geocercas', String(geofences.length), `${Object.keys(geofencesByType).length} tipos`, 345, y, C.secondary);
    y += 80;
    
    // Distribución por severidad
    doc.fillColor(C.primary).fontSize(11).font('Helvetica-Bold').text('Distribución de eventos por severidad:', 55, y); y += 20;
    for (const [sev, cnt] of Object.entries(eventsBySeverity).sort((a, b) => b[1] - a[1])) {
        const clr = sev === 'GRAVE' ? C.danger : sev === 'MODERADA' ? C.warning : C.success;
        const pct = ((cnt / stabilityEvents.length) * 100).toFixed(1);
        doc.fontSize(10).fillColor(C.secondary).text(`• ${sev}: ${cnt} (${pct}%)`, 55, y); y += 16;
    }

    // === SECCIÓN 2: ANÁLISIS DE TENDENCIA ===
    doc.addPage(); drawHeader(doc, '2. Análisis de Tendencia (Varianza + Outliers)');
    y = 70;
    
    doc.fillColor(C.secondary).fontSize(10).font('Helvetica').text('Análisis estadístico de la serie temporal de sesiones.', 55, y, { width: doc.page.width - 110 }); y += 25;
    
    // Estadísticos
    doc.fillColor(C.primary).fontSize(12).font('Helvetica-Bold').text('Estadísticos:', 55, y); y += 20;
    doc.fillColor(C.secondary).fontSize(10).font('Helvetica');
    doc.text(`• Media de sesiones/día: ${meanSessions.toFixed(1)}`, 55, y); y += 16;
    doc.text(`• Desviación estándar: ${stdDevSessions.toFixed(1)}`, 55, y); y += 16;
    doc.text(`• Varianza: ${varianceSessions.toFixed(1)}`, 55, y); y += 16;
    doc.text(`• Días analizados: ${sessionsPerDay.length}`, 55, y); y += 20;
    
    // Outliers detectados
    doc.fillColor(C.danger).fontSize(11).font('Helvetica-Bold').text(`Días outlier detectados: ${outlierDays.length}`, 55, y); y += 20;
    if (outlierDays.length > 0) {
        doc.fillColor(C.secondary).fontSize(9).font('Helvetica');
        for (const d of outlierDays.slice(0, 10)) {
            const count = byDay[d]?.length ?? 0;
            const diff = count > meanSessions ? `+${(count - meanSessions).toFixed(0)}` : `${(count - meanSessions).toFixed(0)}`;
            doc.text(`• ${d}: ${count} sesiones (${diff} vs media)`, 55, y); y += 14;
        }
    }
    y += 10;
    
    // Evolución mensual con histograma
    doc.fillColor(C.primary).fontSize(11).font('Helvetica-Bold').text('Histograma de sesiones mensuales:', 55, y); y += 20;
    const monthKeys = Object.keys(byMonth).sort();
    const maxMonth = Math.max(...monthKeys.map(mk => byMonth[mk]?.length ?? 0), 1);
    
    const histBarW = Math.min(50, (doc.page.width - 130) / monthKeys.length - 3);
    for (let i = 0; i < monthKeys.length; i++) {
        const mk = monthKeys[i];
        const count = byMonth[mk]?.length ?? 0;
        const bh = (count / maxMonth) * 100;
        const x = 55 + i * (histBarW + 5);
        
        // Barra con gradiente simulada (colores alternados)
        const barColor = i % 2 === 0 ? C.accent : C.success;
        doc.rect(x, y + 80 - bh, histBarW, bh).fill(barColor);
        
        doc.fillColor(C.muted).fontSize(7).text(mk.slice(5), x, y + 85, { width: histBarW, align: 'center' });
        doc.text(String(count), x, y + 80 - bh - 10, { width: histBarW, align: 'center' });
    }

    // === SECCIÓN 3: MAPAS DE CALOR ===
    doc.addPage(); drawHeader(doc, '3. Mapas de Calor (Actividad Horaria/Semanal)');
    y = 70;
    
    // Heatmap actividad por hora
    doc.fillColor(C.primary).fontSize(11).font('Helvetica-Bold').text('Actividad por hora del día:', 55, y); y += 20;
    const maxHour = Math.max(...Object.values(byHour), 1);
    
    doc.fontSize(8).font('Helvetica');
    for (let h = 0; h < 24; h++) {
        const count = byHour[h] ?? 0;
        const pct = Math.round((count / maxHour) * 100);
        const barLen = Math.round((count / maxHour) * 200);
        
        // Color basado en intensidad
        const intensity = pct / 100;
        const color = pct > 70 ? C.danger : pct > 40 ? C.warning : C.success;
        
        doc.fillColor(C.secondary).text(`${String(h).padStart(2, '0')}:00`, 55, y, { width: 40 });
        doc.rect(100, y, barLen, 8).fill(color);
        doc.text(`${count} (${pct}%)`, 310, y, { width: 60 });
        y += 14;
    }
    
    y += 10;
    
    // Heatmap actividad por día de semana
    doc.fillColor(C.primary).fontSize(11).font('Helvetica-Bold').text('Actividad por día de la semana:', 55, y); y += 20;
    const maxDay = Math.max(...Object.values(byDayOfWeek), 1);
    
    doc.fontSize(10).font('Helvetica');
    for (const day of dayNames) {
        const count = byDayOfWeek[day] ?? 0;
        const pct = Math.round((count / maxDay) * 100);
        const barLen = Math.round((count / maxDay) * 250);
        
        const color = day === 'Sáb' || day === 'Dom' ? C.muted : C.accent;
        
        doc.fillColor(C.secondary).text(day, 55, y, { width: 40 });
        doc.rect(100, y, barLen, 10).fill(color);
        doc.text(`${count} sesiones (${pct}%)`, 360, y, { width: 80 });
        y += 16;
    }
    
    y += 10;
    
    // Mapa de calor de violaciones por hora
    doc.fillColor(C.danger).fontSize(11).font('Helvetica-Bold').text('Violaciones de velocidad por hora:', 55, y); y += 20;
    const maxViolHour = Math.max(...Object.values(violationsByHour), 1);
    
    doc.fontSize(8).font('Helvetica');
    for (let h = 0; h < 24; h++) {
        const count = violationsByHour[h] ?? 0;
        if (count === 0) continue;
        const pct = Math.round((count / maxViolHour) * 100);
        const barLen = Math.round((count / maxViolHour) * 200);
        
        doc.fillColor(C.secondary).text(`${String(h).padStart(2, '0')}:00`, 55, y, { width: 40 });
        doc.rect(100, y, barLen, 8).fill(C.danger);
        doc.text(`${count} viol.`, 310, y, { width: 60 });
        y += 14;
    }

    // === SECCIÓN 4: ANÁLISIS DE VELOCIDAD ===
    doc.addPage(); drawHeader(doc, '4. Análisis de Velocidad');
    y = 70;
    doc.fillColor(C.secondary).fontSize(11).font('Helvetica-Bold').text(`Total violaciones: ${speedViolations.length}`, 55, y); y += 25;
    
    // Por tipo
    doc.fillColor(C.primary).fontSize(10).font('Helvetica-Bold').text('Por tipo de violación:', 55, y); y += 18;
    const maxVT = Math.max(...Object.values(violationsByType), 1);
    for (const [vt, cnt] of Object.entries(violationsByType).sort((a, b) => b[1] - a[1])) {
        y = barRow(doc, vt, cnt, maxVT, 55, y, 280, C.danger);
    }
    
    y += 15;
    
    // Por tipo de vía
    doc.fillColor(C.primary).fontSize(10).font('Helvetica-Bold').text('Por tipo de vía:', 55, y); y += 18;
    const maxRT = Math.max(...Object.values(violationsByRoadType), 1);
    for (const [rt, cnt] of Object.entries(violationsByRoadType).sort((a, b) => b[1] - a[1])) {
        y = barRow(doc, rt, cnt, maxRT, 55, y, 280, C.warning);
    }

    // === SECCIÓN 5: ANÁLISIS DE ESTABILIDAD ===
    doc.addPage(); drawHeader(doc, '5. Análisis de Estabilidad');
    y = 70;
    doc.fillColor(C.secondary).fontSize(11).font('Helvetica-Bold').text(`Total eventos: ${stabilityEvents.length}`, 55, y); y += 25;
    
    // Por tipo
    doc.fillColor(C.primary).fontSize(10).font('Helvetica-Bold').text('Por tipo de evento:', 55, y); y += 18;
    const maxET = Math.max(...Object.values(eventsByType), 1);
    for (const [et, ec] of Object.entries(eventsByType).sort((a, b) => b[1] - a[1]).slice(0, 15)) {
        y = barRow(doc, et.length > 35 ? et.slice(0, 35) + '...' : et, ec, maxET, 55, y, 250, C.warning);
    }
    
    y += 15;
    
    // Por severidad
    doc.fillColor(C.primary).fontSize(10).font('Helvetica-Bold').text('Por severidad:', 55, y); y += 18;
    const maxES = Math.max(...Object.values(eventsBySeverity), 1);
    for (const [sev, cnt] of Object.entries(eventsBySeverity).sort((a, b) => b[1] - a[1])) {
        const clr = sev === 'GRAVE' ? C.danger : sev === 'MODERADA' ? C.warning : C.success;
        y = barRow(doc, sev, cnt, maxES, 55, y, 200, clr);
    }

    // === SECCIÓN 6: RANKING TOP 15 POR SCORE ===
    doc.addPage(); drawHeader(doc, '6. Ranking de Vehículos (Top 15 - Score)');
    y = 70;
    doc.fillColor(C.secondary).fontSize(10).font('Helvetica').text('Vehículos ordenados por score ponderado (sesiones×1 + estabilidad×2 + velocidad×1.5)', 55, y, { width: doc.page.width - 110 }); y += 20;
    
    y = tableHeader(doc, [
        { label: '#', w: 30, x: 55 },
        { label: 'Vehículo', w: 100, x: 90 },
        { label: 'Sesiones', w: 70, x: 195 },
        { label: 'Estab.', w: 60, x: 270 },
        { label: 'Vel.', w: 60, x: 335 },
        { label: 'Score', w: 70, x: 400 }
    ], y);
    
    for (let i = 0; i < top15ByScore.length; i++) {
        const v = top15ByScore[i];
        if (y > doc.page.height - 60) { doc.addPage(); drawHeader(doc, '6. Ranking (cont.)'); y = 70; }
        
        const rankColor = i < 3 ? C.warning : C.secondary;
        doc.fontSize(9).fillColor(rankColor).text(String(i + 1), 55, y, { width: 30 });
        doc.text(v.name, 90, y, { width: 100 });
        doc.text(String(v.sessions), 195, y, { width: 70 });
        doc.text(String(v.stability), 270, y, { width: 60 });
        doc.text(String(v.speed), 335, y, { width: 60 });
        doc.fillColor(C.primary).text(String(v.score.toFixed(0)), 400, y, { width: 70 });
        y += 14;
    }

    // === SECCIÓN 7: EFICIENCIA ===
    doc.addPage(); drawHeader(doc, '7. Eficiencia de Vehículos (Top 15)');
    y = 70;
    doc.fillColor(C.secondary).fontSize(10).font('Helvetica').text('Vehículos con mejor eficiencia (menos eventos por sesión) - mínimo 1 sesión', 55, y, { width: doc.page.width - 110 }); y += 20;
    
    y = tableHeader(doc, [
        { label: '#', w: 30, x: 55 },
        { label: 'Vehículo', w: 100, x: 90 },
        { label: 'Sesiones', w: 70, x: 195 },
        { label: 'Eventos', w: 70, x: 270 },
        { label: 'Eficiencia', w: 100, x: 345 }
    ], y);
    
    for (let i = 0; i < top15ByEfficiency.length; i++) {
        const v = top15ByEfficiency[i];
        if (y > doc.page.height - 60) { doc.addPage(); drawHeader(doc, '7. Eficiencia (cont.)'); y = 70; }
        
        const eff = v.efficiency.toFixed(2);
        const effColor = Number(eff) < 1 ? C.success : Number(eff) < 5 ? C.warning : C.danger;
        
        doc.fontSize(9).fillColor(C.secondary).text(String(i + 1), 55, y, { width: 30 });
        doc.text(v.name, 90, y, { width: 100 });
        doc.text(String(v.sessions), 195, y, { width: 70 });
        doc.text(String(v.stability + v.speed), 270, y, { width: 70 });
        doc.fillColor(effColor).text(eff + ' evt/ses', 345, y, { width: 100 });
        y += 14;
    }

    // === SECCIÓN 8: DETALLE POR VEHÍCULO (TOP 20) ===
    doc.addPage(); drawHeader(doc, '8. Detalle por Vehículo (Top 20)');
    y = 70;
    doc.fillColor(C.secondary).fontSize(10).font('Helvetica').text('Análisis detallado de los 20 vehículos con mayor actividad', 55, y, { width: doc.page.width - 110 }); y += 20;
    
    const top20Vehicles = vehicleRanking.slice(0, 20);
    for (let i = 0; i < top20Vehicles.length; i++) {
        const v = top20Vehicles[i];
        if (y > doc.page.height - 80) { doc.addPage(); drawHeader(doc, '8. Detalle (cont.)'); y = 70; }
        
        // Título del vehículo
        doc.fillColor(C.primary).fontSize(11).font('Helvetica-Bold').text(`${i + 1}. ${v.name} ${v.model ? `(${v.model})` : ''}`, 55, y); y += 16;
        
        // Estadísticas
        doc.fillColor(C.secondary).fontSize(9).font('Helvetica');
        doc.text(`   Sesiones: ${v.sessions} | Eventos estabilidad: ${v.stability} | Violaciones velocidad: ${v.speed} | Score: ${v.score.toFixed(0)}`, 55, y); y += 14;
        
        // Análisis de violaciones por tipo de vía para este vehículo
        const vehicleViolations = violationsRaw.filter(vl => vl.vehicleId === v.id);
        if (vehicleViolations.length > 0) {
            const byRoadForVehicle: Record<string, number> = {};
            for (const vl of vehicleViolations) {
                byRoadForVehicle[vl.roadType ?? 'N/A'] = (byRoadForVehicle[vl.roadType ?? 'N/A'] ?? 0) + 1;
            }
            doc.fillColor(C.muted).fontSize(8).font('Helvetica');
            const roadSummary = Object.entries(byRoadForVehicle).map(([rt, c]) => `${rt}: ${c}`).join(', ');
            doc.text(`   Violaciones por vía: ${roadSummary}`, 55, y, { width: doc.page.width - 110 }); y += 12;
        }
        y += 8;
    }

    // === SECCIÓN 9: GEOCERCAS ===
    doc.addPage(); drawHeader(doc, '9. Geocercas y Zonas');
    y = 70;
    doc.fillColor(C.secondary).fontSize(11).font('Helvetica-Bold').text(`Total: ${geofences.length} geocercas`, 55, y); y += 25;
    
    for (const [gt, gc] of Object.entries(geofencesByType).sort((a, b) => b[1] - a[1])) {
        doc.fillColor(C.secondary).fontSize(10).font('Helvetica').text(`• ${gt}: ${gc}`, 55, y); y += 16;
    }
    y += 10;
    
    doc.fillColor(C.primary).fontSize(10).font('Helvetica-Bold').text('Listado:', 55, y); y += 18;
    for (const g of geofences.slice(0, 30)) {
        if (y > doc.page.height - 60) { doc.addPage(); drawHeader(doc, '9. Geocercas (cont.)'); y = 70; }
        doc.fillColor(C.secondary).fontSize(8).font('Helvetica').text(`${g.name} (${g.type ?? 'N/A'}) — ${g.createdAt?.toLocaleDateString('es-ES') ?? 'N/A'}`, 55, y); y += 12;
    }

    // === SECCIÓN 10: KPIs ===
    doc.addPage(); drawHeader(doc, '10. KPIs Operativos');
    y = 70;
    if (kpis.length === 0) { doc.fillColor(C.muted).fontSize(11).font('Helvetica').text('Sin KPIs para este período.', 55, y); }
    else {
        doc.fillColor(C.secondary).fontSize(10).font('Helvetica').text(`Total registros: ${kpis.length}`, 55, y); y += 20;
        
        y = tableHeader(doc, [
            { label: 'Fecha', w: 90, x: 55 },
            { label: 'T. Operativo', w: 90, x: 150 },
            { label: 'Distancia (km)', w: 90, x: 245 },
            { label: 'Eventos', w: 60, x: 340 },
        ], y);
        
        for (const kpi of kpis.slice(0, 50)) {
            if (y > doc.page.height - 60) { doc.addPage(); drawHeader(doc, '10. KPIs (cont.)'); y = 70; }
            doc.fontSize(8).fillColor(C.secondary);
            doc.text(kpi.date?.toLocaleDateString('es-ES') ?? 'N/A', 55, y, { width: 90 });
            doc.text(String(kpi.totalTimeOperational ?? 0), 150, y, { width: 90 });
            doc.text(Number(kpi.totalDistanceKm ?? 0).toFixed(1), 245, y, { width: 90 });
            doc.text(String(kpi.totalEvents ?? 0), 340, y, { width: 60 });
            y += 12;
        }
    }

    // === SECCIÓN 11: CALIDAD DE DATOS ===
    doc.addPage(); drawHeader(doc, '11. Indicadores de Calidad de Datos');
    y = 70;
    
    // Calcular métricas de calidad
    const sessionsWithEndTime = sessions.filter(s => s.endTime).length;
    const sessionsWithEndPct = sessions.length > 0 ? (sessionsWithEndTime / sessions.length) * 100 : 0;
    
    const eventsWithGPS = stabilityEvents.filter(e => e.lat != null && e.lon != null).length;
    const eventsWithGPSpct = stabilityEvents.length > 0 ? (eventsWithGPS / stabilityEvents.length) * 100 : 0;
    
    const violationsWithSpeed = speedViolations.filter(v => v.speed != null && v.speedLimit != null).length;
    const violationsWithSpeedPct = speedViolations.length > 0 ? (violationsWithSpeed / speedViolations.length) * 100 : 0;
    
    const avgSessionDuration = totalDurationMin / (sessionsWithEndTime || 1);
    
    doc.fillColor(C.primary).fontSize(11).font('Helvetica-Bold').text('Métricas de calidad:', 55, y); y += 20;
    
    // Sesiones completas
    const sessionCompleteColor = sessionsWithEndPct > 90 ? C.success : sessionsWithEndPct > 70 ? C.warning : C.danger;
    doc.fillColor(C.secondary).fontSize(10).font('Helvetica');
    doc.text(`• Sesiones con hora fin: ${sessionsWithEndTime}/${sessions.length} (${sessionsWithEndPct.toFixed(1)}%)`, 55, y); y += 16;
    doc.rect(55, y - 4, (sessionsWithEndPct / 100) * 200, 8).fill(sessionCompleteColor); y += 20;
    
    // GPS en eventos
    const gpsColor = eventsWithGPSpct > 90 ? C.success : eventsWithGPSpct > 70 ? C.warning : C.danger;
    doc.text(`• Eventos con coordenadas GPS: ${eventsWithGPS}/${stabilityEvents.length} (${eventsWithGPSpct.toFixed(1)}%)`, 55, y); y += 16;
    doc.rect(55, y - 4, (eventsWithGPSpct / 100) * 200, 8).fill(gpsColor); y += 20;
    
    // Velocidad en violaciones
    const speedColor = violationsWithSpeedPct > 90 ? C.success : violationsWithSpeedPct > 70 ? C.warning : C.danger;
    doc.text(`• Violaciones con datos de velocidad: ${violationsWithSpeed}/${speedViolations.length} (${violationsWithSpeedPct.toFixed(1)}%)`, 55, y); y += 16;
    doc.rect(55, y - 4, (violationsWithSpeedPct / 100) * 200, 8).fill(speedColor); y += 20;
    
    // Duración promedio
    doc.text(`• Duración promedio de sesión: ${avgSessionDuration.toFixed(1)} minutos`, 55, y); y += 20;
    
    // Vehículos activos vs total
    const activeVehPct = vehicles.length > 0 ? (uniqueVehiclesWithSessions / vehicles.length) * 100 : 0;
    doc.text(`• Vehículos con actividad: ${uniqueVehiclesWithSessions}/${vehicles.length} (${activeVehPct.toFixed(1)}%)`, 55, y);

    // === SECCIÓN 12: CONCLUSIONES Y RECOMENDACIONES ===
    doc.addPage(); drawHeader(doc, '12. Conclusiones y Recomendaciones');
    y = 70;
    
    const avgSessPerVeh = uniqueVehiclesWithSessions > 0 ? (sessions.length / uniqueVehiclesWithSessions).toFixed(1) : '0';
    const avgEvtPerSess = sessions.length > 0 ? (stabilityEvents.length / sessions.length).toFixed(2) : '0';
    const mostActiveMonth = monthKeys.reduce((a, b) => (byMonth[a]?.length ?? 0) >= (byMonth[b]?.length ?? 0) ? a : b, monthKeys[0] ?? 'N/A');
    const topVehicleId = Object.entries(sessionsByVehicle).sort((a, b) => b[1] - a[1])[0]?.[0];
    const topVehicle = vehicles.find(v => v.id === topVehicleId);
    
    // Hallazgos
    doc.fillColor(C.primary).fontSize(12).font('Helvetica-Bold').text('Hallazgos principales:', 55, y); y += 20;
    
    const conclusions = [
        `${sessions.length} sesiones en ${uniqueVehiclesWithSessions} vehículos activos durante 6 meses`,
        `Promedio: ${avgSessPerVeh} sesiones por vehículo activo`,
        `${stabilityEvents.length} eventos de estabilidad (${avgEvtPerSess} por sesión promedio)`,
        `${speedViolations.length} violaciones de velocidad`,
        `Mes más activo: ${mostActiveMonth} (${byMonth[mostActiveMonth]?.length ?? 0} sesiones)`,
        `${geofences.length} geocercas configuradas`,
        topVehicle ? `Vehículo más activo: ${topVehicle.licensePlate || topVehicle.id.slice(0,8)}` : '',
        `Varianza diaria: ${varianceSessions.toFixed(1)} (desv. est. ${stdDevSessions.toFixed(1)})`,
        `Días outlier: ${outlierDays.length}`,
    ].filter(Boolean);
    
    for (const c of conclusions) {
        doc.fillColor(C.secondary).fontSize(10).font('Helvetica').text(`• ${c}`, 55, y, { width: doc.page.width - 110 }); y += 16;
    }
    
    y += 15;
    
    // Recomendaciones
    doc.fillColor(C.accent).fontSize(12).font('Helvetica-Bold').text('Recomendaciones:', 55, y); y += 20;
    
    const recommendations: string[] = [];
    
    // Basado en datos
    if (eventsBySeverity['GRAVE'] && eventsBySeverity['GRAVE'] > stabilityEvents.length * 0.1) {
        recommendations.push('⚠️ Alto porcentaje de eventos GRAVE - revisar formación de conductores');
    }
    if (speedViolations.length > sessions.length * 0.5) {
        recommendations.push('🚨 Alta tasa de violaciones de velocidad - revisar límites en rutas frecuentes');
    }
    if (outlierDays.length > 5) {
        recommendations.push(`📊 Alta variabilidad diaria detectada (${outlierDays.length} días outlier) - investigar causas`);
    }
    if (uniqueVehiclesWithSessions < vehicles.length * 0.5) {
        recommendations.push(`🚗 ${vehicles.length - uniqueVehiclesWithSessions} vehículos sin actividad - revisar disponibilidad`);
    }
    
    // Recomendaciones generales
    recommendations.push('📈 Monitorizar vehículos con menor eficiencia para identificar patrones de riesgo');
    recommendations.push('🗓️ Planificar mantenimiento preventivo en vehículos con mayor número de eventos');
    recommendations.push('📍 Revisar geocercas con pocas alertas - posible desactualización');
    recommendations.push('✅ Continuar monitoreo de calidad de datos para mantener >90% completitud');
    
    for (const r of recommendations) {
        doc.fillColor(C.secondary).fontSize(10).font('Helvetica').text(r, 55, y, { width: doc.page.width - 110 }); y += 18;
    }
    
    y += 20;
    doc.fillColor(C.muted).fontSize(9).font('Helvetica').text(`Generado por DobackSoft V3 - ${now.toLocaleDateString('es-ES')} ${now.toLocaleTimeString('es-ES')}`, 55, y);

    // === GUARDAR PDF ===
    const dest = path.join(REPORTS_OUTPUT_DIR, `reporte_TODO_EN_1_V2_${orgName.replace(/\s+/g, '_')}_6meses.pdf`);
    return new Promise<string>((resolve, reject) => {
        doc.on('end', () => {
            const pdfBuffer = Buffer.concat(buffers);
            fs.writeFileSync(dest, pdfBuffer);
            logger.info(`✅ TODO-EN-1 V2: ${dest} (${(pdfBuffer.length / 1024).toFixed(1)} KB)`);
            resolve(dest);
        });
        doc.on('error', reject);
        doc.end();
    });
}

    // ── Agregaciones ────────────────────────────────────────────
    const byMonth: Record<string, typeof sessions> = {};
    const byWeek: Record<string, typeof sessions> = {};
    const byDay: Record<string, typeof sessions> = {};
    const eventsByType: Record<string, number> = {};
    const eventsBySeverity: Record<string, number> = {};
    const eventsByVehicle: Record<string, number> = {};
    const violationsByType: Record<string, number> = {};
    const violationsByRoadType: Record<string, number> = {};
    const sessionsByVehicle: Record<string, number> = {};
    const vehicleCreationMonths: Record<string, number> = {};
    const geofencesByType: Record<string, number> = {};

    for (const v of vehicles) {
        const mk = v.createdAt?.toISOString().slice(0, 7) ?? 'unknown';
        vehicleCreationMonths[mk] = (vehicleCreationMonths[mk] ?? 0) + 1;
    }
    for (const s of sessions) {
        const d = s.startTime;
        const monthKey = d.toISOString().slice(0, 7);
        const weekKey = getWeekKey(d);
        const dayKey = d.toISOString().slice(0, 10);
        if (!byMonth[monthKey]) byMonth[monthKey] = [];
        byMonth[monthKey].push(s);
        if (!byWeek[weekKey]) byWeek[weekKey] = [];
        byWeek[weekKey].push(s);
        if (!byDay[dayKey]) byDay[dayKey] = [];
        byDay[dayKey].push(s);
        sessionsByVehicle[s.vehicleId] = (sessionsByVehicle[s.vehicleId] ?? 0) + 1;
    }
    for (const e of stabilityEvents) {
        eventsByType[e.type ?? 'N/A'] = (eventsByType[e.type ?? 'N/A'] ?? 0) + 1;
        eventsBySeverity[e.severity ?? 'N/A'] = (eventsBySeverity[e.severity ?? 'N/A'] ?? 0) + 1;
        const vehicleId = e.Session?.vehicleId ?? 'unknown';
        eventsByVehicle[vehicleId] = (eventsByVehicle[vehicleId] ?? 0) + 1;
    }
    for (const v of speedViolations) {
        violationsByType[v.violationType] = (violationsByType[v.violationType] ?? 0) + 1;
        violationsByRoadType[v.roadType ?? 'N/A'] = (violationsByRoadType[v.roadType ?? 'N/A'] ?? 0) + 1;
    }
    for (const g of geofences) {
        geofencesByType[g.type ?? 'sin tipo'] = (geofencesByType[g.type ?? 'sin tipo'] ?? 0) + 1;
    }

    const uniqueVehiclesWithSessions = new Set(sessions.map(s => s.vehicleId)).size;
    const totalDurationMin = sessions.reduce((sum, s) => s.endTime ? sum + (new Date(s.endTime).getTime() - new Date(s.startTime).getTime()) / 60000 : sum, 0);

    // ── PDF ──────────────────────────────────────────────────────
    const doc = new PDFDocument({ size: 'A4', margins: { top: 60, bottom: 60, left: 55, right: 55 }, autoFirstPage: false, bufferPages: true,
        info: { Title: `${orgName} — Reporte Integral`, Author: 'DobackSoft V3', Subject: '6 meses', CreationDate: now } });
    const buffers: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => buffers.push(chunk));

    // ── PORTADA ──
    doc.addPage();
    doc.rect(0, 0, doc.page.width, doc.page.height).fill(C.primary);
    doc.fontSize(36).fillColor(C.white).font('Helvetica-Bold').text(orgName.toUpperCase(), 55, 180, { align: 'center', width: doc.page.width - 110 });
    doc.fontSize(20).font('Helvetica').text('REPORTE INTEGRAL DE FLOTA', 55, 240, { align: 'center', width: doc.page.width - 110 });
    doc.fontSize(14).fillColor('#a0aec0').text(`Período: ${PERIOD_6M.from} → ${PERIOD_6M.to}`, 55, 290, { align: 'center', width: doc.page.width - 110 });
    doc.fontSize(11).fillColor('#cbd5e0');
    doc.text(`Generado: ${now.toLocaleDateString('es-ES')} ${now.toLocaleTimeString('es-ES')}`, 55, 340, { align: 'center', width: doc.page.width - 110 });
    doc.text(`Vehículos: ${vehicles.length} | Sesiones: ${sessions.length}`, 55, 360, { align: 'center', width: doc.page.width - 110 });
    doc.text(`Estabilidad: ${stabilityEvents.length} eventos | Velocidad: ${speedViolations.length} violaciones`, 55, 380, { align: 'center', width: doc.page.width - 110 });
    doc.text(`Geocercas: ${geofences.length} | KPIs: ${kpis.length}`, 55, 400, { align: 'center', width: doc.page.width - 110 });
    doc.fontSize(9).fillColor('#4a5568').text('DobackSoft V3 — Análisis de Estabilidad y Telemetría Vehicular', 55, doc.page.height - 80, { align: 'center', width: doc.page.width - 110 });

    // ── ÍNDICE ──
    doc.addPage(); drawHeader(doc, 'Índice');
    let y = 100;
    const toc = ['1. Resumen Ejecutivo', '2. Evolución Mensual', '3. Desglose Semanal', '4. Desglose Diario',
        '5. Análisis de Velocidad', '6. Análisis de Estabilidad', '7. Geocercas y Zonas', '8. Vehículos',
        '9. KPIs Operativos', '10. Cronograma: Creación vs Mediciones', '11. Conclusiones'];
    for (const t of toc) { doc.fillColor(C.secondary).fontSize(12).font('Helvetica').text(t, 70, y); y += 22; }

    // ── SECCIÓN 1: RESUMEN EJECUTIVO ──
    doc.addPage(); drawHeader(doc, '1. Resumen Ejecutivo');
    y = 70;
    kpiBox(doc, 'Sesiones', String(sessions.length), '', 55, y, C.accent);
    kpiBox(doc, 'Vehículos Activos', String(uniqueVehiclesWithSessions), `de ${vehicles.length}`, 200, y, C.success);
    kpiBox(doc, 'Duración Total', `${totalDurationMin.toFixed(0)} min`, `${(totalDurationMin / 60).toFixed(1)}h`, 345, y, C.warning);
    y += 75;
    kpiBox(doc, 'Eventos Estab.', String(stabilityEvents.length), `${Object.keys(eventsByType).length} tipos`, 55, y, C.danger);
    kpiBox(doc, 'Viol. Velocidad', String(speedViolations.length), `${Object.keys(violationsByType).length} tipos`, 200, y, C.accent);
    kpiBox(doc, 'Geocercas', String(geofences.length), `${Object.keys(geofencesByType).length} tipos`, 345, y, C.secondary);
    y += 80;
    doc.fillColor(C.secondary).fontSize(10).font('Helvetica');
    doc.text(`Organización: ${orgName} | Período: ${PERIOD_6M.from} → ${PERIOD_6M.to}`, 55, y);

    // ── SECCIÓN 2: EVOLUCIÓN MENSUAL ──
    doc.addPage(); drawHeader(doc, '2. Evolución Mensual');
    y = 70;
    const monthKeys = Object.keys(byMonth).sort();
    const maxMonthSessions = Math.max(...monthKeys.map(mk => byMonth[mk]?.length ?? 0), 1);
    y = tableHeader(doc, [
        { label: 'Mes', w: 90, x: 55 }, { label: 'Sesiones', w: 80, x: 150 },
        { label: 'Vehículos', w: 80, x: 235 }, { label: 'Eventos', w: 80, x: 320 },
        { label: 'Viol.', w: 80, x: 405 }, { label: 'Dur.(h)', w: 80, x: 490 }
    ], y);
    for (const mk of monthKeys) {
        const ms = byMonth[mk];
        const mv = new Set(ms.map(s => s.vehicleId)).size;
        const me = stabilityEvents.filter(e => e.timestamp.toISOString().slice(0, 7) === mk).length;
        const mvv = speedViolations.filter(v => v.timestamp.toISOString().slice(0, 7) === mk).length;
        const md = ms.reduce((s, sess) => s + (sess.endTime ? (new Date(sess.endTime).getTime() - new Date(sess.startTime).getTime()) / 3600000 : 0), 0);
        doc.fontSize(9).font('Helvetica').fillColor(C.secondary);
        doc.text(mk, 55, y, { width: 90 }).text(String(ms.length), 150, y, { width: 80 })
            .text(String(mv), 235, y, { width: 80 }).text(String(me), 320, y, { width: 80 })
            .text(String(mvv), 405, y, { width: 80 }).text(md.toFixed(1), 490, y, { width: 80 });
        y += 18;
    }
    // Barras
    y += 10; doc.fillColor(C.primary).fontSize(11).font('Helvetica-Bold').text('Tendencia de Sesiones', 55, y); y += 20;
    const barW = Math.min(65, (doc.page.width - 110 - 20) / monthKeys.length - 5);
    for (let i = 0; i < monthKeys.length; i++) {
        const mk = monthKeys[i]; const count = byMonth[mk]?.length ?? 0;
        const bh = (count / maxMonthSessions) * 120;
        const x = 55 + i * (barW + 10);
        doc.rect(x, y + 130 - bh, barW, bh).fill(C.accent);
        doc.fillColor(C.muted).fontSize(7).font('Helvetica').text(mk.slice(5), x, y + 135, { width: barW, align: 'center' });
        doc.text(String(count), x, y + 130 - bh - 12, { width: barW, align: 'center' });
    }

    // ── SECCIÓN 3: DESGLOSE SEMANAL ──
    doc.addPage(); drawHeader(doc, '3. Desglose Semanal');
    y = 70;
    const weekKeys = Object.keys(byWeek).sort();
    const maxWeekSessions = Math.max(...weekKeys.map(wk => byWeek[wk]?.length ?? 0), 1);
    for (const wk of weekKeys) {
        if (y > doc.page.height - 60) { doc.addPage(); drawHeader(doc, '3. Desglose Semanal (cont.)'); y = 70; }
        const ws = byWeek[wk]; const wv = new Set(ws.map(s => s.vehicleId)).size;
        const bw = Math.min(200, (ws.length / maxWeekSessions) * 200);
        doc.fillColor(C.secondary).fontSize(9).font('Helvetica');
        doc.text(wk, 55, y, { width: 120 }).text(String(ws.length), 180, y, { width: 60 }).text(String(wv), 245, y, { width: 50 });
        doc.rect(300, y + 2, bw, 10).fill(C.accent);
        y += 16;
    }

    // ── SECCIÓN 4: DESGLOSE DIARIO ──
    doc.addPage(); drawHeader(doc, '4. Desglose Diario (últimas 4 semanas)');
    y = 70;
    const recentDays = Object.keys(byDay).sort().slice(-28);
    const maxDaySessions = Math.max(...recentDays.map(d => byDay[d]?.length ?? 0), 1);
    for (const dk of recentDays) {
        if (y > doc.page.height - 60) { doc.addPage(); drawHeader(doc, '4. Desglose Diario (cont.)'); y = 70; }
        const ds = byDay[dk] ?? []; const dv = new Set(ds.map(s => s.vehicleId)).size;
        const bw = Math.min(180, (ds.length / maxDaySessions) * 180);
        doc.fillColor(C.secondary).fontSize(8).font('Helvetica');
        doc.text(dk, 55, y, { width: 100 }).text(String(ds.length), 160, y, { width: 50 }).text(String(dv), 220, y, { width: 40 });
        doc.rect(270, y + 2, bw, 8).fill(C.success);
        y += 14;
    }

    // ── SECCIÓN 5: VELOCIDAD ──
    doc.addPage(); drawHeader(doc, '5. Análisis de Velocidad');
    y = 70;
    doc.fillColor(C.secondary).fontSize(11).font('Helvetica-Bold').text(`Total violaciones: ${speedViolations.length}`, 55, y); y += 25;
    doc.fillColor(C.primary).fontSize(10).font('Helvetica-Bold').text('Por tipo:', 55, y); y += 18;
    const maxVT = Math.max(...Object.values(violationsByType), 1);
    for (const [vt, cnt] of Object.entries(violationsByType).sort((a, b) => b[1] - a[1])) y = barRow(doc, vt, cnt, maxVT, 55, y, 300, C.danger);
    y += 10; doc.fillColor(C.primary).fontSize(10).font('Helvetica-Bold').text('Por tipo de vía:', 55, y); y += 18;
    for (const [rt, cnt] of Object.entries(violationsByRoadType).sort((a, b) => b[1] - a[1])) {
        doc.fillColor(C.secondary).fontSize(9).font('Helvetica').text(`${rt}: ${cnt}`, 55, y); y += 14;
    }

    // ── SECCIÓN 6: ESTABILIDAD ──
    doc.addPage(); drawHeader(doc, '6. Análisis de Estabilidad');
    y = 70;
    doc.fillColor(C.secondary).fontSize(11).font('Helvetica-Bold').text(`Total eventos: ${stabilityEvents.length}`, 55, y); y += 25;
    doc.fillColor(C.primary).fontSize(10).font('Helvetica-Bold').text('Por tipo:', 55, y); y += 18;
    const maxET = Math.max(...Object.values(eventsByType), 1);
    for (const [et, ec] of Object.entries(eventsByType).sort((a, b) => b[1] - a[1])) y = barRow(doc, et, ec, maxET, 55, y, 300, C.warning);
    y += 10; doc.fillColor(C.primary).fontSize(10).font('Helvetica-Bold').text('Por severidad:', 55, y); y += 18;
    for (const [sev, cnt] of Object.entries(eventsBySeverity).sort((a, b) => b[1] - a[1])) {
        const clr = sev === 'GRAVE' ? C.danger : sev === 'MODERADA' ? C.warning : C.success;
        y = barRow(doc, sev, cnt, Math.max(...Object.values(eventsBySeverity), 1), 55, y, 200, clr);
    }
    y += 10; doc.fillColor(C.primary).fontSize(10).font('Helvetica-Bold').text('Top 10 vehículos con más eventos:', 55, y); y += 18;
    for (const [vid, cnt] of Object.entries(eventsByVehicle).sort((a, b) => b[1] - a[1]).slice(0, 10)) {
        const veh = vehicles.find(v => v.id === vid);
        doc.fillColor(C.secondary).fontSize(9).font('Helvetica').text(`${veh ? `${veh.licensePlate} (${veh.model ?? 'N/A'})` : vid.slice(0, 8)}: ${cnt}`, 55, y); y += 14;
    }

    // ── SECCIÓN 7: GEOCERCAS ──
    doc.addPage(); drawHeader(doc, '7. Geocercas y Zonas');
    y = 70;
    doc.fillColor(C.secondary).fontSize(11).font('Helvetica-Bold').text(`Total: ${geofences.length} geocercas`, 55, y); y += 25;
    for (const [gt, gc] of Object.entries(geofencesByType).sort((a, b) => b[1] - a[1])) {
        doc.fillColor(C.secondary).fontSize(10).font('Helvetica').text(`• ${gt}: ${gc}`, 55, y); y += 16;
    }
    y += 10; doc.fillColor(C.primary).fontSize(10).font('Helvetica-Bold').text('Listado:', 55, y); y += 18;
    for (const g of geofences.slice(0, 40)) {
        if (y > doc.page.height - 60) { doc.addPage(); drawHeader(doc, '7. Geocercas (cont.)'); y = 70; }
        doc.fillColor(C.secondary).fontSize(8).font('Helvetica').text(`${g.name} (${g.type ?? 'N/A'}) — ${g.createdAt?.toLocaleDateString('es-ES') ?? 'N/A'}`, 55, y); y += 12;
    }

    // ── SECCIÓN 8: VEHÍCULOS ──
    doc.addPage(); drawHeader(doc, '8. Vehículos');
    y = 70;
    y = tableHeader(doc, [
        { label: 'Matrícula', w: 100, x: 55 }, { label: 'Modelo', w: 120, x: 160 },
        { label: 'Tipo', w: 80, x: 285 }, { label: 'Ses.', w: 50, x: 370 },
        { label: 'Evt.', w: 50, x: 425 }, { label: 'Creado', w: 80, x: 480 }
    ], y);
    for (const v of vehicles) {
        if (y > doc.page.height - 60) { doc.addPage(); drawHeader(doc, '8. Vehículos (cont.)'); y = 70; }
        doc.fontSize(8).font('Helvetica').fillColor(C.secondary);
        doc.text(v.licensePlate ?? 'N/A', 55, y, { width: 100 }).text(v.model ?? 'N/A', 160, y, { width: 120 })
            .text(v.type ?? 'N/A', 285, y, { width: 80 }).text(String(sessionsByVehicle[v.id] ?? 0), 370, y, { width: 50 })
            .text(String(eventsByVehicle[v.id] ?? 0), 425, y, { width: 50 }).text(v.createdAt?.toLocaleDateString('es-ES') ?? 'N/A', 480, y, { width: 80 });
        y += 13;
    }

    // ── SECCIÓN 9: KPIs ──
    doc.addPage(); drawHeader(doc, '9. KPIs Operativos');
    y = 70;
    if (kpis.length === 0) { doc.fillColor(C.muted).fontSize(11).font('Helvetica').text('Sin KPIs para este período.', 55, y); }
    else {
        y = tableHeader(doc, [
            { label: 'Fecha', w: 100, x: 55 },
            { label: 'Vehículo', w: 80, x: 160 },
            { label: 'T. Operativo', w: 100, x: 245 },
            { label: 'Dist. (km)', w: 80, x: 350 },
            { label: 'Eventos', w: 60, x: 435 },
        ], y);
        for (const kpi of kpis.slice(0, 60)) {
            if (y > doc.page.height - 60) { doc.addPage(); drawHeader(doc, '9. KPIs (cont.)'); y = 70; }
            doc.fontSize(8).font('Helvetica').fillColor(C.secondary);
            doc.text(kpi.date?.toLocaleDateString('es-ES') ?? 'N/A', 55, y, { width: 100 })
                .text((kpi.vehicleId ?? '').slice(0, 8), 160, y, { width: 80 })
                .text(String(kpi.totalTimeOperational ?? 0), 245, y, { width: 100 })
                .text(Number(kpi.totalDistanceKm ?? 0).toFixed(2), 350, y, { width: 80 })
                .text(String(kpi.totalEvents ?? 0), 435, y, { width: 60 });
            y += 13;
        }
    }

    // ── SECCIÓN 10: CRONOGRAMA ──
    doc.addPage(); drawHeader(doc, '10. Cronograma: Creación vs Mediciones');
    y = 70;
    doc.fillColor(C.secondary).fontSize(10).font('Helvetica').text('Comparativa entre la creación de infraestructura y la actividad real de medición.', 55, y, { width: doc.page.width - 110 });
    y += 30;
    doc.fillColor(C.primary).fontSize(10).font('Helvetica-Bold').text('Creación de vehículos:', 55, y); y += 18;
    const maxVC = Math.max(...Object.values(vehicleCreationMonths), 1);
    for (const [mk, cnt] of Object.entries(vehicleCreationMonths).sort()) {
        y = barRow(doc, mk, cnt, maxVC, 55, y, 300, C.success);
        if (y > doc.page.height - 60) break;
    }
    y += 15;
    doc.fillColor(C.primary).fontSize(10).font('Helvetica-Bold').text('Sesiones (misma escala):', 55, y); y += 18;
    const maxSM = Math.max(...monthKeys.map(mk => byMonth[mk]?.length ?? 0), 1);
    for (const mk of Object.keys(vehicleCreationMonths).concat(monthKeys).filter((v, i, a) => a.indexOf(v) === i).sort()) {
        const cnt = byMonth[mk]?.length ?? 0;
        if (cnt === 0) continue;
        y = barRow(doc, mk, cnt, maxSM, 55, y, 300, C.accent);
        if (y > doc.page.height - 60) break;
    }

    // ── SECCIÓN 11: CONCLUSIONES ──
    doc.addPage(); drawHeader(doc, '11. Conclusiones');
    y = 70;
    const avgSessPerVeh = uniqueVehiclesWithSessions > 0 ? (sessions.length / uniqueVehiclesWithSessions).toFixed(1) : '0';
    const avgEvtPerSess = sessions.length > 0 ? (stabilityEvents.length / sessions.length).toFixed(2) : '0';
    const mostActiveMonth = monthKeys.reduce((a, b) => (byMonth[a]?.length ?? 0) >= (byMonth[b]?.length ?? 0) ? a : b, monthKeys[0] ?? 'N/A');
    const topVehicleId = Object.entries(sessionsByVehicle).sort((a, b) => b[1] - a[1])[0]?.[0];
    const topVehicle = vehicles.find(v => v.id === topVehicleId);

    const conclusions = [
        `${sessions.length} sesiones en ${uniqueVehiclesWithSessions} vehículos activos durante 6 meses`,
        `Promedio: ${avgSessPerVeh} sesiones/vehículo activo`,
        `${stabilityEvents.length} eventos de estabilidad (${avgEvtPerSess} por sesión promedio)`,
        `${speedViolations.length} violaciones de velocidad`,
        `Mes más activo: ${mostActiveMonth} (${byMonth[mostActiveMonth]?.length ?? 0} sesiones)`,
        `${geofences.length} geocercas configuradas`,
        topVehicle ? `Vehículo más activo: ${topVehicle.licensePlate} (${topVehicle.model ?? 'N/A'})` : '',
        `${Object.keys(eventsByType).length} tipos de eventos detectados`,
    ].filter(Boolean);

    for (const c of conclusions) {
        doc.fillColor(C.secondary).fontSize(11).font('Helvetica');
        doc.text(`• ${c}`, 55, y, { width: doc.page.width - 110 }); y += 20;
    }
    y += 30;
    doc.fillColor(C.muted).fontSize(9).font('Helvetica').text('Generado por DobackSoft V3', 55, y);
    doc.text(`${now.toLocaleDateString('es-ES')} ${now.toLocaleTimeString('es-ES')}`, 55, y + 14);

    // ── Finalizar ──
    const dest = path.join(REPORTS_OUTPUT_DIR, `reporte_TODO_EN_1_${orgName.replace(/\s+/g, '_')}_6meses.pdf`);
    return new Promise<string>((resolve, reject) => {
        doc.on('end', () => {
            const pdfBuffer = Buffer.concat(buffers);
            fs.writeFileSync(dest, pdfBuffer);
            logger.info(`✅ TODO-EN-1: ${dest} (${(pdfBuffer.length / 1024).toFixed(1)} KB)`);
            resolve(dest);
        });
        doc.on('error', reject);
        doc.end();
    });
}

function copyIfExists(src: string, dest: string) {
    if (!fs.existsSync(src)) return false;
    fs.copyFileSync(src, dest);
    return true;
}

function generateHistoricalHtmlIndex() {
    const dateTag = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const files = fs.readdirSync(REPORTS_OUTPUT_DIR)
        .filter((f) => f.startsWith('reporte_') && (f.endsWith('.pdf') || f.endsWith('.json')))
        .sort();

    const items = files
        .map((f) => {
            const sizeKb = (fs.statSync(path.join(REPORTS_OUTPUT_DIR, f)).size / 1024).toFixed(1);
            return `<li><strong>${f}</strong> - ${sizeKb} KB</li>`;
        })
        .join('\n');

    const html = `<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <title>Historico Reportes 6 Meses</title>
  <style>
    body { font-family: Arial, sans-serif; margin: 24px; color: #1a202c; }
    h1 { color: #1a365d; }
    .meta { color: #4a5568; margin-bottom: 16px; }
    li { margin: 6px 0; }
  </style>
</head>
<body>
  <h1>Historico de Reportes - 6 Meses</h1>
  <div class="meta">Bomberos Madrid | Periodo: ${PERIOD_6M.from} -> ${PERIOD_6M.to}</div>
  <div class="meta">Generado: ${new Date().toLocaleString('es-ES')}</div>
  <ul>${items}</ul>
</body>
</html>`;

    fs.writeFileSync(path.join(REPORTS_OUTPUT_DIR, 'reporte_historico_6meses.html'), html);
    fs.writeFileSync(path.join(REPORTS_OUTPUT_DIR, `reporte_historico_6meses_${dateTag}.html`), html);
}

function createCompatibilityOutputs() {
    copyIfExists(
        path.join(REPORTS_OUTPUT_DIR, 'reporte_historico_6meses.pdf'),
        path.join(REPORTS_OUTPUT_DIR, 'reporte_6meses_oct2025_abr2026.pdf')
    );
    copyIfExists(
        path.join(REPORTS_OUTPUT_DIR, 'reporte_mensual_mar2026.pdf'),
        path.join(REPORTS_OUTPUT_DIR, 'reporte_marzo2026.pdf')
    );
    copyIfExists(
        path.join(REPORTS_OUTPUT_DIR, 'reporte_mensual_mar2026.pdf'),
        path.join(REPORTS_OUTPUT_DIR, 'reporte_marzo_2026.pdf')
    );

    generateHistoricalHtmlIndex();
}

// ─── MAIN ──────────────────────────────────────────────────────────
async function main() {
    logger.info('🚀 Iniciando generación de reportes CMA...');
    logger.info(`Org: ${ORG_ID} | Período: ${PERIOD_6M.from} → ${PERIOD_6M.to}`);
    ensureDir();

    const org = await prisma.organization.findUnique({ where: { id: ORG_ID }, select: { name: true } });
    logger.info(`Organización: ${org?.name ?? 'N/A'}`);

    const results: { name: string; path: string | null; error?: string }[] = [];

    const tasks: { name: string; fn: () => Promise<string | null> }[] = [
        { name: 'Fichas vehículos', fn: generateFichasReport },
        { name: 'Incidentes (JSON+PDF)', fn: generateIncidentsReport },
        { name: 'Mensual oct 2025', fn: () => generateMonthly('2025-10-01', '2025-11-01', 'oct2025') },
        { name: 'Mensual nov 2025', fn: () => generateMonthly('2025-11-01', '2025-12-01', 'nov2025') },
        { name: 'Mensual dic 2025', fn: () => generateMonthly('2025-12-01', '2026-01-01', 'dic2025') },
        { name: 'Mensual ene 2026', fn: () => generateMonthly('2026-01-01', '2026-02-01', 'ene2026') },
        { name: 'Mensual feb 2026', fn: () => generateMonthly('2026-02-01', '2026-03-01', 'feb2026') },
        { name: 'Mensual mar 2026', fn: () => generateMonthly('2026-03-01', '2026-04-01', 'mar2026') },
        { name: 'TODO-EN-1 V2', fn: generateAllInOneReportV2 },
    ];

    for (const task of tasks) {
        try {
            const p = await task.fn();
            results.push({ name: task.name, path: p });
        } catch (e) {
            logger.error(`❌ ${task.name}:`, e);
            results.push({ name: task.name, path: null, error: String(e) });
        }
    }

    createCompatibilityOutputs();

    logger.info('\n═══════════════════════════════════════════════');
    logger.info('📋 RESUMEN DE REPORTES GENERADOS');
    logger.info('═══════════════════════════════════════════════');
    for (const r of results) {
        if (r.path) {
            const size = fs.statSync(r.path).size;
            logger.info(`✅ ${r.name}: ${(size / 1024).toFixed(1)} KB`);
        } else {
            logger.error(`❌ ${r.name}: ERROR - ${r.error}`);
        }
    }
    logger.info(`\nDirectorio: ${REPORTS_OUTPUT_DIR}`);
    logger.info('═══════════════════════════════════════════════\n');

    await prisma.$disconnect();
    process.exit(0);
}

main().catch(async (e) => {
    logger.error('Fatal:', e);
    await prisma.$disconnect();
    process.exit(1);
});
