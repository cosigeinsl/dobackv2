/**
 * 🔍 FASE 2 - AUDITORÍA DE SEGMENTOS
 * 
 * Valida segmentos operacionales:
 * - Tiempo muerto (no cubierto por segmentos)
 * - Segmentos solapados
 * - Duración negativa
 * - Coherencia lógica (clave 2 con movimiento, etc.)
 * 
 * IMPORTANTE: Aplica filtros de FASE 1 (rebotes GPS > 160 km/h)
 * 
 * Formato de salida: JSON según especificación del plan 2.1
 */

import { PrismaClient } from '@prisma/client';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { writeFileSync, mkdirSync } from 'fs';
// No necesitamos regenerar segmentos, solo validar los existentes

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const prisma = new PrismaClient();

// Logger simple para scripts
const logger = {
  info: (msg: string, meta?: any) => console.log(`[INFO] ${msg}`, meta || ''),
  warn: (msg: string, meta?: any) => console.warn(`[WARN] ${msg}`, meta || ''),
  error: (msg: string, meta?: any) => console.error(`[ERROR] ${msg}`, meta || '')
};

interface ValidationReport {
  summary: {
    totalChecked: number;
    valid: number;
    errors: number;
    warnings: number;
    sessionsChecked: string[];
  };
  errors: Array<{
    fase: string;
    tipo: string;
    descripcion: string;
    severidad: 'ERROR' | 'WARNING';
    sessionId?: string;
    segmentId?: string;
    timestamp?: string;
    valorAnterior?: any;
    valorNuevo?: any;
  }>;
  warnings: Array<{
    fase: string;
    tipo: string;
    descripcion: string;
    sessionId?: string;
    segmentId?: string;
    timestamp?: string;
  }>;
  metadata: {
    fechaEjecucion: string;
    version: string;
    ambito: string;
  };
}

const Severity = {
  ERROR: 'ERROR',
  WARNING: 'WARNING'
} as const;

type SeverityType = typeof Severity[keyof typeof Severity];

function classifyIssue(tipo: string): SeverityType {
  if (tipo.includes('TIEMPO_MUERTO') ||
      tipo.includes('SOLAPADO') ||
      tipo.includes('DURACION_NEGATIVA') ||
      tipo.includes('INCOHERENTE') ||
      tipo.includes('CLAVE_2_SIN_MOVIMIENTO') ||
      tipo.includes('CLAVE_2_SIN_ROTATIVO') ||
      tipo.includes('CLAVE_3_CON_MOVIMIENTO')) {
    return Severity.ERROR;
  }
  return Severity.WARNING;
}

/**
 * Filtra rebotes GPS (> 160 km/h) según FASE 1
 */
function filterGPSRebotes(
  gpsData: Array<{ timestamp: Date; latitude: number; longitude: number; speed: number | null }>
): Array<{ timestamp: Date; latitude: number; longitude: number; speed: number | null }> {
  const MAX_SPEED_KMH = 160;
  return gpsData.filter(point => {
    if (point.speed === null || point.speed === undefined) {
      return true; // Sin velocidad no se puede validar rebote
    }
    const velocidadKmh = point.speed * 3.6; // m/s → km/h
    return velocidadKmh <= MAX_SPEED_KMH;
  });
}

/**
 * Valida cobertura de segmentos (tiempo muerto)
 */
function validateSegmentCoverage(
  sessionStart: Date,
  sessionEnd: Date,
  segments: Array<{ startTime: Date; endTime: Date }>
): {
  tiempoTotal: number; // segundos
  tiempoCubierto: number; // segundos
  tiempoMuerto: number; // segundos
  gaps: Array<{ start: Date; end: Date; duracion: number }>;
} {
  const tiempoTotal = (sessionEnd.getTime() - sessionStart.getTime()) / 1000;
  
  // Ordenar segmentos por startTime
  const ordenados = [...segments].sort((a, b) => 
    a.startTime.getTime() - b.startTime.getTime()
  );
  
  let tiempoCubierto = 0;
  const gaps: Array<{ start: Date; end: Date; duracion: number }> = [];
  
  // Calcular tiempo cubierto y detectar gaps
  for (let i = 0; i < ordenados.length; i++) {
    const seg = ordenados[i];
    const duracion = (seg.endTime.getTime() - seg.startTime.getTime()) / 1000;
    
    // Validar duración positiva
    if (duracion <= 0) {
      continue; // Saltar segmentos con duración negativa o cero
    }
    
    tiempoCubierto += duracion;
    
    // Detectar gap con siguiente segmento
    if (i < ordenados.length - 1) {
      const siguiente = ordenados[i + 1];
      const gapStart = seg.endTime;
      const gapEnd = siguiente.startTime;
      const gapDuracion = (gapEnd.getTime() - gapStart.getTime()) / 1000;
      
      if (gapDuracion > 1) { // Más de 1 segundo
        gaps.push({
          start: gapStart,
          end: gapEnd,
          duracion: gapDuracion
        });
      }
    }
  }
  
  const tiempoMuerto = tiempoTotal - tiempoCubierto;
  
  return { tiempoTotal, tiempoCubierto, tiempoMuerto, gaps };
}

/**
 * Valida coherencia lógica de segmentos
 */
function validateSegmentCoherence(
  segment: { clave: number; startTime: Date; endTime: Date },
  gpsData: Array<{ timestamp: Date; latitude: number; longitude: number; speed: number | null }>,
  rotativoData: Array<{ timestamp: Date; state: number }>
): {
  valido: boolean;
  errores: string[];
} {
  const errores: string[] = [];
  
  // Filtrar datos dentro del segmento
  const gpsEnSegmento = gpsData.filter(g => 
    g.timestamp >= segment.startTime && g.timestamp <= segment.endTime
  );
  const rotativoEnSegmento = rotativoData.filter(r =>
    r.timestamp >= segment.startTime && r.timestamp <= segment.endTime
  );
  
  if (segment.clave === 2) { // Emergencia en movimiento
    // Verificar velocidad
    const velocidades = gpsEnSegmento.map(g => g.speed ? g.speed * 3.6 : 0); // m/s → km/h
    const velocidadMax = Math.max(...velocidades, 0);
    if (velocidadMax === 0) {
      errores.push('Clave 2 con velocidad = 0');
    }
    
    // Verificar movimiento (distancia)
    if (gpsEnSegmento.length >= 2) {
      let distanciaTotal = 0;
      for (let i = 1; i < gpsEnSegmento.length; i++) {
        const prev = gpsEnSegmento[i - 1];
        const curr = gpsEnSegmento[i];
        const distancia = haversineDistance(
          prev.latitude,
          prev.longitude,
          curr.latitude,
          curr.longitude
        );
        distanciaTotal += distancia;
      }
      if (distanciaTotal < 10) { // Menos de 10 metros
        errores.push(`Clave 2 con movimiento < 10m (${distanciaTotal.toFixed(1)}m)`);
      }
    }
    
    // Verificar rotativo (clave 2 debería tener rotativo ON)
    const rotativoON = rotativoEnSegmento.some(r => r.state === 1 || r.state === '1');
    if (!rotativoON && rotativoEnSegmento.length > 0) {
      errores.push('Clave 2 sin rotativo ON');
    }
  }
  
  if (segment.clave === 3) { // Emergencia parado
    // Verificar que no hay movimiento excesivo
    const velocidades = gpsEnSegmento.map(g => g.speed ? g.speed * 3.6 : 0);
    const velocidadMax = Math.max(...velocidades, 0);
    if (velocidadMax > 5) { // Más de 5 km/h
      errores.push(`Clave 3 con velocidad > 5 km/h (${velocidadMax.toFixed(1)} km/h)`);
    }
  }
  
  return {
    valido: errores.length === 0,
    errores
  };
}

/**
 * Calcula distancia Haversine en metros
 */
function haversineDistance(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371000; // Radio de la Tierra en metros
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

/**
 * Detecta segmentos solapados
 */
function detectOverlappingSegments(
  segments: Array<{ startTime: Date; endTime: Date; id?: string }>
): Array<{ segment1: any; segment2: any; overlap: number }> {
  const overlaps: Array<{ segment1: any; segment2: any; overlap: number }> = [];
  
  for (let i = 0; i < segments.length; i++) {
    for (let j = i + 1; j < segments.length; j++) {
      const seg1 = segments[i];
      const seg2 = segments[j];
      
      const start1 = seg1.startTime.getTime();
      const end1 = seg1.endTime.getTime();
      const start2 = seg2.startTime.getTime();
      const end2 = seg2.endTime.getTime();
      
      // Detectar solapamiento
      if (start1 < end2 && start2 < end1) {
        const overlapStart = Math.max(start1, start2);
        const overlapEnd = Math.min(end1, end2);
        const overlapSeconds = (overlapEnd - overlapStart) / 1000;
        
        if (overlapSeconds > 0) {
          overlaps.push({
            segment1: seg1,
            segment2: seg2,
            overlap: overlapSeconds
          });
        }
      }
    }
  }
  
  return overlaps;
}

/**
 * Función principal de auditoría FASE 2
 */
async function auditFase2Segmentos(
  vehicleIdentifiers: string[],
  startDate: Date,
  endDate: Date
): Promise<ValidationReport> {
  logger.info('🔍 Iniciando FASE 2 - Auditoría de Segmentos', {
    vehiculos: vehicleIdentifiers,
    periodo: `${startDate.toISOString().split('T')[0]} a ${endDate.toISOString().split('T')[0]}`
  });
  
  const report: ValidationReport = {
    summary: {
      totalChecked: 0,
      valid: 0,
      errors: 0,
      warnings: 0,
      sessionsChecked: []
    },
    errors: [],
    warnings: [],
    metadata: {
      fechaEjecucion: new Date().toISOString(),
      version: '2.1',
      ambito: `vehiculos: ${vehicleIdentifiers.join(',')} | periodo: ${startDate.toISOString().split('T')[0]} a ${endDate.toISOString().split('T')[0]}`
    }
  };
  
  // Obtener vehículos
  const vehicles = await prisma.vehicle.findMany({
    where: {
      identifier: { in: vehicleIdentifiers }
    },
    select: { id: true, identifier: true, name: true }
  });
  
  if (vehicles.length === 0) {
    logger.error('❌ No se encontraron vehículos con los identificadores especificados');
    return report;
  }
  
  logger.info(`✅ Encontrados ${vehicles.length} vehículos: ${vehicles.map(v => v.identifier).join(', ')}`);
  
  // Obtener sesiones en el período
  const sessions = await prisma.session.findMany({
    where: {
      vehicleId: { in: vehicles.map(v => v.id) },
      startTime: { gte: startDate, lte: endDate }
    },
    select: {
      id: true,
      sessionNumber: true,
      startTime: true,
      endTime: true,
      Vehicle: {
        select: { identifier: true, name: true }
      }
    },
    orderBy: { startTime: 'asc' }
  });
  
  logger.info(`✅ Encontradas ${sessions.length} sesiones en el período`);
  
  report.summary.sessionsChecked = sessions.map(s => s.id);
  report.summary.totalChecked = sessions.length;
  
  // Validar cada sesión
  for (const session of sessions) {
    logger.info(`🔍 Validando segmentos de sesión ${session.sessionNumber} (${session.Vehicle.identifier})`);
    
    try {
      // 1. Obtener GPS y filtrar rebotes (> 160 km/h)
      const gpsMeasurements = await prisma.gpsMeasurement.findMany({
        where: { sessionId: session.id },
        orderBy: { timestamp: 'asc' },
        select: {
          timestamp: true,
          latitude: true,
          longitude: true,
          speed: true
        }
      });
      
      // ✅ FILTRAR REBOTES GPS (FASE 1)
      const gpsFiltrado = filterGPSRebotes(gpsMeasurements);
      logger.info(`   GPS: ${gpsMeasurements.length} total, ${gpsFiltrado.length} después de filtrar rebotes`);
      
      // 2. Obtener rotativo
      const rotativoMeasurements = await prisma.rotativoMeasurement.findMany({
        where: { sessionId: session.id },
        orderBy: { timestamp: 'asc' },
        select: {
          timestamp: true,
          state: true
        }
      });
      
      // 3. Regenerar segmentos desde cero (usando GPS filtrado)
      // Nota: generateOperationalSegments usa GPS de BD, así que necesitamos
      // regenerar los segmentos o validar los existentes con GPS filtrado
      
      // 4. Obtener segmentos existentes
      const segmentosExistentes = await prisma.operational_state_segments.findMany({
        where: { sessionId: session.id },
        orderBy: { startTime: 'asc' },
        select: {
          id: true,
          clave: true,
          startTime: true,
          endTime: true
        }
      });
      
      // 5. Validar tiempo muerto
      const coverage = validateSegmentCoverage(
        session.startTime,
        session.endTime,
        segmentosExistentes
      );
      
      if (coverage.tiempoMuerto > 60) { // Más de 60 segundos
        report.errors.push({
          fase: 'FASE 2 - Segmentos',
          tipo: 'TIEMPO_MUERTO',
          descripcion: `Tiempo muerto de ${coverage.tiempoMuerto.toFixed(1)} segundos (${(coverage.tiempoMuerto / 60).toFixed(1)} minutos)`,
          severidad: classifyIssue('TIEMPO_MUERTO'),
          sessionId: session.id
        });
      } else if (coverage.tiempoMuerto > 0) {
        report.warnings.push({
          fase: 'FASE 2 - Segmentos',
          tipo: 'TIEMPO_MUERTO_MENOR',
          descripcion: `Tiempo muerto de ${coverage.tiempoMuerto.toFixed(1)} segundos`,
          sessionId: session.id
        });
      }
      
      // Documentar gaps
      for (const gap of coverage.gaps) {
        const gapMinutos = gap.duracion / 60;
        if (gapMinutos > 60) {
          report.warnings.push({
            fase: 'FASE 2 - Segmentos',
            tipo: 'GAP_SEVERO',
            descripcion: `Gap de ${gapMinutos.toFixed(1)} minutos entre segmentos (posible apagado dispositivo)`,
            sessionId: session.id,
            timestamp: gap.start.toISOString()
          });
        } else if (gapMinutos > 10) {
          report.warnings.push({
            fase: 'FASE 2 - Segmentos',
            tipo: 'GAP_MEDIO',
            descripcion: `Gap de ${gapMinutos.toFixed(1)} minutos entre segmentos`,
            sessionId: session.id,
            timestamp: gap.start.toISOString()
          });
        }
      }
      
      // 6. Validar duración negativa
      for (const segmento of segmentosExistentes) {
        const duracion = (segmento.endTime.getTime() - segmento.startTime.getTime()) / 1000;
        if (duracion <= 0) {
          report.errors.push({
            fase: 'FASE 2 - Segmentos',
            tipo: 'DURACION_NEGATIVA',
            descripcion: `Segmento con duración ${duracion.toFixed(1)} segundos (debe ser > 0)`,
            severidad: classifyIssue('DURACION_NEGATIVA'),
            sessionId: session.id,
            segmentId: segmento.id
          });
        } else if (duracion < 1) {
          report.warnings.push({
            fase: 'FASE 2 - Segmentos',
            tipo: 'DURACION_MUY_CORTA',
            descripcion: `Segmento con duración muy corta: ${duracion.toFixed(2)} segundos`,
            sessionId: session.id,
            segmentId: segmento.id
          });
        }
      }
      
      // 7. Detectar segmentos solapados
      const solapados = detectOverlappingSegments(segmentosExistentes);
      for (const solapado of solapados) {
        report.errors.push({
          fase: 'FASE 2 - Segmentos',
          tipo: 'SEGMENTOS_SOLAPADOS',
          descripcion: `Segmentos solapados: ${(solapado.overlap).toFixed(1)} segundos de solapamiento`,
          severidad: classifyIssue('SOLAPADO'),
          sessionId: session.id,
          segmentId: solapado.segment1.id
        });
      }
      
      // 8. Validar coherencia lógica (solo si hay GPS y rotativo)
      if (gpsFiltrado.length > 0 && rotativoMeasurements.length > 0) {
        for (const segmento of segmentosExistentes) {
          const coherencia = validateSegmentCoherence(
            segmento,
            gpsFiltrado,
            rotativoMeasurements
          );
          
          if (!coherencia.valido) {
            for (const error of coherencia.errores) {
              report.errors.push({
                fase: 'FASE 2 - Segmentos',
                tipo: `INCOHERENTE_${error.toUpperCase().replace(/\s+/g, '_')}`,
                descripcion: `Segmento clave ${segmento.clave}: ${error}`,
                severidad: classifyIssue('INCOHERENTE'),
                sessionId: session.id,
                segmentId: segmento.id
              });
            }
          }
        }
      }
      
      report.summary.valid += segmentosExistentes.length;
      
    } catch (error: any) {
      logger.error(`❌ Error validando sesión ${session.id}:`, error);
      report.errors.push({
        fase: 'FASE 2 - Segmentos',
        tipo: 'ERROR_VALIDACION',
        descripcion: `Error al validar sesión: ${error.message}`,
        severidad: Severity.ERROR,
        sessionId: session.id
      });
    }
  }
  
  // Calcular resumen final
  report.summary.errors = report.errors.length;
  report.summary.warnings = report.warnings.length;
  
  logger.info('✅ FASE 2 completada', {
    totalChecked: report.summary.totalChecked,
    valid: report.summary.valid,
    errors: report.summary.errors,
    warnings: report.summary.warnings
  });
  
  return report;
}

// Ejecutar si se llama directamente
const isMainModule = import.meta.url === `file://${process.argv[1]}` || 
                     import.meta.url.endsWith(process.argv[1]?.replace(/\\/g, '/') || '') ||
                     process.argv[1]?.includes('fase2-segmentos-validation');

if (isMainModule || process.argv.length > 2) {
  const vehicleIdentifiers = process.argv[2]?.split(',') || ['DOBACK023', 'DOBACK027', 'DOBACK028'];
  const startDateStr = process.argv[3] || '2025-10-01';
  const endDateStr = process.argv[4] || '2025-10-31';
  
  const startDate = new Date(startDateStr);
  const endDate = new Date(endDateStr);
  endDate.setHours(23, 59, 59, 999);
  
  auditFase2Segmentos(vehicleIdentifiers, startDate, endDate)
    .then(report => {
      // Guardar reporte JSON
      const reportDir = join(__dirname, '../../../../docs/AUDITORIA/reportes');
      mkdirSync(reportDir, { recursive: true });
      
      const reportPath = join(reportDir, `fase2-segmentos-${new Date().toISOString().split('T')[0]}.json`);
      writeFileSync(reportPath, JSON.stringify(report, null, 2), 'utf-8');
      
      logger.info(`✅ Reporte guardado en: ${reportPath}`);
      
      // Mostrar resumen
      console.log('\n📊 RESUMEN FASE 2 - SEGMENTOS:');
      console.log(`Total sesiones validadas: ${report.summary.totalChecked}`);
      console.log(`Segmentos válidos: ${report.summary.valid}`);
      console.log(`Errores encontrados: ${report.summary.errors}`);
      console.log(`Warnings encontrados: ${report.summary.warnings}`);
      
      if (report.errors.length > 0) {
        console.log('\n❌ ERRORES CRÍTICOS:');
        report.errors.slice(0, 10).forEach((error, i) => {
          console.log(`${i + 1}. [${error.severidad}] ${error.tipo}: ${error.descripcion}`);
        });
        if (report.errors.length > 10) {
          console.log(`... y ${report.errors.length - 10} errores más`);
        }
      }
      
      if (report.warnings.length > 0) {
        console.log('\n⚠️ WARNINGS:');
        report.warnings.slice(0, 10).forEach((warning, i) => {
          console.log(`${i + 1}. ${warning.tipo}: ${warning.descripcion}`);
        });
        if (report.warnings.length > 10) {
          console.log(`... y ${report.warnings.length - 10} warnings más`);
        }
      }
      
      process.exit(0);
    })
    .catch(error => {
      logger.error('❌ Error en auditoría FASE 2:', error);
      process.exit(1);
    })
    .finally(() => {
      prisma.$disconnect();
    });
}

export { auditFase2Segmentos };
export type { ValidationReport };

