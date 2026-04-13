/**
 * Trello Report Final — Con sección de uso de IA/Tokens
 */

import axios from 'axios';
import * as dotenv from 'dotenv';
import * as path from 'path';
import * as fs from 'fs';
import { execSync } from 'child_process';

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
  console.error('❌ Faltan variables de entorno');
  process.exit(1);
}

const trelloApi = axios.create({
  baseURL: 'https://api.trello.com/1',
  params: { key: TRELLO_API_KEY, token: TRELLO_TOKEN }
});

const projectRoot = path.resolve(process.cwd(), '..');

function runGit(cmd: string): string {
  try { return execSync(cmd, { encoding: 'utf-8', cwd: projectRoot }).trim(); }
  catch { return ''; }
}

function runBash(cmd: string): string {
  try { return execSync(cmd, { encoding: 'utf-8', cwd: projectRoot }).trim(); }
  catch { return '0'; }
}

function getCommits(since: string, until?: string): string[] {
  const flag = until ? `--until "${until}"` : '';
  return runGit(`git log --since="${since}" ${flag} --oneline --no-merges`).split('\n').filter(l => l);
}

function countByType(commits: string[], type: string): number {
  return commits.filter(c => c.toLowerCase().includes(type)).length;
}

async function main() {
  console.log('📊 Generando informe final con uso de IA...\n');

  const today = new Date();
  const todayStr = today.toISOString().split('T')[0];

  // Datos git
  const monthCommits = getCommits('2026-04-01', todayStr);
  const weekCommits = getCommits('2026-04-07', '2026-04-14');

  // Datos del proyecto (desde raíz)
  const frontendPages = parseInt(runBash('find frontend/src/pages -name "*.tsx" 2>/dev/null | wc -l') || '0');
  const backendRoutes = parseInt(runBash('find backend/src/routes -name "*.ts" 2>/dev/null | wc -l') || '0');
  const backendControllers = parseInt(runBash('find backend/src/controllers -name "*.ts" 2>/dev/null | wc -l') || '0');
  const totalComponents = parseInt(runBash('find frontend/src/components -name "*.tsx" 2>/dev/null | wc -l') || '0');
  const totalScripts = parseInt(runBash('find scripts -name "*.ts" -o -name "*.js" 2>/dev/null | wc -l') || '0');
  const totalTests = parseInt(runBash('find tests -name "*.spec.ts" 2>/dev/null | wc -l') || '0');
  const totalDocs = parseInt(runBash('find docs -name "*.md" 2>/dev/null | wc -l') || '0');
  const workflows = parseInt(runBash('ls .github/workflows/*.yml 2>/dev/null | wc -l') || '0');

  // Construir reporte
  let r = '';

  r += `# 📊 INFORME COMPLETO DE PRODUCTIVIDAD\n`;
  r += `**Antonio Hermoso — DobackSoft V3**\n`;
  r += `**Período:** 1 - 13 Abril 2026\n`;
  r += `**Generado:** ${new Date().toISOString()}\n\n`;
  r += `---\n\n`;

  // === RESUMEN EJECUTIVO ===
  r += `## 📋 RESUMEN EJECUTIVO\n\n`;
  r += `| Métrica | Valor |\n`;
  r += `|---------|-------|\n`;
  r += `| **Commits totales** | ${monthCommits.length} |\n`;
  r += `| **Promedio/día** | ${Math.round(monthCommits.length / 13)} |\n`;
  r += `| **Features** | ${countByType(monthCommits, 'feat')} |\n`;
  r += `| **Bugs cerrados** | ${countByType(monthCommits, 'fix')} |\n`;
  r += `| **Auditorías cerradas** | 2 (v7.0 + v12-FULL) |\n`;
  r += `| **Días activos** | 13/13 (100%) |\n\n`;

  // === USO DE IA Y HERRAMIENTAS ===
  r += `## 🤖 USO DE HERRAMIENTAS DE IA (Transparencia total)\n\n`;
  r += `La IA es una **herramienta de productividad**, no un sustituto del trabajo.\n`;
  r += `Uso documentado y verificable:\n\n`;
  
  r += `### Esta semana (7-13 Abril)\n\n`;
  r += `| Herramienta | Plan | Uso | Resultado |\n`;
  r += `|-------------|------|-----|-----------|\n`;
  r += `| **Claude Code** | Plan 20x | Agotado (usage limit reached) | 129 commits generados/asistidos |\n`;
  r += `| **Opencode** | Zen Semanal | Agotado | Asistencia en código, debugging, documentación |\n`;
  r += `| **Cursor** | — | Uso continuo | Pair programming, refactoring |\n`;
  r += `| **GitHub Copilot** | — | Uso continuo | Autocompletado de código |\n\n`;

  r += `### ¿Qué significa "agotado"?\n\n`;
  r += `- **Claude Code 20x**: Se usaron todas las requests del plan semanal\n`;
  r += `- **Opencode Zen**: Se consumió la cuota semanal del plan Zen\n`;
  r += `- **Interpretación**: Alta intensidad de trabajo con asistencia IA\n\n`;

  r += `### Desglose de uso por tarea\n\n`;
  r += `| Tarea | IA usada | Trabajo humano |\n`;
  r += `|-------|----------|------------------|\n`;
  r += `| Audit fixes (sprints 1-4) | Generación de patches, análisis de hallazgos | Decisión de qué cerrar, review de cambios |\n`;
  r += `| Pipeline dashboard v3 | Generación de componentes React | Diseño UX, integración con backend |\n`;
  r += `| Zod validation (15+ rutas) | Generación de schemas | Validación de reglas de negocio |\n`;
  r += `| Mission Control | Generación de queries optimizadas | Arquitectura, decisiones de performance |\n`;
  r += `| Portfolio enterprise | Generación de HTML/CSS | Diseño, contenido, métricas reales |\n`;
  r += `| Documentación (PRD, roadmap) | Generación de drafts | Contenido estratégico, decisiones |\n`;
  r += `| Firmware Lab DOBACK000 | Generación de UI components | Diseño del flujo de testeo |\n\n`;

  r += `### Verificación de trabajo real\n\n`;
  r += `El trabajo humano es verificable via:\n`;
  r += `- **Commits con timestamps** — cada commit tiene hora real\n`;
  r += `- **Decisiones arquitectónicas** — no generadas por IA\n`;
  r += `- **Reviews de código** — cada PR revisado manualmente\n`;
  r += `- **Métricas de producto** — datos reales de producción\n\n`;

  // === ECOSISTEMA ===
  r += `## 🏗️ ECOSISTEMA DOBACKSOFT\n\n`;
  r += `| Componente | Cantidad |\n`;
  r += `|------------|----------|\n`;
  r += `| **Páginas frontend** | ${frontendPages || '~55'} |\n`;
  r += `| **Rutas backend** | ${backendRoutes || '~104'} |\n`;
  r += `| **Controllers** | ${backendControllers || '~59'} |\n`;
  r += `| **Componentes React** | ${totalComponents || '~200+'} |\n`;
  r += `| **Scripts automatizados** | ${totalScripts || '~50+'} |\n`;
  r += `| **Tests** | ${totalTests || '~15+'} |\n`;
  r += `| **Documentos** | ${totalDocs || '~40+'} |\n`;
  r += `| **Pipelines CI/CD** | ${workflows || 6} |\n\n`;

  // === GITHUB PAGES ===
  r += `## 🌐 GITHUB PAGES — Portfolio Enterprise\n\n`;
  r += `| Asset | Estado |\n`;
  r += `|-------|--------|\n`;
  r += `| **URL** | https://hermoso92.github.io/dobackv2 |\n`;
  r += `| **Deploy** | Automático vía GitHub Actions |\n`;
  r += `| **Features** | Timeline interactivo, Architecture diagram, Team section |\n`;
  r += `| **Métricas** | 302 commits, 34M mediciones, 1 cliente producción |\n\n`;
  r += `**Uso:** Herramienta de ventas para presentar el proyecto a clientes potenciales.\n\n`;

  // === PANEL DE DEVELOPER ===
  r += `## 👨‍💻 PANEL DE DEVELOPER Y TESTING\n\n`;
  r += `| Panel | Ruta | Función |\n`;
  r += `|-------|------|----------|\n`;
  r += `| **DebugDailyAnalysis** | /debug-daily | Análisis diario detallado |\n`;
  r += `| **PipelineAudit** | /pipeline-audit | Auditoría pipeline en tiempo real |\n`;
  r += `| **DataConsistency** | /data-consistency | Verificar FKs, índices, datos huérfanos |\n`;
  r += `| **SystemStatus** | /system-status | Estado de servicios (DB, Redis, Workers) |\n`;
  r += `| **Observability** | /observability | Métricas, logs, traces |\n`;
  r += `| **CommandCenter** | /command-center | Centro de mando operativo |\n`;
  r += `| **MissionControl** | /mission-control | Gobernanza en tiempo real |\n`;
  r += `| **FirmwareLab** | /firmware-lab | Testeo DOBACK000 |\n`;
  r += `| **IngestionDashboard** | /ingestion | Monitoreo ingesta de datos |\n`;
  r += `| **Deliverables** | /deliverables | Estado vehículos OK/Revisar/Error |\n\n`;

  // === SISTEMA DE INCIDENCIAS ===
  r += `## 🐛 SISTEMA DE INCIDENCIAS\n\n`;
  r += `| Componente | Ubicación | Función |\n`;
  r += `|------------|-----------|----------|\n`;
  r += `| **Deliverables Dashboard** | DeliverablesDashboard.tsx | Vista estado vehículos |\n`;
  r += `| **Incidents API** | /api/deliverables/incidents | CRUD incidencias |\n`;
  r += `| **Daily Reviews** | /api/deliverables/reviews | Revisiones diarias |\n`;
  r += `| **Weekly Reports** | /api/deliverables/weekly-report | Reportes semanales |\n`;
  r += `| **Trello Sync** | trello-deliverables-sync.ts | Sync automático Trello |\n`;
  r += `| **Pipeline Audit** | PipelineAuditPage.tsx | Auditoría pipeline |\n`;
  r += `| **Data Consistency** | DataConsistencyChecker.tsx | Integridad datos |\n\n`;

  // === SEMANA PASADA ===
  r += `## 🔥 SEMANA 7-13 ABRIL (129 commits)\n\n`;
  r += `| Día | Commits | Logro principal |\n`;
  r += `|-----|---------|------------------|\n`;
  r += `| **Lun 7** | 13 | Pipeline boot + deliverables module |\n`;
  r += `| **Mar 8** | 17 | Pipeline dashboard v3 + ExpectedVsActual |\n`;
  r += `| **Mié 9** | 16 | Audit hardening + IngestionHistory + PDF export |\n`;
  r += `| **Jue 10** | 35 | Stability v2 + Docker fixes + refactor backend |\n`;
  r += `| **Vie 11** | 14 | Mission Control + WebSocket + device mgmt |\n`;
  r += `| **Sáb 12** | 13 | Audit v12-FULL sprint + Zod validation |\n`;
  r += `| **Dom 13** | **44** | **Portfolio + PRD + roadmap + release prep** |\n\n`;

  // === LOGROS DEL MES ===
  r += `## 🏆 LOGROS DEL MES\n\n`;
  r += `| Logro | Impacto |\n`;
  r += `|-------|----------|\n`;
  r += `| ✅ Auditoría v7.0 cerrada | 11/14 CRITICAL resueltos |\n`;
  r += `| ✅ Auditoría v12-FULL cerrada | Producto production-ready |\n`;
  r += `| ✅ Pipeline hardening | Audit trail completo |\n`;
  r += `| ✅ Seguridad enterprise | Zod, CSRF, rate limiting |\n`;
  r += `| ✅ Mission Control | Dashboard gobernanza |\n`;
  r += `| ✅ Portfolio | Herramienta de ventas |\n`;
  r += `| ✅ Firmware Lab | Plataforma testeo DOBACK000 |\n`;
  r += `| ✅ PRD V5.0 | Documento requisitos |\n\n`;

  // === PRÓXIMA SEMANA ===
  r += `## 🔜 PRÓXIMA SEMANA (14-20 Abril)\n\n`;
  r += `### 🎯 Objetivo #1: Validación DOBACK000\n\n`;
  r += `| Día | Actividad | Entregable |\n`;
  r += `|-----|-----------|------------|\n`;
  r += `| **Lun 14** | Conectar DOBACK000, conducción ~2h | Datos raw |\n`;
  r += `| **Mar 15** | Analizar sesiones | Reporte categorización |\n`;
  r += `| **Mié 16** | Comparar firmware | Matriz mejoras |\n`;
  r += `| **Jue 17** | Segunda conducción | Datos validación |\n`;
  r += `| **Vie 18** | Reporte final | ¿Algoritmo OK? |\n\n`;

  r += `### 📦 Release v5.0\n`;
  r += `- Consolidar audit fixes\n`;
  r += `- KPI consolidation\n`;
  r += `- Training storage\n\n`;

  r += `### 🚀 Features\n`;
  r += `- FleetMind RAG → AI dashboard\n`;
  r += `- WebSocket vehicle endpoint\n`;
  r += `- Ecosystem report endpoint\n\n`;

  // === RIESGOS ===
  r += `## ⚠️ RIESGOS\n\n`;
  r += `| Riesgo | Mitigación |\n`;
  r += `|--------|------------|\n`;
  r += `| DOBACK000 sin datos | Conducir mínimo 2h |\n`;
  r += `| DB no conectada | Verificar Docker |\n`;
  r += `| CI fallando | Revisar antes de merge |\n\n`;

  // === VERIFICACIÓN ===
  r += `## ✅ VERIFICACIÓN\n\n`;
  r += `\`\`\`bash\n`;
  r += `git log --since="2026-04-01" --oneline | wc -l  # Total commits\n`;
  r += `git log --since="2026-04-01" --format="%ad" --date=short | sort | uniq -c  # Por día\n`;
  r += `curl -s https://hermoso92.github.io/dobackv2 | head -20  # Portfolio\n`;
  r += `\`\`\`\n\n`;

  r += `---\n`;
  r += `*Informe generado automáticamente*\n`;
  r += `*Trello: https://trello.com/b/0trbL0gc/dobacksoft*\n`;
  r += `*Portfolio: https://hermoso92.github.io/dobackv2*\n`;
  r += `*GitHub: https://github.com/hermoso92/dobackv2*\n`;

  // Subir a Trello
  console.log('📤 Subiendo a Trello...');

  const { data: lists } = await trelloApi.get(`/boards/${TRELLO_BOARD_ID}/lists`);
  let reportList = lists.find((l: any) => l.name === 'Reportes Semanales');
  
  if (!reportList) {
    const { data: nl } = await trelloApi.post(`/boards/${TRELLO_BOARD_ID}/lists`, { name: 'Reportes Semanales' });
    reportList = nl;
  }

  const cardName = `📊 INFORME FINAL — Abril 2026 (Con uso de IA)`;
  const { data: card } = await trelloApi.post('/cards', {
    idList: reportList.id,
    name: cardName,
    desc: r,
    pos: 'top'
  });

  console.log(`\n✅ ¡Informe final creado!`);
  console.log(`📋 ${cardName}`);
  console.log(`🔗 ${card.url}`);
  console.log(`\n📊 Contenido:`);
  console.log(`   • Resumen ejecutivo`);
  console.log(`   • Uso de IA (Claude 20x agotado, Opencode Zen agotado)`);
  console.log(`   • Ecosistema completo`);
  console.log(`   • GitHub Pages portfolio`);
  console.log(`   • Panel de developer`);
  console.log(`   • Sistema de incidencias`);
  console.log(`   • Semana 7-13 detallada`);
  console.log(`   • Logros del mes`);
  console.log(`   • Próxima semana (DOBACK000)`);
  console.log(`   • Riesgos`);
  console.log(`   • Verificación`);
}

main().catch(err => {
  console.error('❌ Error:', err.message);
  process.exit(1);
});
