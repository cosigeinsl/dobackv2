/**
 * 🔍 Script para analizar respuesta del endpoint debug
 */

const { logger } = require('./scripts/utils/logger');
const fs = require('fs');
const path = require('path');

const jsonPath = path.join(__dirname, '..', 'daily_resp_fixed3.json');

if (!fs.existsSync(jsonPath)) {
  logger.error('❌ No se encontró daily_resp_fixed.json');
  process.exit(1);
}

const raw = JSON.parse(fs.readFileSync(jsonPath, 'utf-8'));
const json = raw.data || raw; // Soporta tanto {success:true, data:{...}} como {...} directo

logger.info('\n📊 RESUMEN DEL ANÁLISIS:\n');

// DebugTrace
if (json.debugTrace) {
  logger.info('🔍 DebugTrace:');
  logger.info(`  - Orden lon/lat detectado: ${json.debugTrace.lonLatOrderDetected || 'unknown'}`);
  
  if (json.debugTrace.geofenceMatchStats) {
    logger.info('\n📈 Estadísticas de geocercas:');
    Object.entries(json.debugTrace.geofenceMatchStats).forEach(([name, stats]) => {
      const percent = stats.total > 0 ? ((stats.inside / stats.total) * 100).toFixed(2) : '0.00';
      logger.info(`  - ${name}: inside=${stats.inside} / total=${stats.total} (${percent}%)`);
    });
  }
}

// Geocercas
logger.info(`\n🗺️ Geocercas encontradas: ${json.ruta?.geocercas?.length || 0}`);
if (json.ruta?.geocercas?.length > 0) {
  json.ruta.geocercas.forEach((g, i) => {
    logger.info(`  ${i + 1}. ${g.name} (tag: ${g.tag || 'sin tag'})`);
  });
}

// Eventos geocerca
const eventosCount = json.ruta?.eventosGeocerca?.length || 0;
logger.info(`\n🚪 Eventos geocerca (ENTER/EXIT): ${eventosCount}`);
if (eventosCount > 0) {
  logger.info('  - Primeros 5 eventos:');
  json.ruta.eventosGeocerca.slice(0, 5).forEach((evt, i) => {
    logger.info(`    ${i + 1}. ${evt.type || evt.tipo || 'N/A'} en ${evt.geofenceName || evt.geocercaName || 'N/A'} (id: ${evt.geofenceId || 'N/A'}) a las ${evt.timestamp || evt.tMs}`);
  });
} else {
  logger.info('  ⚠️  NO HAY EVENTOS ENTER/EXIT');
}

// Claves operativas
if (json.claves?.distribucion) {
  logger.info('\n📊 Distribución de claves operativas (minutos):');
  Object.entries(json.claves.distribucion).forEach(([key, mins]) => {
    const percent = json.claves.totalMinutos > 0 ? ((mins / json.claves.totalMinutos) * 100).toFixed(2) : '0.00';
    logger.info(`  - ${key}: ${mins} min (${percent}%)`);
  });
}

// Timeline
const timelineCount = json.timeline?.length || 0;
logger.info(`\n⏱️ Timeline puntos: ${timelineCount}`);
if (timelineCount > 0) {
  const parquePoints = json.timeline.filter(p => p.opKey === 1).length;
  const parquePercent = timelineCount > 0 ? ((parquePoints / timelineCount) * 100).toFixed(2) : '0.00';
  logger.info(`  - Puntos con opKey=PARQUE (1): ${parquePoints} (${parquePercent}%)`);
  
  const inGeofencePoints = json.timeline.filter(p => p.inGeofence === true).length;
  const inGeofencePercent = timelineCount > 0 ? ((inGeofencePoints / timelineCount) * 100).toFixed(2) : '0.00';
  logger.info(`  - Puntos dentro de geocerca: ${inGeofencePoints} (${inGeofencePercent}%)`);
  
  // Muestra algunos puntos de ejemplo
  logger.info('\n  - Primeros 3 puntos del timeline:');
  json.timeline.slice(0, 3).forEach((p, i) => {
    logger.info(`    ${i + 1}. t=${p.tMs || p.timestamp}, lat=${p.lat}, lon=${p.lon}, opKey=${p.opKey}, inGeofence=${p.inGeofence}, geofenceTag=${p.geofenceTag || 'null'}`);
  });
}

logger.info('\n✅ Análisis completado\n');

