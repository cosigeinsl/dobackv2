/**
 * Trello-Deliverables Sync Script
 * 
 * Sincroniza los entregables de DobackSoft con Trello:
 * 1. Crea/actualiza tarjetas de revisión diaria por vehículo
 * 2. Genera tarjetas de incidencias
 * 3. Crea resumen semanal como comentario
 * 
 * Uso:
 *   npx ts-node scripts/trello-deliverables-sync.ts
 * 
 * Variables de entorno requeridas:
 *   TRELLO_API_KEY - API Key de Trello
 *   TRELLO_TOKEN - Token de Trello
 *   TRELLO_BOARD_ID - ID del board de Trello
 *   DOBACK_API_URL - URL base de DobackSoft API (default: http://localhost:9998)
 *   DOBACK_ORG_ID - ID de organización
 *   DOBACK_AUTH_TOKEN - Token de autenticación de DobackSoft
 */

import axios from 'axios';
import * as dotenv from 'dotenv';

dotenv.config();

// Configuración
const TRELLO_API_KEY = process.env.TRELLO_API_KEY;
const TRELLO_TOKEN = process.env.TRELLO_TOKEN;
const TRELLO_BOARD_ID = process.env.TRELLO_BOARD_ID;
const DOBACK_API_URL = process.env.DOBACK_API_URL || 'http://localhost:9998';
const DOBACK_ORG_ID = process.env.DOBACK_ORG_ID;
const DOBACK_AUTH_TOKEN = process.env.DOBACK_AUTH_TOKEN;

// Validar configuración
if (!TRELLO_API_KEY || !TRELLO_TOKEN || !TRELLO_BOARD_ID || !DOBACK_ORG_ID || !DOBACK_AUTH_TOKEN) {
  console.error('❌ Faltan variables de entorno requeridas:');
  console.error('   TRELLO_API_KEY, TRELLO_TOKEN, TRELLO_BOARD_ID, DOBACK_ORG_ID, DOBACK_AUTH_TOKEN');
  process.exit(1);
}

// Clients HTTP
const trelloApi = axios.create({
  baseURL: 'https://api.trello.com/1',
  params: {
    key: TRELLO_API_KEY,
    token: TRELLO_TOKEN
  }
});

const dobackApi = axios.create({
  baseURL: DOBACK_API_URL,
  headers: {
    'Authorization': `Bearer ${DOBACK_AUTH_TOKEN}`,
    'X-Organization-ID': DOBACK_ORG_ID
  }
});

// Interfaces
interface DashboardData {
  totalVehicles: number;
  okCount: number;
  revisarCount: number;
  errorCount: number;
  pendingCount: number;
  openIncidents: number;
  isDeadlinePassed: boolean;
  deadlineTime: string;
  vehicles: Array<{
    id: string;
    name: string;
    licensePlate: string;
    identifier: string;
    active: boolean;
    review: {
      id: string;
      overallStatus: 'OK' | 'REVISAR' | 'ERROR';
      fileUploaded: 'OK' | 'REVISAR' | 'ERROR';
      fileSizeStatus: 'OK' | 'REVISAR' | 'ERROR';
      stabilityStatus: 'OK' | 'REVISAR' | 'ERROR';
      eventsStatus: 'OK' | 'REVISAR' | 'ERROR';
      gpsStatus: 'OK' | 'REVISAR' | 'ERROR';
      rotativeStatus: 'OK' | 'REVISAR' | 'ERROR';
      canStatus: 'OK' | 'REVISAR' | 'ERROR';
      incidentsText: string | null;
      actionsText: string | null;
    } | null;
  }>;
}

interface Incident {
  id: string;
  vehicleId: string;
  date: string;
  severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  description: string;
  action: string | null;
  status: 'OPEN' | 'IN_PROGRESS' | 'CLOSED';
  DeliverableVehicle: {
    id: string;
    name: string;
  };
}

interface WeeklyReport {
  id: string;
  weekStartDate: string;
  weekEndDate: string;
  workSummary: string;
  incidentsSummary: string;
  openIncidents: string;
  workPlan: string;
  generatedAt: string;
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
  
  const { data: newList } = await trelloApi.post(`/boards/${TRELLO_BOARD_ID}/lists`, {
    name: name
  });
  
  listMap[name.toLowerCase()] = newList.id;
  return newList.id;
}

// Helper: buscar tarjeta por nombre
async function findCardByName(listId: string, name: string): Promise<any | null> {
  const { data: cards } = await trelloApi.get(`/lists/${listId}/cards`);
  return cards.find((card: any) => card.name === name) || null;
}

// Helper: crear o actualizar tarjeta
async function upsertCard(
  listId: string,
  name: string,
  description: string,
  dueDate?: string,
  labels?: string[]
): Promise<any> {
  const existing = await findCardByName(listId, name);
  
  if (existing) {
    // Actualizar tarjeta existente
    const { data: updated } = await trelloApi.put(`/cards/${existing.id}`, {
      desc: description,
      due: dueDate || null
    });
    return updated;
  } else {
    // Crear nueva tarjeta
    const { data: newCard } = await trelloApi.post('/cards', {
      idList: listId,
      name,
      desc: description,
      due: dueDate || null,
      pos: 'top'
    });
    return newCard;
  }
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

// Helper: obtener emoji de estado
function getStatusEmoji(status: string): string {
  switch (status) {
    case 'OK': return '✅';
    case 'REVISAR': return '⚠️';
    case 'ERROR': return '❌';
    default: return '⬜';
  }
}

// Helper: obtener emoji de severidad
function getSeverityEmoji(severity: string): string {
  switch (severity) {
    case 'LOW': return 'ℹ️';
    case 'MEDIUM': return '⚠️';
    case 'HIGH': return '🚨';
    case 'CRITICAL': return '🔥';
    default: return '❓';
  }
}

// Función principal: sincronizar revisión diaria
async function syncDailyReviews(listMap: Record<string, string>): Promise<void> {
  console.log('\n📋 Sincronizando revisiones diarias...');
  
  // Obtener dashboard de hoy
  const today = new Date().toISOString().split('T')[0];
  const { data: dashboardResponse } = await dobackApi.get(`/deliverables/dashboard?date=${today}`);
  
  if (!dashboardResponse.success) {
    console.error('❌ Error obteniendo dashboard:', dashboardResponse.error);
    return;
  }
  
  const dashboard: DashboardData = dashboardResponse.data;
  
  // Asegurar que existe la lista "Revisión Diaria"
  const listId = await ensureList('Revisión Diaria', listMap);
  
  // Crear/actualizar tarjetas por vehículo
  for (const vehicle of dashboard.vehicles) {
    if (!vehicle.active) continue;
    
    const review = vehicle.review;
    const statusEmoji = review ? getStatusEmoji(review.overallStatus) : '⬜';
    const cardName = `${statusEmoji} ${vehicle.name} (${vehicle.licensePlate})`;
    
    let description = `## ${vehicle.name}\n`;
    description += `**Matrícula:** ${vehicle.licensePlate}\n`;
    description += `**Identificador:** ${vehicle.identifier}\n`;
    description += `**Fecha:** ${formatDate(today)}\n\n`;
    
    if (review) {
      description += `### Estado del Revisión\n`;
      description += `- **Archivo subido:** ${getStatusEmoji(review.fileUploaded)} ${review.fileUploaded}\n`;
      description += `- **Tamaño archivo:** ${getStatusEmoji(review.fileSizeStatus)} ${review.fileSizeStatus}\n`;
      description += `- **Estabilidad:** ${getStatusEmoji(review.stabilityStatus)} ${review.stabilityStatus}\n`;
      description += `- **Eventos:** ${getStatusEmoji(review.eventsStatus)} ${review.eventsStatus}\n`;
      description += `- **GPS:** ${getStatusEmoji(review.gpsStatus)} ${review.gpsStatus}\n`;
      description += `- **Rotativo:** ${getStatusEmoji(review.rotativeStatus)} ${review.rotativeStatus}\n`;
      description += `- **CAN:** ${getStatusEmoji(review.canStatus)} ${review.canStatus}\n\n`;
      
      if (review.incidentsText) {
        description += `### Incidencias\n${review.incidentsText}\n\n`;
      }
      
      if (review.actionsText) {
        description += `### Acciones\n${review.actionsText}\n`;
      }
    } else {
      description += `### ⚠️ Pendiente de revisión\n`;
      description += `El vehículo aún no ha sido revisado hoy.\n`;
    }
    
    await upsertCard(listId, cardName, description);
    console.log(`  ✅ ${vehicle.name} sincronizado`);
  }
}

// Función principal: sincronizar incidencias
async function syncIncidents(listMap: Record<string, string>): Promise<void> {
  console.log('\n🚨 Sincronizando incidencias...');
  
  // Obtener incidencias abiertas
  const { data: incidentsResponse } = await dobackApi.get('/deliverables/incidents?status=OPEN');
  
  if (!incidentsResponse.success) {
    console.error('❌ Error obteniendo incidencias:', incidentsResponse.error);
    return;
  }
  
  const incidents: Incident[] = incidentsResponse.data;
  
  // Asegurar que existe la lista "Incidencias Abiertas"
  const listId = await ensureList('Incidencias Abiertas', listMap);
  
  for (const incident of incidents) {
    const severityEmoji = getSeverityEmoji(incident.severity);
    const cardName = `${severityEmoji} ${incident.DeliverableVehicle.name} - ${incident.description.substring(0, 50)}`;
    
    let description = `## Incidencia\n`;
    description += `**Vehículo:** ${incident.DeliverableVehicle.name}\n`;
    description += `**Fecha:** ${formatDate(incident.date)}\n`;
    description += `**Severidad:** ${incident.severity}\n`;
    description += `**Estado:** ${incident.status}\n\n`;
    description += `### Descripción\n${incident.description}\n\n`;
    
    if (incident.action) {
      description += `### Acción tomada\n${incident.action}\n`;
    }
    
    await upsertCard(listId, cardName, description);
    console.log(`  ✅ Incidencia de ${incident.DeliverableVehicle.name} sincronizada`);
  }
}

// Función principal: sincronizar reporte semanal
async function syncWeeklyReport(listMap: Record<string, string>): Promise<void> {
  console.log('\n📊 Sincronizando reporte semanal...');
  
  // Obtener reporte semanal actual
  const { data: reportResponse } = await dobackApi.get('/deliverables/weekly-report');
  
  if (!reportResponse.success) {
    console.error('❌ Error obteniendo reporte semanal:', reportResponse.error);
    return;
  }
  
  const report: WeeklyReport = reportResponse.data;
  
  // Asegurar que existe la lista "Reportes Semanales"
  const listId = await ensureList('Reportes Semanales', listMap);
  
  const cardName = `📊 Reporte Semanal ${formatDate(report.weekStartDate)}`;
  
  let description = `## Reporte Semanal de Entregables\n`;
  description += `**Período:** ${formatDate(report.weekStartDate)} - ${formatDate(report.weekEndDate)}\n`;
  description += `**Generado:** ${formatDate(report.generatedAt)}\n\n`;
  description += `### Trabajo Realizado\n${report.workSummary}\n\n`;
  description += `### Incidencias\n${report.incidentsSummary}\n\n`;
  description += `### Incidencias Abiertas\n${report.openIncidents}\n\n`;
  description += `### Plan de Trabajo\n${report.workPlan}\n`;
  
  await upsertCard(listId, cardName, description, report.weekEndDate);
  console.log(`  ✅ Reporte semanal sincronizado`);
}

// Función principal
async function main(): Promise<void> {
  console.log('🚀 Iniciando sincronización Trello-Deliverables...\n');
  
  try {
    // Verificar conexión con Trello
    await trelloApi.get(`/boards/${TRELLO_BOARD_ID}`);
    console.log('✅ Conexión con Trello verificada');
    
    // Verificar conexión con DobackSoft
    await dobackApi.get('/deliverables/vehicles');
    console.log('✅ Conexión con DobackSoft verificada');
    
    // Obtener listas del board
    const listMap = await getBoardLists();
    
    // Sincronizar componentes
    await syncDailyReviews(listMap);
    await syncIncidents(listMap);
    await syncWeeklyReport(listMap);
    
    console.log('\n✅ Sincronización completada exitosamente!');
    
  } catch (error: any) {
    console.error('\n❌ Error en sincronización:', error.message);
    if (error.response) {
      console.error('   Status:', error.response.status);
      console.error('   Data:', error.response.data);
    }
    process.exit(1);
  }
}

// Ejecutar si es llamado directamente
if (require.main === module) {
  main();
}

export { main as syncTrelloDeliverables };
