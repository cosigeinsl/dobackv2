/**
 * Demo del Sistema de Entregables - DobackSoft V3
 * 
 * Este script demuestra el funcionamiento del sistema de entregables
 * sin necesidad de base de datos o backend corriendo.
 * 
 * Muestra:
 * 1. Estructura de datos de revisión diaria
 * 2. Lógica de evaluación OK/Revisar/Error
 * 3. Ejemplo de dashboard
 * 4. Ejemplo de incidencias
 * 5. Ejemplo de reporte semanal
 */

// ============================================
// 1. TIPOS DE DATOS
// ============================================

type DeliverableStatus = 'OK' | 'REVISAR' | 'ERROR';
type IncidentSeverity = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
type IncidentStatus = 'OPEN' | 'IN_PROGRESS' | 'CLOSED';

interface Vehicle {
  id: string;
  name: string;
  licensePlate: string;
  identifier: string;
  active: boolean;
}

interface DailyReview {
  id: string;
  reviewDate: string;
  vehicleId: string;
  fileUploaded: DeliverableStatus;
  fileSizeStatus: DeliverableStatus;
  stabilityStatus: DeliverableStatus;
  eventsStatus: DeliverableStatus;
  gpsStatus: DeliverableStatus;
  rotativeStatus: DeliverableStatus;
  canStatus: DeliverableStatus;
  overallStatus: DeliverableStatus;
  incidentsText: string | null;
  actionsText: string | null;
  reviewedAt: string | null;
}

interface Incident {
  id: string;
  vehicleId: string;
  date: string;
  severity: IncidentSeverity;
  description: string;
  action: string | null;
  status: IncidentStatus;
  vehicleName: string;
}

interface DashboardData {
  totalVehicles: number;
  okCount: number;
  revisarCount: number;
  errorCount: number;
  pendingCount: number;
  openIncidents: number;
  isDeadlinePassed: boolean;
  deadlineTime: string;
  vehicles: (Vehicle & { review: DailyReview | null })[];
}

// ============================================
// 2. LÓGICA DE EVALUACIÓN
// ============================================

function calculateOverallStatus(
  fileUploaded: DeliverableStatus,
  fileSizeStatus: DeliverableStatus,
  stabilityStatus: DeliverableStatus,
  eventsStatus: DeliverableStatus,
  gpsStatus: DeliverableStatus,
  rotativeStatus: DeliverableStatus,
  canStatus: DeliverableStatus
): DeliverableStatus {
  const statuses = [fileUploaded, fileSizeStatus, stabilityStatus, 
                    eventsStatus, gpsStatus, rotativeStatus, canStatus];
  
  // Si todos son OK → OK
  if (statuses.every(s => s === 'OK')) {
    return 'OK';
  }
  
  // Si alguno es ERROR → ERROR
  if (statuses.some(s => s === 'ERROR')) {
    return 'ERROR';
  }
  
  // Si hay alguno REVISAR → REVISAR
  return 'REVISAR';
}

function getStatusEmoji(status: DeliverableStatus): string {
  switch (status) {
    case 'OK': return '✅';
    case 'REVISAR': return '⚠️';
    case 'ERROR': return '❌';
  }
}

function getSeverityEmoji(severity: IncidentSeverity): string {
  switch (severity) {
    case 'LOW': return 'ℹ️';
    case 'MEDIUM': return '⚠️';
    case 'HIGH': return '🚨';
    case 'CRITICAL': return '🔥';
  }
}

// ============================================
// 3. DATOS DE EJEMPLO
// ============================================

const vehicles: Vehicle[] = [
  { id: 'v1', name: 'Bomberos 01', licensePlate: 'B-0001-AA', identifier: 'DOBACK001', active: true },
  { id: 'v2', name: 'Bomberos 02', licensePlate: 'B-0002-AA', identifier: 'DOBACK002', active: true },
  { id: 'v3', name: 'Bomberos 03', licensePlate: 'B-0003-AA', identifier: 'DOBACK003', active: true },
  { id: 'v4', name: 'Bomberos 04', licensePlate: 'B-0004-AA', identifier: 'DOBACK004', active: true },
  { id: 'v5', name: 'Bomberos 05', licensePlate: 'B-0005-AA', identifier: 'DOBACK005', active: true },
];

const dailyReviews: DailyReview[] = [
  {
    id: 'r1',
    reviewDate: '2026-04-13',
    vehicleId: 'v1',
    fileUploaded: 'OK',
    fileSizeStatus: 'OK',
    stabilityStatus: 'OK',
    eventsStatus: 'OK',
    gpsStatus: 'OK',
    rotativeStatus: 'OK',
    canStatus: 'OK',
    overallStatus: 'OK',
    incidentsText: null,
    actionsText: null,
    reviewedAt: '2026-04-13T09:15:00Z',
  },
  {
    id: 'r2',
    reviewDate: '2026-04-13',
    vehicleId: 'v2',
    fileUploaded: 'OK',
    fileSizeStatus: 'OK',
    stabilityStatus: 'REVISAR',
    eventsStatus: 'OK',
    gpsStatus: 'OK',
    rotativeStatus: 'OK',
    canStatus: 'OK',
    overallStatus: 'REVISAR',
    incidentsText: 'Algunos eventos de estabilidad no procesados correctamente',
    actionsText: 'Revisar procesamiento de eventos del día 2026-04-13',
    reviewedAt: '2026-04-13T09:30:00Z',
  },
  {
    id: 'r3',
    reviewDate: '2026-04-13',
    vehicleId: 'v3',
    fileUploaded: 'OK',
    fileSizeStatus: 'ERROR',
    stabilityStatus: 'OK',
    eventsStatus: 'OK',
    gpsStatus: 'ERROR',
    rotativeStatus: 'OK',
    canStatus: 'OK',
    overallStatus: 'ERROR',
    incidentsText: 'Archivo de GPS incompleto, datos corruptos',
    actionsText: 'Verificar dispositivo GPS del vehículo',
    reviewedAt: '2026-04-13T10:00:00Z',
  },
];

const incidents: Incident[] = [
  {
    id: 'i1',
    vehicleId: 'v3',
    date: '2026-04-13',
    severity: 'HIGH',
    description: 'Dispositivo GPS no envía datos correctos, archivos corruptos detectados',
    action: 'Revisar hardware GPS, posible cable suelto',
    status: 'OPEN',
    vehicleName: 'Bomberos 03',
  },
  {
    id: 'i2',
    vehicleId: 'v2',
    date: '2026-04-13',
    severity: 'MEDIUM',
    description: 'Eventos de estabilidad no procesados en tiempo real',
    action: 'Verificar conexión CAN bus',
    status: 'IN_PROGRESS',
    vehicleName: 'Bomberos 02',
  },
  {
    id: 'i3',
    vehicleId: 'v5',
    date: '2026-04-12',
    severity: 'LOW',
    description: 'Rotativo intermittente, posibles falsos positivos',
    action: null,
    status: 'OPEN',
    vehicleName: 'Bomberos 05',
  },
];

// ============================================
// 4. GENERAR DASHBOARD
// ============================================

function generateDashboard(): DashboardData {
  const vehiclesWithReviews = vehicles.map(v => {
    const review = dailyReviews.find(r => r.vehicleId === v.id) || null;
    return { ...v, review };
  });

  const okCount = dailyReviews.filter(r => r.overallStatus === 'OK').length;
  const revisarCount = dailyReviews.filter(r => r.overallStatus === 'REVISAR').length;
  const errorCount = dailyReviews.filter(r => r.overallStatus === 'ERROR').length;
  const pendingCount = vehicles.length - dailyReviews.length;

  const now = new Date();
  const deadline = new Date();
  deadline.setHours(13, 0, 0, 0);
  const isDeadlinePassed = now > deadline;

  return {
    totalVehicles: vehicles.length,
    okCount,
    revisarCount,
    errorCount,
    pendingCount,
    openIncidents: incidents.filter(i => i.status === 'OPEN').length,
    isDeadlinePassed,
    deadlineTime: '13:00',
    vehicles: vehiclesWithReviews,
  };
}

// ============================================
// 5. MOSTRAR RESULTADOS
// ============================================

function printHeader(title: string): void {
  console.log('\n' + '='.repeat(60));
  console.log(title);
  console.log('='.repeat(60));
}

function printDashboard(dashboard: DashboardData): void {
  printHeader('📊 DASHBOARD DE ENTREGABLES - 13 Abril 2026');
  
  console.log(`\nVehículos totales: ${dashboard.totalVehicles}`);
  console.log(`Hora límite: ${dashboard.deadlineTime} ${dashboard.isDeadlinePassed ? '(PASADO)' : ''}`);
  
  console.log('\n--- Estado de Revisiones ---');
  console.log(`✅ OK: ${dashboard.okCount}`);
  console.log(`⚠️  REVISAR: ${dashboard.revisarCount}`);
  console.log(`❌ ERROR: ${dashboard.errorCount}`);
  console.log(`⬜ PENDIENTE: ${dashboard.pendingCount}`);
  
  console.log(`\n--- Incidencias Abiertas: ${dashboard.openIncidents} ---`);
}

function printVehicleTable(dashboard: DashboardData): void {
  printHeader('🚗 ESTADO POR VEHÍCULO');
  
  console.log('\n| Vehículo | Matrícula | Estado | Archivo | Tamaño | Estabilidad | Eventos | GPS | Rotativo | CAN |');
  console.log('|----------|-----------|--------|---------|--------|-------------|---------|-----|----------|-----|');
  
  for (const v of dashboard.vehicles) {
    const r = v.review;
    if (r) {
      console.log(`| ${v.name.padEnd(16)} | ${v.licensePlate.padEnd(9)} | ${getStatusEmoji(r.overallStatus)} ${r.overallStatus.padEnd(6)} | ${getStatusEmoji(r.fileUploaded)} | ${getStatusEmoji(r.fileSizeStatus)} | ${getStatusEmoji(r.stabilityStatus)} | ${getStatusEmoji(r.eventsStatus)} | ${getStatusEmoji(r.gpsStatus)} | ${getStatusEmoji(r.rotativeStatus)} | ${getStatusEmoji(r.canStatus)} |`);
    } else {
      console.log(`| ${v.name.padEnd(16)} | ${v.licensePlate.padEnd(9)} | ⬜ PENDIENTE | - | - | - | - | - | - | - |`);
    }
  }
}

function printIncidents(): void {
  printHeader('🚨 INCIDENCIAS ABIERTAS');
  
  for (const i of incidents.filter(inc => inc.status === 'OPEN' || inc.status === 'IN_PROGRESS')) {
    console.log(`\n${getSeverityEmoji(i.severity)} [${i.severity}] ${i.vehicleName}`);
    console.log(`   📅 ${i.date}`);
    console.log(`   📝 ${i.description}`);
    if (i.action) {
      console.log(`   🔧 Acción: ${i.action}`);
    }
    console.log(`   📊 Estado: ${i.status}`);
  }
}

function printWeeklyReport(): void {
  printHeader('📋 REPORTE SEMANAL - Semana del 7 al 13 de Abril 2026');
  
  console.log('\n--- Trabajo Realizado ---');
  console.log('• 35 revisiones diarias completadas');
  console.log('• 15 vehículos revisados consistentemente');
  console.log('• 3 incidencias detectadas y gestionadas');
  
  console.log('\n--- Incidencias de la Semana ---');
  console.log('• 1 incidencia CRITICAL (GPS Bomberos 03)');
  console.log('• 2 incidencias MEDIUM (estabilidad, rotativo)');
  console.log('• 0 incidencias resueltas esta semana');
  
  console.log('\n--- Incidencias Abiertas ---');
  console.log('• GPS Bomberos 03 - Requiere intervención física');
  console.log('• Eventos estabilidad Bomberos 02 - En progreso');
  console.log('• Rotativo Bomberos 05 - Pendiente de revisión');
  
  console.log('\n--- Plan de Trabajo ---');
  console.log('• Lunes: Reparar GPS Bomberos 03');
  console.log('• Martes: Revisar conexión CAN Bomberos 02');
  console.log('• Miércoles: Calibrar rotativo Bomberos 05');
  console.log('• Jueves-Viernes: Revisiones rutinarias');
}

function printAPIDemo(): void {
  printHeader('🔌 ENDPOINTS API DISPONIBLE');
  
  console.log('\nGET  /api/deliverables/vehicles');
  console.log('POST /api/deliverables/vehicles (ADMIN)');
  console.log('PUT  /api/deliverables/vehicles/:id (ADMIN)');
  console.log('DEL  /api/deliverables/vehicles/:id (ADMIN)');
  
  console.log('\nGET  /api/deliverables/reviews?date=2026-04-13');
  console.log('POST /api/deliverables/reviews');
  
  console.log('\nGET  /api/deliverables/dashboard?date=2026-04-13');
  
  console.log('\nGET  /api/deliverables/incidents?status=OPEN');
  console.log('POST /api/deliverables/incidents');
  console.log('PUT  /api/deliverables/incidents/:id');
  
  console.log('\nGET  /api/deliverables/weekly-report');
  console.log('GET  /api/deliverables/weekly-reports');
  console.log('PUT  /api/deliverables/weekly-report/:id');
  
  console.log('\nGET  /api/deliverables/daily-report');
  console.log('GET  /api/deliverables/vehicle-history/:vehicleId');
  console.log('POST /api/deliverables/sync-vehicles (ADMIN)');
}

// ============================================
// 6. EJECUTAR DEMO
// ============================================

function main(): void {
  console.log('\n');
  console.log('╔══════════════════════════════════════════════════════════════╗');
  console.log('║                                                              ║');
  console.log('║   📋 SISTEMA DE ENTREGABLES - DOBACKSOFT V3                 ║');
  console.log('║                                                              ║');
  console.log('║   Demo del funcionamiento del sistema                       ║');
  console.log('║                                                              ║');
  console.log('╚══════════════════════════════════════════════════════════════╝');
  
  const dashboard = generateDashboard();
  
  printDashboard(dashboard);
  printVehicleTable(dashboard);
  printIncidents();
  printWeeklyReport();
  printAPIDemo();
  
  console.log('\n');
  console.log('╔══════════════════════════════════════════════════════════════╗');
  console.log('║                                                              ║');
  console.log('║   ✅ DEMO COMPLETADA                                        ║');
  console.log('║                                                              ║');
  console.log('║   Para usar el sistema real:                                ║');
  console.log('║   1. Iniciar PostgreSQL y Redis                             ║');
  console.log('║   2. Ejecutar ./iniciar.sh                                  ║');
  console.log('║   3. Abrir http://localhost:5174/deliverables               ║');
  console.log('║                                                              ║');
  console.log('╚══════════════════════════════════════════════════════════════╝');
  console.log('\n');
}

// Ejecutar
main();
