/**
 * 🔍 FASE 1 - AUDITORÍA DE PARSING
 * 
 * Valida datos ya persistidos en la BD:
 * - Timestamps (duplicados, orden, gaps > 10 min)
 * - SI válido (no NaN, null, undefined)
 * - Rebotes GPS (> 160 km/h)
 * 
 * Formato de salida: JSON según especificación del plan 2.1
 */

import { PrismaClient } from '@prisma/client';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { writeFileSync, mkdirSync } from 'fs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const prisma = new PrismaClient();

// Logger simple para scripts
const logger = {
  info: (msg: string, meta?: any) => console.log(`[INFO] ${msg}`, meta || ''),
  warn: (msg: string, meta?: any) => console.warn(`[WARN] ${msg}`, meta || ''),
  error: (msg: string, meta?: any) => console.error(`[ERROR] ${msg}`, meta || '')
};

export interface ValidationReport {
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
    timestamp?: string;
    valorAnterior?: any;
    valorNuevo?: any;
  }>;
  warnings: Array<{
    fase: string;
    tipo: string;
    descripcion: string;
    sessionId?: string;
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
  if (tipo.includes('DUPLICADO') || 
      tipo.includes('NEGATIVO') || 
      tipo.includes('INVALIDO') ||
      tipo.includes('TIEMPO_MUERTO') ||
      tipo.includes('INCOHERENTE') ||
      tipo.includes('UNIDAD_INCORRECTA') ||
      tipo.includes('SESION_VACIA') ||
      tipo.includes('SI_NAN') ||
      tipo.includes('SI_NULL') ||
      tipo.includes('SI_UNDEFINED') ||
      tipo.includes('SI_FUERA_RANGO') ||
      tipo.includes('REBOTE_GPS')) { // Rebotes GPS son ERROR
    return Severity.ERROR;
  }
  return Severity.WARNING;
}

/**
 * Valida timestamps en una secuencia de mediciones
 */
function validateTimestamps<T extends { timestamp: Date }>(
  mediciones: T[],
  sessionId: string,
  tipo: 'GPS' | 'STABILITY' | 'ROTATIVO'
): {
  validas: T[];
  errores: Array<{ tipo: string; descripcion: string; timestamp?: string }>;
  warnings: Array<{ tipo: string; descripcion: string; timestamp?: string }>;
} {
  const errores: Array<{ tipo: string; descripcion: string; timestamp?: string }> = [];
  const warnings: Array<{ tipo: string; descripcion: string; timestamp?: string }> = [];
  const validas: T[] = [];
  
  let ultimoTimestamp: Date | null = null;
  const timestampsVistos = new Set<number>();
  
  for (let i = 0; i < mediciones.length; i++) {
    const actual = mediciones[i];
    const timestampMs = actual.timestamp.getTime();
    
    // Validar duplicados
    if (timestampsVistos.has(timestampMs)) {
      errores.push({
        tipo: 'TIMESTAMP_DUPLICADO',
        descripcion: `Timestamp duplicado en ${tipo} (índice ${i}): ${actual.timestamp.toISOString()}`,
        timestamp: actual.timestamp.toISOString()
      });
      continue; // Descartar duplicado
    }
    timestampsVistos.add(timestampMs);
    
    // Validar orden
    if (ultimoTimestamp && timestampMs < ultimoTimestamp.getTime()) {
      errores.push({
        tipo: 'TIMESTAMP_INVERSO',
        descripcion: `Timestamp retrocede en ${tipo} (índice ${i}): ${ultimoTimestamp.toISOString()} → ${actual.timestamp.toISOString()}`,
        timestamp: actual.timestamp.toISOString()
      });
      continue; // Descartar inverso
    }
    
    // Validar gaps > 10 minutos
    if (ultimoTimestamp) {
      const gapMs = timestampMs - ultimoTimestamp.getTime();
      const gapMinutos = gapMs / 60000;
      if (gapMinutos > 10) {
        warnings.push({
          tipo: 'GAP_TEMPORAL',
          descripcion: `Gap de ${gapMinutos.toFixed(1)} minutos en ${tipo} (índice ${i})`,
          timestamp: actual.timestamp.toISOString()
        });
        // No continuar - permitir pero marcar
      }
    }
    
    validas.push(actual);
    ultimoTimestamp = actual.timestamp;
  }
  
  return { validas, errores, warnings };
}

/**
 * Valida SI en mediciones de estabilidad
 */
function validateSI(
  mediciones: Array<{ timestamp: Date; si: number | null | undefined }>,
  sessionId: string
): {
  validas: typeof mediciones;
  errores: Array<{ tipo: string; descripcion: string; timestamp?: string }>;
} {
  const errores: Array<{ tipo: string; descripcion: string; timestamp?: string }> = [];
  const validas: typeof mediciones = [];
  
  for (const medicion of mediciones) {
    const si = medicion.si;
    
    if (si === null) {
      errores.push({
        tipo: 'SI_NULL',
        descripcion: `SI es null en medición de estabilidad`,
        timestamp: medicion.timestamp.toISOString()
      });
      continue;
    }
    
    if (si === undefined) {
      errores.push({
        tipo: 'SI_UNDEFINED',
        descripcion: `SI es undefined en medición de estabilidad`,
        timestamp: medicion.timestamp.toISOString()
      });
      continue;
    }
    
    if (typeof si !== 'number') {
      errores.push({
        tipo: 'SI_NO_NUMERO',
        descripcion: `SI no es número: ${typeof si}`,
        timestamp: medicion.timestamp.toISOString()
      });
      continue;
    }
    
    if (Number.isNaN(si)) {
      errores.push({
        tipo: 'SI_NAN',
        descripcion: `SI es NaN en medición de estabilidad`,
        timestamp: medicion.timestamp.toISOString()
      });
      continue;
    }
    
    if (!Number.isFinite(si)) {
      errores.push({
        tipo: 'SI_NO_FINITO',
        descripcion: `SI no es finito: ${si}`,
        timestamp: medicion.timestamp.toISOString()
      });
      continue;
    }
    
    if (si < 0 || si > 1) {
      errores.push({
        tipo: 'SI_FUERA_RANGO',
        descripcion: `SI fuera de rango [0,1]: ${si}`,
        timestamp: medicion.timestamp.toISOString()
      });
      continue;
    }
    
    validas.push(medicion);
  }
  
  return { validas, errores };
}

/**
 * Valida rebotes GPS (velocidad > 160 km/h)
 */
function validateGPSRebotes(
  mediciones: Array<{ timestamp: Date; latitude: number; longitude: number; speed: number | null }>,
  sessionId: string
): {
  validas: typeof mediciones;
  errores: Array<{ tipo: string; descripcion: string; timestamp?: string }>;
} {
  const errores: Array<{ tipo: string; descripcion: string; timestamp?: string }> = [];
  const validas: typeof mediciones = [];
  
  const MAX_SPEED_KMH = 160;
  
  for (const medicion of mediciones) {
    if (medicion.speed === null || medicion.speed === undefined) {
      validas.push(medicion); // Sin velocidad no se puede validar rebote
      continue;
    }
    
    // Convertir m/s a km/h si es necesario
    // Asumimos que speed está en m/s (típico en GPS)
    const velocidadKmh = medicion.speed * 3.6;
    
    if (velocidadKmh > MAX_SPEED_KMH) {
      errores.push({
        tipo: 'REBOTE_GPS',
        descripcion: `Velocidad GPS excesiva: ${velocidadKmh.toFixed(1)} km/h (máximo: ${MAX_SPEED_KMH} km/h)`,
        timestamp: medicion.timestamp.toISOString()
      });
      continue; // Descartar rebote
    }
    
    validas.push(medicion);
  }
  
  return { validas, errores };
}

/**
 * Función principal de auditoría FASE 1
 */
async function auditFase1Parsing(
  vehicleIdentifiers: string[],
  startDate: Date,
  endDate: Date
): Promise<ValidationReport> {
  logger.info('🔍 Iniciando FASE 1 - Auditoría de Parsing', {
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
    logger.info(`🔍 Validando sesión ${session.sessionNumber} (${session.Vehicle.identifier})`);
    
    // 1. Validar timestamps GPS
    const gpsMeasurements = await prisma.gpsMeasurement.findMany({
      where: { sessionId: session.id },
      orderBy: { timestamp: 'asc' },
      select: {
        id: true,
        timestamp: true,
        latitude: true,
        longitude: true,
        speed: true
      }
    });
    
    if (gpsMeasurements.length > 0) {
      const gpsValidation = validateTimestamps(gpsMeasurements, session.id, 'GPS');
      
      // Añadir errores
      for (const error of gpsValidation.errores) {
        report.errors.push({
          fase: 'FASE 1 - Parsing',
          tipo: error.tipo,
          descripcion: error.descripcion,
          severidad: classifyIssue(error.tipo),
          sessionId: session.id,
          timestamp: error.timestamp
        });
      }
      
      // Añadir warnings
      for (const warning of gpsValidation.warnings) {
        report.warnings.push({
          fase: 'FASE 1 - Parsing',
          tipo: warning.tipo,
          descripcion: warning.descripcion,
          sessionId: session.id,
          timestamp: warning.timestamp
        });
      }
      
      // Validar rebotes GPS
      const rebotesValidation = validateGPSRebotes(gpsValidation.validas, session.id);
      
      for (const error of rebotesValidation.errores) {
        report.errors.push({
          fase: 'FASE 1 - Parsing',
          tipo: error.tipo,
          descripcion: error.descripcion,
          severidad: classifyIssue(error.tipo),
          sessionId: session.id,
          timestamp: error.timestamp
        });
      }
      
      report.summary.valid += rebotesValidation.validas.length;
    }
    
    // 2. Validar timestamps Stability
    const stabilityMeasurements = await prisma.stabilityMeasurement.findMany({
      where: { sessionId: session.id },
      orderBy: { timestamp: 'asc' },
      select: {
        id: true,
        timestamp: true,
        si: true
      }
    });
    
    if (stabilityMeasurements.length > 0) {
      const stabilityValidation = validateTimestamps(stabilityMeasurements, session.id, 'STABILITY');
      
      // Añadir errores de timestamps
      for (const error of stabilityValidation.errores) {
        report.errors.push({
          fase: 'FASE 1 - Parsing',
          tipo: error.tipo,
          descripcion: error.descripcion,
          severidad: classifyIssue(error.tipo),
          sessionId: session.id,
          timestamp: error.timestamp
        });
      }
      
      // Añadir warnings de timestamps
      for (const warning of stabilityValidation.warnings) {
        report.warnings.push({
          fase: 'FASE 1 - Parsing',
          tipo: warning.tipo,
          descripcion: warning.descripcion,
          sessionId: session.id,
          timestamp: warning.timestamp
        });
      }
      
      // Validar SI
      const siValidation = validateSI(stabilityValidation.validas, session.id);
      
      for (const error of siValidation.errores) {
        report.errors.push({
          fase: 'FASE 1 - Parsing',
          tipo: error.tipo,
          descripcion: error.descripcion,
          severidad: classifyIssue(error.tipo),
          sessionId: session.id,
          timestamp: error.timestamp
        });
      }
      
      report.summary.valid += siValidation.validas.length;
    }
    
    // 3. Validar timestamps Rotativo
    const rotativoMeasurements = await prisma.rotativoMeasurement.findMany({
      where: { sessionId: session.id },
      orderBy: { timestamp: 'asc' },
      select: {
        id: true,
        timestamp: true,
        state: true
      }
    });
    
    if (rotativoMeasurements.length > 0) {
      const rotativoValidation = validateTimestamps(rotativoMeasurements, session.id, 'ROTATIVO');
      
      // Añadir errores
      for (const error of rotativoValidation.errores) {
        report.errors.push({
          fase: 'FASE 1 - Parsing',
          tipo: error.tipo,
          descripcion: error.descripcion,
          severidad: classifyIssue(error.tipo),
          sessionId: session.id,
          timestamp: error.timestamp
        });
      }
      
      // Añadir warnings
      for (const warning of rotativoValidation.warnings) {
        report.warnings.push({
          fase: 'FASE 1 - Parsing',
          tipo: warning.tipo,
          descripcion: warning.descripcion,
          sessionId: session.id,
          timestamp: warning.timestamp
        });
      }
      
      report.summary.valid += rotativoValidation.validas.length;
    }
  }
  
  // Calcular resumen final
  report.summary.errors = report.errors.length;
  report.summary.warnings = report.warnings.length;
  
  logger.info('✅ FASE 1 completada', {
    totalChecked: report.summary.totalChecked,
    valid: report.summary.valid,
    errors: report.summary.errors,
    warnings: report.summary.warnings
  });
  
  return report;
}

// Ejecutar si se llama directamente
// En ES modules, verificamos si el archivo actual es el que se está ejecutando
const currentFile = fileURLToPath(import.meta.url);
const scriptFile = process.argv[1]?.replace(/\\/g, '/');
const isMainModule = currentFile.replace(/\\/g, '/').endsWith(scriptFile || '') || 
                     process.argv[1]?.includes('fase1-parsing-validation');

if (isMainModule || process.argv.length > 2) {
  const vehicleIdentifiers = process.argv[2]?.split(',') || ['DOBACK023', 'DOBACK027', 'DOBACK028'];
  const startDateStr = process.argv[3] || '2025-10-01';
  const endDateStr = process.argv[4] || '2025-10-31';
  
  const startDate = new Date(startDateStr);
  const endDate = new Date(endDateStr);
  endDate.setHours(23, 59, 59, 999); // Fin del día
  
  auditFase1Parsing(vehicleIdentifiers, startDate, endDate)
    .then(report => {
      // Guardar reporte JSON
      // Desde backend/src/scripts/auditoria -> subir 4 niveles para llegar a raíz -> docs/AUDITORIA/reportes
      const reportDir = join(__dirname, '../../../../docs/AUDITORIA/reportes');
      mkdirSync(reportDir, { recursive: true });
      
      const reportPath = join(reportDir, `fase1-parsing-${new Date().toISOString().split('T')[0]}.json`);
      writeFileSync(reportPath, JSON.stringify(report, null, 2), 'utf-8');
      
      logger.info(`✅ Reporte guardado en: ${reportPath}`);
      
      // Mostrar resumen
      console.log('\n📊 RESUMEN FASE 1 - PARSING:');
      console.log(`Total sesiones validadas: ${report.summary.totalChecked}`);
      console.log(`Mediciones válidas: ${report.summary.valid}`);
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
      logger.error('❌ Error en auditoría FASE 1:', error);
      process.exit(1);
    })
    .finally(() => {
      prisma.$disconnect();
    });
}

export { auditFase1Parsing };

