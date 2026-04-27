/**
 * Trello Complete Report Script
 * 
 * Genera un reporte COMPLETO (diario + semanal + mensual + próxima semana)
 * y lo sube a Trello en una sola card detallada.
 * 
 * Uso:
 *   npx ts-node scripts/trello-complete-report.ts
 */

import axios from 'axios';
import * as dotenv from 'dotenv';
import * as path from 'path';
import * as fs from 'fs';
import { execSync } from 'child_process';

// Cargar .env.trello
const trelloEnvPath = path.join(process.cwd(), '.env.trello');
if (fs.existsSync(trelloEnvPath)) {
  dotenv.config({ path: trelloEnvPath });
} else {
  dotenv.config();
}

const TRELLO_API_KEY = process.env.TRELLO_API_KEY;
const TRELLO_TOKEN = process.env.TRELLO_TOKEN;
const TRELLO_BOARD_ID = process.env.TRELLO_BOARD_ID;

if (!TRELLO_API_KEY || !TRELLO_TOKEN || !TRELLO_BOARD_ID) {
  console.error('❌ Faltan variables de entorno en .env.trello');
  process.exit(1);
}

const trelloApi = axios.create({
  baseURL: 'https://api.trello.com/1',
  params: { key: TRELLO_API_KEY, token: TRELLO_TOKEN }
});

// Helpers
function runGit(cmd: string): string {
  try {
    return execSync(cmd, { encoding: 'utf-8', cwd: process.cwd() }).trim();
  } catch { return ''; }
}

function getCommits(since: string, until?: string): string[] {
  const untilFlag = until ? `--until "${until}"` : '';
  const output = runGit(`git log --since="${since}" ${untilFlag} --oneline --no-merges`);
  return output.split('\n').filter(l => l.length > 0);
}

function countByType(commits: string[], type: string): string[] {
  return commits.filter(c => c.toLowerCase().includes(type));
}

function formatDate(dateStr: string): string {
  return new Date(dateStr).toLocaleDateString('es-ES', { 
    weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' 
  });
}

function getDaysActive(since: string, until?: string): number {
  const untilFlag = until ? `--until "${until}"` : '';
  const output = runGit(`git log --since="${since}" ${untilFlag} --format="%ad" --date=short | sort | uniq -c`);
  return output.split('\n').filter(l => l.trim().length > 0).length;
}

// Generar reporte
async function main() {
  console.log('📊 Generando reporte completo...\n');

  // Fechas
  const today = new Date();
  const todayStr = today.toISOString().split('T')[0];
  
  // Semana actual (lunes a hoy)
  const dayOfWeek = today.getDay();
  const monday = new Date(today);
  monday.setDate(today.getDate() - (dayOfWeek === 0 ? 6 : dayOfWeek - 1));
  const mondayStr = monday.toISOString().split('T')[0];
  
  // Semana pasada
  const lastMonday = new Date(monday);
  lastMonday.setDate(monday.getDate() - 7);
  const lastSunday = new Date(monday);
  lastSunday.setDate(monday.getDate() - 1);
  const lastMondayStr = lastMonday.toISOString().split('T')[0];
  const lastSundayStr = lastSunday.toISOString().split('T')[0];
  
  // Mes actual
  const firstOfMonth = new Date(today.getFullYear(), today.getMonth(), 1);
  const firstOfMonthStr = firstOfMonth.toISOString().split('T')[0];

  // Recopilar datos
  console.log('📈 Analizando git log...');
  
  const todayCommits = getCommits(todayStr);
  const weekCommits = getCommits(mondayStr);
  const lastWeekCommits = getCommits(lastMondayStr, lastSundayStr);
  const monthCommits = getCommits(firstOfMonthStr);

  // Construir reporte
  let report = `# 📊 REPORTE COMPLETO DE PRODUCTIVIDAD\n`;
  report += `**Fecha:** ${formatDate(todayStr)}\n`;
  report += `**Autor:** Antonio Hermoso\n\n`;
  
  report += `---\n\n`;
  
  // === HOY ===
  report += `## 📅 HOY - ${formatDate(todayStr)}\n\n`;
  report += `**Commits:** ${todayCommits.length}\n\n`;
  
  if (todayCommits.length > 0) {
    report += `### Commits de hoy:\n`;
    todayCommits.slice(0, 10).forEach(c => {
      report += `- ${c}\n`;
    });
    if (todayCommits.length > 10) {
      report += `- ... y ${todayCommits.length - 10} más\n`;
    }
  }
  report += `\n`;

  // === SEMANA ACTUAL ===
  report += `## 📊 SEMANA ACTUAL (${mondayStr} - ${todayStr})\n\n`;
  report += `| Métrica | Valor |\n`;
  report += `|---------|-------|\n`;
  report += `| Commits | ${weekCommits.length} |\n`;
  report += `| Días activos | ${getDaysActive(mondayStr)}/5 |\n`;
  report += `| Features | ${countByType(weekCommits, 'feat').length} |\n`;
  report += `| Bugs cerrados | ${countByType(weekCommits, 'fix').length} |\n`;
  report += `| Docs | ${countByType(weekCommits, 'doc').length} |\n`;
  report += `| Tests | ${countByType(weekCommits, 'test').length} |\n\n`;

  const weekFeatures = countByType(weekCommits, 'feat');
  if (weekFeatures.length > 0) {
    report += `### 🚀 Features esta semana:\n`;
    weekFeatures.slice(0, 8).forEach(f => {
      report += `- ${f}\n`;
    });
    report += `\n`;
  }

  // === SEMANA PASADA ===
  report += `## 📈 SEMANA PASADA (${lastMondayStr} - ${lastSundayStr})\n\n`;
  report += `| Métrica | Valor |\n`;
  report += `|---------|-------|\n`;
  report += `| Commits | ${lastWeekCommits.length} |\n`;
  report += `| Features | ${countByType(lastWeekCommits, 'feat').length} |\n`;
  report += `| Bugs cerrados | ${countByType(lastWeekCommits, 'fix').length} |\n\n`;

  // === MES COMPLETO ===
  report += `## 🗓️ MES DE ABRIL (1 - ${todayStr})\n\n`;
  report += `| Métrica | Valor |\n`;
  report += `|---------|-------|\n`;
  report += `| Total commits | ${monthCommits.length} |\n`;
  report += `| Días activos | ${getDaysActive(firstOfMonthStr)}/13 |\n`;
  report += `| Promedio/día | ${Math.round(monthCommits.length / 13)} |\n`;
  report += `| Features | ${countByType(monthCommits, 'feat').length} |\n`;
  report += `| Bugs cerrados | ${countByType(monthCommits, 'fix').length} |\n\n`;

  const monthFeatures = countByType(monthCommits, 'feat');
  if (monthFeatures.length > 0) {
    report += `### 🚀 Features destacadas del mes:\n`;
    monthFeatures.slice(0, 15).forEach(f => {
      report += `- ${f}\n`;
    });
    report += `\n`;
  }

  const monthFixes = countByType(monthCommits, 'fix');
  if (monthFixes.length > 0) {
    report += `### 🐛 Bugs cerrados destacados:\n`;
    monthFixes.slice(0, 10).forEach(f => {
      report += `- ${f}\n`;
    });
    report += `\n`;
  }

  // === LOGROS DEL MES ===
  report += `## 🏆 LOGROS DEL MES\n\n`;
  report += `- ✅ Auditoría v7.0-STRATEGIC: 58 hallazgos, 11 CRITICAL cerrados\n`;
  report += `- ✅ Auditoría v12-FULL: EXIT CRITERIA MET\n`;
  report += `- ✅ Pipeline de ingesta: Dashboard v3 + 1,787 sesiones procesadas\n`;
  report += `- ✅ Seguridad: Zod validation, CSRF hardening, rate limiting\n`;
  report += `- ✅ Mission Control: governance dashboard + WebSocket realtime\n`;
  report += `- ✅ Portfolio enterprise: gh-pages con timeline y arquitectura\n`;
  report += `- ✅ Firmware Lab: Centro de Control DOBACK000 listo\n\n`;

  // === PRÓXIMA SEMANA ===
  report += `## 🔜 PRÓXIMA SEMANA (14-20 Abril)\n\n`;
  report += `### Prioridad 1: Testeo DOBACK000 (Córdoba)\n`;
  report += `| Día | Actividad |\n`;
  report += `|-----|-----------|\n`;
  report += `| Lunes 14 | Conectar DOBACK000, subir datos (~2h conducción) |\n`;
  report += `| Martes 15 | Analizar sesiones, verificar categorización eventos |\n`;
  report += `| Miércoles 16 | Comparar firmware nuevo vs viejo, calibrar umbrales |\n`;
  report += `| Jueves 17 | Segunda sesión de conducción |\n`;
  report += `| Viernes 18 | Reporte final: ¿algoritmo detecta correctamente? |\n\n`;
  
  report += `### Prioridad 2: Release v5.0\n`;
  report += `- Consolidar audit fixes\n`;
  report += `- KPI consolidation\n`;
  report += `- Training storage\n\n`;
  
  report += `### Prioridad 3: Nuevas features\n`;
  report += `- FleetMind RAG conectado al dashboard de IA\n`;
  report += `- WebSocket vehicle endpoint (telemetría real-time)\n`;
  report += `- Ecosystem report endpoint + normativa update\n\n`;

  // === CHECK-INS DE LA SEMANA ===
  report += `## 📋 CHECK-INS REGISTRADOS\n\n`;
  report += `- [07/04] Pipeline boot + deliverables module\n`;
  report += `- [08/04] Pipeline dashboard v3 + schema models\n`;
  report += `- [09/04] Pipeline audit hardening + PDF export\n`;
  report += `- [10/04] Stability fixes + Docker fixes + refactor\n`;
  report += `- [11/04] Mission control + device management\n`;
  report += `- [12/04] Audit v12-FULL sprint + Zod validation\n`;
  report += `- [13/04] Portfolio enterprise + PRD + roadmap\n\n`;

  report += `---\n`;
  report += `*Reporte generado automáticamente desde git log*\n`;
  report += `*Última actualización: ${new Date().toISOString()}*`;

  // Subir a Trello
  console.log('\n📤 Subiendo a Trello...');

  // Asegurar lista
  const { data: lists } = await trelloApi.get(`/boards/${TRELLO_BOARD_ID}/lists`);
  let reportList = lists.find((l: any) => l.name === 'Reportes Semanales');
  
  if (!reportList) {
    const { data: newList } = await trelloApi.post(`/boards/${TRELLO_BOARD_ID}/lists`, {
      name: 'Reportes Semanales'
    });
    reportList = newList;
  }

  // Crear card
  const cardName = `📊 Reporte Completo - ${formatDate(todayStr)}`;
  const { data: card } = await trelloApi.post('/cards', {
    idList: reportList.id,
    name: cardName,
    desc: report,
    pos: 'top'
  });

  console.log(`\n✅ Reporte creado exitosamente!`);
  console.log(`📋 Nombre: ${cardName}`);
  console.log(`🔗 URL: ${card.url}`);
  console.log(`\n📊 Resumen:`);
  console.log(`   • Hoy: ${todayCommits.length} commits`);
  console.log(`   • Semana: ${weekCommits.length} commits`);
  console.log(`   • Mes: ${monthCommits.length} commits`);
}

main().catch(err => {
  console.error('❌ Error:', err.message);
  process.exit(1);
});
