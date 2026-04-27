/**
 * Trello Weekly Report Script
 * 
 * Genera un reporte semanal automático basado en git log y lo sube a Trello.
 * 
 * Uso:
 *   npx ts-node scripts/trello-weekly-report.ts
 *   npx ts-node scripts/trello-weekly-report.ts --from 2026-04-07 --to 2026-04-13
 * 
 * Variables de entorno requeridas (ver .env.trello.example):
 *   TRELLO_API_KEY
 *   TRELLO_TOKEN
 *   TRELLO_BOARD_ID
 */

import axios from 'axios';
import * as dotenv from 'dotenv';
import { execSync } from 'child_process';
import * as path from 'path';
import * as fs from 'fs';

// Cargar .env.trello si existe, si no usar .env
const trelloEnvPath = path.join(process.cwd(), '.env.trello');
if (fs.existsSync(trelloEnvPath)) {
  dotenv.config({ path: trelloEnvPath });
} else {
  dotenv.config();
}

// Configuración
const TRELLO_API_KEY = process.env.TRELLO_API_KEY;
const TRELLO_TOKEN = process.env.TRELLO_TOKEN;
const TRELLO_BOARD_ID = process.env.TRELLO_BOARD_ID;
const REPORTS_LIST_NAME = 'Reportes Semanales';
const DEVELOPMENT_LIST_NAME = 'Desarrollo - Antonio';

// Validar configuración
if (!TRELLO_API_KEY || !TRELLO_TOKEN || !TRELLO_BOARD_ID) {
  console.error('❌ Faltan variables de entorno: TRELLO_API_KEY, TRELLO_TOKEN, TRELLO_BOARD_ID');
  process.exit(1);
}

// Client Trello
const trelloApi = axios.create({
  baseURL: 'https://api.trello.com/1',
  params: {
    key: TRELLO_API_KEY,
    token: TRELLO_TOKEN
  }
});

// Interfaces
interface GitStats {
  totalCommits: number;
  features: string[];
  fixes: string[];
  docs: string[];
  tests: string[];
  chore: string[];
  authors: Record<string, number>;
  daysActive: number;
}

interface WeeklyReport {
  fromDate: string;
  toDate: string;
  stats: GitStats;
  checkIns: string[];
}

// Helper: ejecutar comando git
function runGit(command: string): string {
  try {
    return execSync(command, { encoding: 'utf-8', cwd: process.cwd() });
  } catch (error) {
    return '';
  }
}

// Helper: obtener estadísticas de git
function getGitStats(fromDate: string, toDate: string): GitStats {
  const stats: GitStats = {
    totalCommits: 0,
    features: [],
    fixes: [],
    docs: [],
    tests: [],
    chore: [],
    authors: {},
    daysActive: 0
  };

  // Total commits
  const totalOutput = runGit(`git log --since="${fromDate}" --until="${toDate}" --oneline --no-merges`);
  const commits = totalOutput.trim().split('\n').filter(line => line.length > 0);
  stats.totalCommits = commits.length;

  // Categorizar commits
  commits.forEach(line => {
    const lower = line.toLowerCase();
    if (lower.includes('feat:') || lower.includes('feature:')) {
      stats.features.push(line);
    } else if (lower.includes('fix:') || lower.includes('bugfix:')) {
      stats.fixes.push(line);
    } else if (lower.includes('docs:') || lower.includes('doc:')) {
      stats.docs.push(line);
    } else if (lower.includes('test:') || lower.includes('spec:')) {
      stats.tests.push(line);
    } else if (lower.includes('chore:') || lower.includes('refactor:') || lower.includes('perf:')) {
      stats.chore.push(line);
    }
  });

  // Commits por día
  const daysOutput = runGit(`git log --since="${fromDate}" --until="${toDate}" --format="%ad" --date=short | sort | uniq -c`);
  stats.daysActive = daysOutput.trim().split('\n').filter(line => line.trim().length > 0).length;

  // Autores
  const authorsOutput = runGit(`git log --since="${fromDate}" --until="${toDate}" --format="%an" | sort | uniq -c | sort -rn`);
  authorsOutput.trim().split('\n').forEach(line => {
    const match = line.trim().match(/^(\d+)\s+(.+)$/);
    if (match) {
      stats.authors[match[2]] = parseInt(match[1]);
    }
  });

  return stats;
}

// Helper: obtener check-ins de la semana
async function getWeeklyCheckIns(listId: string, fromDate: string, toDate: string): Promise<string[]> {
  try {
    const { data: cards } = await trelloApi.get(`/lists/${listId}/cards`);
    const checkIns: string[] = [];
    
    cards.forEach((card: any) => {
      // Buscar cards que empiecen con emoji de día + fecha
      const dateMatch = card.name.match(/\[(\d{4}-\d{2}-\d{2})\]/);
      if (dateMatch) {
        const cardDate = dateMatch[1];
        if (cardDate >= fromDate && cardDate <= toDate) {
          checkIns.push(card.name);
        }
      }
    });
    
    return checkIns.sort();
  } catch {
    return [];
  }
}

// Helper: obtener listas del board
async function getBoardLists(): Promise<Record<string, string>> {
  const { data: lists } = await trelloApi.get(`/boards/${TRELLO_BOARD_ID}/lists`);
  const listMap: Record<string, string> = {};
  lists.forEach((list: any) => {
    listMap[list.name.toLowerCase()] = list.id;
  });
  return listMap;
}

// Helper: crear lista si no existe
async function ensureList(name: string, listMap: Record<string, string>): Promise<string> {
  if (listMap[name.toLowerCase()]) {
    return listMap[name.toLowerCase()];
  }
  
  console.log(`📋 Creando lista "${name}"...`);
  const { data: newList } = await trelloApi.post(`/boards/${TRELLO_BOARD_ID}/lists`, {
    name: name
  });
  
  listMap[name.toLowerCase()] = newList.id;
  return newList.id;
}

// Helper: formatear fecha
function formatDate(dateStr: string): string {
  const date = new Date(dateStr);
  return date.toLocaleDateString('es-ES', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric'
  });
}

// Generar contenido del reporte
function generateReportContent(report: WeeklyReport): { name: string; desc: string } {
  const cardName = `📊 Mi Semana - ${report.fromDate} al ${report.toDate}`;
  
  let desc = `## Reporte Semanal de Productividad\n\n`;
  desc += `**Período:** ${formatDate(report.fromDate)} - ${formatDate(report.toDate)}\n`;
  desc += `**Generado:** ${new Date().toISOString()}\n\n`;
  
  // Estadísticas
  desc += `### 📈 Estadísticas\n`;
  desc += `- **Total commits:** ${report.stats.totalCommits}\n`;
  desc += `- **Días activos:** ${report.stats.daysActive}/7\n`;
  desc += `- **Features:** ${report.stats.features.length}\n`;
  desc += `- **Bugs cerrados:** ${report.stats.fixes.length}\n`;
  desc += `- **Docs:** ${report.stats.docs.length}\n`;
  desc += `- **Tests:** ${report.stats.tests.length}\n\n`;
  
  // Features destacadas
  if (report.stats.features.length > 0) {
    desc += `### 🚀 Features Implementadas\n`;
    report.stats.features.slice(0, 10).forEach(f => {
      desc += `- ${f}\n`;
    });
    desc += `\n`;
  }
  
  // Bugs cerrados
  if (report.stats.fixes.length > 0) {
    desc += `### 🐛 Bugs Cerrados\n`;
    report.stats.fixes.slice(0, 10).forEach(f => {
      desc += `- ${f}\n`;
    });
    desc += `\n`;
  }
  
  // Check-ins de la semana
  if (report.checkIns.length > 0) {
    desc += `### 📋 Check-ins de la Semana\n`;
    report.checkIns.forEach(ci => {
      desc += `- ${ci}\n`;
    });
    desc += `\n`;
  }
  
  // Autores (si hay más de uno)
  if (Object.keys(report.stats.authors).length > 1) {
    desc += `### 👥 Autores\n`;
    Object.entries(report.stats.authors)
      .sort((a, b) => b[1] - a[1])
      .forEach(([author, count]) => {
        desc += `- ${author}: ${count} commits\n`;
      });
    desc += `\n`;
  }
  
  desc += `---\n`;
  desc += `*Reporte generado automáticamente desde git log*`;
  
  return { name: cardName, desc };
}

// Parsear argumentos de línea de comandos
function parseArgs(): { fromDate: string; toDate: string } {
  const args = process.argv.slice(2);
  let fromDate: string | null = null;
  let toDate: string | null = null;
  
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--from' && args[i + 1]) {
      fromDate = args[i + 1];
      i++;
    } else if (args[i] === '--to' && args[i + 1]) {
      toDate = args[i + 1];
      i++;
    }
  }
  
  // Si no se especifica, usar la semana actual (lunes a domingo)
  if (!fromDate || !toDate) {
    const today = new Date();
    const dayOfWeek = today.getDay();
    const monday = new Date(today);
    monday.setDate(today.getDate() - (dayOfWeek === 0 ? 6 : dayOfWeek - 1));
    const sunday = new Date(monday);
    sunday.setDate(monday.getDate() + 6);
    
    fromDate = fromDate || monday.toISOString().split('T')[0];
    toDate = toDate || sunday.toISOString().split('T')[0];
  }
  
  return { fromDate, toDate };
}

// Función principal
async function main(): Promise<void> {
  console.log('📊 Trello Weekly Report Generator\n');
  
  const { fromDate, toDate } = parseArgs();
  console.log(`📅 Período: ${fromDate} a ${toDate}\n`);
  
  try {
    // Verificar conexión
    await trelloApi.get(`/boards/${TRELLO_BOARD_ID}`);
    console.log('✅ Conexión con Trello verificada');
    
    // Obtener listas
    const listMap = await getBoardLists();
    const devListId = await ensureList(DEVELOPMENT_LIST_NAME, listMap);
    const reportsListId = await ensureList(REPORTS_LIST_NAME, listMap);
    
    // Obtener estadísticas de git
    console.log('📈 Analizando git log...');
    const stats = getGitStats(fromDate, toDate);
    console.log(`   ${stats.totalCommits} commits en ${stats.daysActive} días`);
    
    // Obtener check-ins de la semana
    console.log('📋 Obteniendo check-ins...');
    const checkIns = await getWeeklyCheckIns(devListId, fromDate, toDate);
    console.log(`   ${checkIns.length} check-ins encontrados`);
    
    // Generar reporte
    const report: WeeklyReport = {
      fromDate,
      toDate,
      stats,
      checkIns
    };
    
    const { name, desc } = generateReportContent(report);
    
    // Crear card en Trello
    console.log('\n📤 Subiendo reporte a Trello...');
    const { data: newCard } = await trelloApi.post('/cards', {
      idList: reportsListId,
      name: name,
      desc: desc,
      pos: 'top',
      due: toDate
    });
    
    console.log(`\n✅ Reporte semanal creado: ${name}`);
    console.log(`   URL: ${newCard.url}`);
    
    // Resumen rápido
    console.log('\n📊 Resumen:');
    console.log(`   Commits: ${stats.totalCommits}`);
    console.log(`   Features: ${stats.features.length}`);
    console.log(`   Bugs: ${stats.fixes.length}`);
    console.log(`   Check-ins: ${checkIns.length}`);
    
  } catch (error: any) {
    console.error('\n❌ Error:', error.message);
    if (error.response) {
      console.error('   Status:', error.response.status);
      console.error('   Data:', error.response.data);
    }
    process.exit(1);
  }
}

// Ejecutar
if (require.main === module) {
  main();
}

export { main as weeklyReport };
