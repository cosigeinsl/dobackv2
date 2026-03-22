/**
 * ⚠️ DEPRECATED: Este controlador es antiguo
 * 
 * @deprecated Usar /api/upload-unified/unified en su lugar
 * 
 * PROBLEMAS:
 * - No detecta sesiones múltiples (1-62 por archivo)
 * - No valida calidad de datos
 * - No interpola GPS
 * - No guarda métricas de calidad
 * 
 * SISTEMA NUEVO:
 * - POST /api/upload-unified/unified
 * - UnifiedFileProcessor.ts
 * - RobustGPSParser, RobustStabilityParser, RobustRotativoParser
 * 
 * Mantener solo por compatibilidad temporal
 */

import express, { NextFunction, RequestHandler, Request as ExpressRequest, Response as ExpressResponse, Router } from 'express';
import fs from 'fs';
import jwt from 'jsonwebtoken';
import multer from 'multer';
import path from 'path';
import crypto from 'crypto';
import { config } from '../config/env';
import { getCMadridPath } from '../config/paths';
import { prisma } from '../lib/prisma';
import { authenticate } from '../middleware/auth';
import { validateOrganization } from '../middleware/validateOrganization';
import { kpiCacheService } from '../services/KPICacheService';
import { unifiedFileProcessorV2 } from '../services/upload/UnifiedFileProcessorV2';
import { logger } from '../utils/logger';
import {
    requireOrgForLegacyUpload,
    resolveOrgUserForCmadridBatch
} from '../utils/pipelineOrgContext';

const router = Router();

// ⚠️ DEPRECATION WARNING: Log warning cuando se use esta ruta
router.use((req, res, next) => {
    logger.warn('⚠️ RUTA DEPRECATED USADA: /api/upload/*', {
        ruta: req.path,
        metodo: req.method,
        migracion: 'Usar /api/upload/unified en su lugar',
        documentacion: 'Ver docs/API_UPLOAD.md'
    });
    next();
});

// ✅ Todas las rutas requieren autenticación y pertenecer a la organización del usuario
router.use(authenticate, validateOrganization);

// Configuración de multer para subida de archivos
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const uploadDir = path.join(__dirname, '../../uploads');
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true });
    }
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const base = path.basename(file.originalname || 'upload.txt').replace(/[^a-zA-Z0-9._-]/g, '_');
    const stem = base.toLowerCase().endsWith('.txt') ? base.slice(0, -4) : base;
    cb(null, `${Date.now()}-${stem.slice(0, 120)}.txt`);
  }
});

const upload = multer({
  storage: storage,
  limits: { fileSize: 100 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (file.originalname.match(/\.(txt)$/)) {
      cb(null, true);
    } else {
      cb(new Error('Solo se permiten archivos .txt') as any, false);
    }
  }
});

// Función para extraer información del nombre del archivo
function parseFileName(filename: string) {
  const match = filename.match(/^(ESTABILIDAD|GPS|ROTATIVO|CAN)_DOBACK(\d+)_(\d{8})\.txt$/);
  if (!match) {
    throw new Error(`Formato de archivo inválido: ${filename}`);
  }

  return {
    tipo: match[1].toLowerCase(),
    vehiculo: `DOBACK${match[2]}`,
    fecha: match[3]
  };
}

// Función para parsear archivo de Estabilidad
function parseStabilityFile(content: string) {
  const lines = content.split('\n').filter(line => line.trim());
  const sessions: any[] = [];
  let currentSession: any = null;
  let headers: string[] | null = null;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();

    // Detectar inicio de sesión
    if (line.startsWith('ESTABILIDAD;') && line.includes('Sesión:')) {
      if (currentSession) {
        sessions.push(currentSession);
      }

      const sessionMatch = line.match(/ESTABILIDAD;(\d{2}\/\d{2}\/\d{4} \d{2}:\d{2}:\d{2});DOBACK(\d+);Sesión:(\d+);/);
      if (sessionMatch) {
        currentSession = {
          sessionNumber: parseInt(sessionMatch[3]),
          startTime: new Date(sessionMatch[1].replace(/(\d{2})\/(\d{2})\/(\d{4})/, '$3-$2-$1')),
          vehicleId: `DOBACK${sessionMatch[2]}`,
          measurements: []
        };
      }
    }
    // Detectar cabeceras de columnas
    else if (line.includes('ax; ay; az;')) {
      headers = line.split(';').map(h => h.trim()).filter(h => h);
    }
    // Datos de medición
    else if (currentSession && headers && line.includes(';') && !line.match(/^\d{2}:\d{2}:\d{2}$/)) {
      const values = line.split(';').map(v => v.trim()).filter(v => v);
      if (values.length >= 19) {
        try {
          // ✅ Validar y normalizar SI en rango [0,1]
          const siRaw = parseFloat(values[15]);
          const siNormalizado = Math.max(0, Math.min(1, siRaw));

          const measurement = {
            timestamp: new Date(currentSession.startTime.getTime() + (currentSession.measurements.length * 100)), // Aproximación
            ax: parseFloat(values[0]),
            ay: parseFloat(values[1]),
            az: parseFloat(values[2]),
            gx: parseFloat(values[3]),
            gy: parseFloat(values[4]),
            gz: parseFloat(values[5]),
            roll: parseFloat(values[6]),
            pitch: parseFloat(values[7]),
            yaw: parseFloat(values[8]),
            timeantwifi: parseFloat(values[9]),
            usciclo1: parseFloat(values[10]),
            usciclo2: parseFloat(values[11]),
            usciclo3: parseFloat(values[12]),
            usciclo4: parseFloat(values[13]),
            usciclo5: parseFloat(values[14]),
            si: siNormalizado, // ✅ VALIDADO: clamped a [0,1]
            accmag: parseFloat(values[16]),
            microsds: parseFloat(values[17]),
            k3: parseFloat(values[18])
          };
          currentSession.measurements.push(measurement);
        } catch (error) {
          logger.warn(`Error parseando línea de estabilidad: ${line}`);
        }
      }
    }
  }

  if (currentSession) {
    sessions.push(currentSession);
  }

  return sessions;
}

// Función para parsear archivo GPS
function parseGpsFile(content: string) {
  const lines = content.split('\n').filter(line => line.trim());
  const sessions: any[] = [];
  let currentSession: any = null;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();

    // Detectar inicio de sesión
    if (line.startsWith('GPS;') && line.includes('Sesión:')) {
      if (currentSession) {
        sessions.push(currentSession);
      }

      const sessionMatch = line.match(/GPS;(\d{2}\/\d{2}\/\d{4}-\d{2}:\d{2}:\d{2});DOBACK(\d+);Sesión:(\d+)/);
      if (sessionMatch) {
        currentSession = {
          sessionNumber: parseInt(sessionMatch[3]),
          startTime: new Date(sessionMatch[1].replace(/(\d{2})\/(\d{2})\/(\d{4})-(\d{2}:\d{2}:\d{2})/, '$3-$2-$1 $4')),
          vehicleId: `DOBACK${sessionMatch[2]}`,
          measurements: []
        };
      }
    }
    // Datos GPS
    else if (currentSession && line.includes('Hora Raspberry-') && line.includes('sin datos GPS')) {
      // GPS sin señal - crear registro con valores por defecto
      const timeMatch = line.match(/Hora Raspberry-(\d{2}:\d{2}:\d{2}),(\d{2}\/\d{2}\/\d{4})/);
      if (timeMatch) {
        const measurement = {
          timestamp: new Date(`${timeMatch[2].replace(/(\d{2})\/(\d{2})\/(\d{4})/, '$3-$2-$1')} ${timeMatch[1]}`),
          latitude: 0,
          longitude: 0,
          altitude: 0,
          speed: 0,
          satellites: 0,
          quality: 'NO_FIX',
          hdop: 0,
          fix: '0',
          heading: 0,
          accuracy: 0
        };
        currentSession.measurements.push(measurement);
      }
    }
    // GPS con datos válidos (formato directo: 09:40:10,01/10/2025,07:40:10,lat,lng,alt,hdop,fix,sats,speed)
    else if (currentSession && line.includes(',') && !line.includes('HoraRaspberry,Fecha,Hora(GPS)') && !line.includes('sin datos GPS')) {
      const values = line.split(',');
      if (values.length >= 10) {
        try {
          // Verificar si es una línea con coordenadas GPS reales (contiene números decimales en posiciones 3 y 4)
          const lat = parseFloat(values[3]);
          const lng = parseFloat(values[4]);

          if (!isNaN(lat) && !isNaN(lng) && lat !== 0 && lng !== 0) {
            // Parsear fecha y hora para timestamp
            const dateStr = values[1]; // 01/10/2025
            const timeStr = values[0]; // 09:40:10
            const timestamp = new Date(`${dateStr.replace(/(\d{2})\/(\d{2})\/(\d{4})/, '$3-$2-$1')} ${timeStr}`);

            const measurement = {
              timestamp: timestamp,
              latitude: lat,
              longitude: lng,
              altitude: parseFloat(values[5]) || 0,
              speed: parseFloat(values[9]) || 0,
              satellites: parseInt(values[8]) || 0,
              quality: values[7] === '1' ? 'GPS' : 'NO_FIX',
              hdop: parseFloat(values[6]) || 0,
              fix: values[7] || '0',
              heading: 0,
              accuracy: 0
            };
            currentSession.measurements.push(measurement);
            // ✅ CORRECCIÓN: Cambiar a debug para reducir verbosidad
            logger.debug(`✅ GPS real procesado: ${lat}, ${lng} a las ${timeStr}`);
          }
        } catch (error) {
          logger.warn(`Error parseando línea GPS: ${line}`);
        }
      }
    }
  }

  if (currentSession) {
    sessions.push(currentSession);
  }

  return sessions;
}

// Función para parsear archivo Rotativo
function parseRotativoFile(content: string) {
  const lines = content.split('\n').filter(line => line.trim());
  const sessions: any[] = [];
  let currentSession: any = null;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();

    // Detectar inicio de sesión
    if (line.startsWith('ROTATIVO;') && line.includes('Sesión:')) {
      if (currentSession) {
        sessions.push(currentSession);
      }

      const sessionMatch = line.match(/ROTATIVO;(\d{2}\/\d{2}\/\d{4}-\d{2}:\d{2}:\d{2});DOBACK(\d+);Sesión:(\d+)/);
      if (sessionMatch) {
        currentSession = {
          sessionNumber: parseInt(sessionMatch[3]),
          startTime: new Date(sessionMatch[1].replace(/(\d{2})\/(\d{2})\/(\d{4})-(\d{2}:\d{2}:\d{2})/, '$3-$2-$1 $4')),
          vehicleId: `DOBACK${sessionMatch[2]}`,
          measurements: []
        };
      }
    }
    // Datos Rotativo
    else if (currentSession && line.includes(';') && !line.includes('Fecha-Hora;Estado')) {
      const values = line.split(';');
      if (values.length >= 2) {
        try {
          const measurement = {
            timestamp: new Date(values[0].replace(/(\d{2})\/(\d{2})\/(\d{4})-(\d{2}:\d{2}:\d{2})/, '$3-$2-$1 $4')),
            state: values[1].trim()
          };
          currentSession.measurements.push(measurement);
        } catch (error) {
          logger.warn(`Error parseando línea rotativo: ${line}`);
        }
      }
    }
  }

  if (currentSession) {
    sessions.push(currentSession);
  }

  return sessions;
}

// Función para parsear archivo CAN
function parseCanFile(content: string) {
  const lines = content.split('\n').filter(line => line.trim());
  const sessions: any[] = [];
  let currentSession: any = null;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();

    // Detectar inicio de sesión CAN
    if (line.startsWith('CAN;') && line.includes('Sesión:')) {
      if (currentSession) {
        sessions.push(currentSession);
      }

      const sessionMatch = line.match(/CAN;(\d{2}\/\d{2}\/\d{4} \d{2}:\d{2}:\d{2});DOBACK(\d+);Sesión:(\d+);/);
      if (sessionMatch) {
        currentSession = {
          sessionNumber: parseInt(sessionMatch[3]),
          startTime: new Date(sessionMatch[1].replace(/(\d{2})\/(\d{2})\/(\d{4})/, '$3-$2-$1')),
          vehicleId: `DOBACK${sessionMatch[2]}`,
          measurements: []
        };
      }
    }
    // Datos CAN (formato típico: ID;Datos;Timestamp)
    else if (currentSession && line.includes(';') && !line.includes('ID;Datos;Timestamp')) {
      const values = line.split(';');
      if (values.length >= 3) {
        try {
          const measurement = {
            timestamp: new Date(currentSession.startTime.getTime() + (currentSession.measurements.length * 100)),
            canId: values[0].trim(),
            data: values[1].trim(),
            rawTimestamp: values[2] ? values[2].trim() : null
          };
          currentSession.measurements.push(measurement);
        } catch (error) {
          logger.warn(`Error parseando línea CAN: ${line}`);
        }
      }
    }
  }

  if (currentSession) {
    sessions.push(currentSession);
  }

  return sessions;
}
// Función para obtener o crear vehículo en la base de datos.
// Busca por identifier, identifier con prefijo de org o por brand (vehículos demo con identifier custom tipo "demo27" y brand "DOBACK027").
async function getOrCreateVehicle(vehicleId: string, organizationId: string): Promise<string> {
  try {
    const idUpper = (vehicleId || '').trim().toUpperCase();
    const orgScopedId = `${organizationId}-${idUpper}`;

    // Buscar vehículo existente por identifier o por brand (evita duplicados en org demo)
    let vehicle = await prisma.vehicle.findFirst({
      where: {
        organizationId,
        OR: [
          { identifier: idUpper },
          { identifier: orgScopedId },
          { brand: idUpper }
        ]
      }
    });

    if (vehicle) {
      return vehicle.id;
    }

    // Si no existe, crearlo
    try {
      vehicle = await prisma.vehicle.create({
        data: {
          identifier: idUpper,
          name: idUpper,
          model: 'Fire Truck',
          licensePlate: `PLATE-${idUpper}-${Date.now().toString(36)}`,
          updatedAt: new Date(),
          type: 'TRUCK',
          status: 'ACTIVE',
          Organization: { connect: { id: organizationId } }
        }
      });
    } catch (e: any) {
      if (e?.code === 'P2002' && e?.meta?.target?.includes?.('identifier')) {
        const existing = await prisma.vehicle.findFirst({
          where: { organizationId, OR: [{ identifier: idUpper }, { identifier: orgScopedId }, { brand: idUpper }] }
        });
        if (existing) return existing.id;
        vehicle = await prisma.vehicle.create({
          data: {
            identifier: orgScopedId,
            name: idUpper,
            model: 'Fire Truck',
            licensePlate: `PLATE-${idUpper}-${Date.now().toString(36)}`,
            updatedAt: new Date(),
            type: 'TRUCK',
            status: 'ACTIVE',
            Organization: { connect: { id: organizationId } }
          }
        });
      } else {
        throw e;
      }
    }
    logger.info(`✨ Vehículo creado: ${idUpper}`);
    return vehicle.id;
  } catch (error) {
    logger.error('Error en getOrCreateVehicle:', error);
    throw error;
  }
}

// Función para guardar sesión en la base de datos (simplificada)
async function saveSession(sessionData: any, vehicleId: string, userId: string, organizationId: string): Promise<{ id: string; created: boolean }> {
  try {
    // Buscar o crear usuario del sistema
    let systemUser = await prisma.user.findFirst({
      where: {
        organizationId: organizationId,
        role: 'ADMIN'
      }
    });

    // Si no hay usuario admin, buscar cualquier usuario de la organización
    if (!systemUser) {
      systemUser = await prisma.user.findFirst({
        where: { organizationId: organizationId }
      });
    }

    const validUserId = systemUser?.id || userId;

    // Verificar si la sesión ya existe (para evitar duplicados)
    const existingSession = await prisma.session.findFirst({
      where: {
        vehicleId: vehicleId,
        startTime: sessionData.startTime,
        sessionNumber: sessionData.sessionNumber || 1,
        source: 'AUTOMATIC_UPLOAD'
      }
    });

    // Si la sesión ya existe, retornarla sin crear duplicado
    if (existingSession) {
      logger.info(`⚠️ Sesión ya existe, omitiendo: ${existingSession.id}`);
      return { id: existingSession.id, created: false };
    }

    // Crear sesión básica solo si no existe
    const session = await prisma.session.create({
      data: {
        startTime: sessionData.startTime,
        endTime: sessionData.endTime ?? new Date(),
        status: 'COMPLETED',
        sequence: sessionData.sessionNumber ?? 1,
        sessionNumber: sessionData.sessionNumber ?? 1,
        source: 'AUTOMATIC_UPLOAD',
        updatedAt: new Date(),
        Vehicle: { connect: { id: vehicleId } },
        Organization: { connect: { id: organizationId } },
        User: { connect: { id: validUserId } }
      }
    });

    // Guardar mediciones según el tipo
    if (sessionData.tipo === 'gps' && sessionData.measurements) {
      await prisma.gpsMeasurement.createMany({
        data: sessionData.measurements.map((m: any) => ({
          sessionId: session.id,
          timestamp: m.timestamp,
          latitude: m.latitude || 0,
          longitude: m.longitude || 0,
          altitude: m.altitude || 0,
          speed: m.speed || 0,
          satellites: m.satellites || 0,
          quality: m.quality || 'NO_FIX'
        })),
        skipDuplicates: true
      });
    }

    if (sessionData.tipo === 'rotativo' && sessionData.measurements) {
      await prisma.rotativoMeasurement.createMany({
        data: sessionData.measurements.map((m: any) => ({
          sessionId: session.id,
          timestamp: m.timestamp,
          state: m.state || 'OFF'
        })),
        skipDuplicates: true
      });
    }

    // ❌ REMOVIDO: await prisma.$disconnect(); - No desconectar aquí (usa singleton)
    logger.info(`💾 Sesión guardada: ${session.id} (${sessionData.measurements?.length || 0} mediciones)`);
    return { id: session.id, created: true };
  } catch (error) {
    logger.error('Error en saveSession:', error);
    throw error;
  }
}

// Endpoint para subir archivo
router.post('/upload', upload.single('file'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No se proporcionó archivo' });
    }

    const userId = (req as any).user?.id || 'system';
    const organizationId = (req as any).orgId || (req as any).user?.organizationId;

    // Parsear información del archivo
    const fileInfo = parseFileName(req.file.originalname);

    // Leer contenido del archivo
    const content = fs.readFileSync(req.file.path, 'utf8');

    // Obtener o crear vehículo
    const vehicleId = await getOrCreateVehicle(fileInfo.vehiculo, organizationId);

    // Parsear archivo según tipo
    let sessions: any[] = [];
    if (fileInfo.tipo === 'estabilidad') {
      sessions = parseStabilityFile(content);
    } else if (fileInfo.tipo === 'gps') {
      sessions = parseGpsFile(content);
    } else if (fileInfo.tipo === 'rotativo') {
      sessions = parseRotativoFile(content);
    }

    // Guardar sesiones en base de datos
    const savedSessions: any[] = [];
    for (const session of sessions) {
      session.tipo = fileInfo.tipo;
      session.endTime = new Date(session.startTime.getTime() + (session.measurements.length * 1000));

      const sessionId = await saveSession(session, vehicleId, userId, organizationId);
      savedSessions.push({
        sessionId,
        sessionNumber: session.sessionNumber,
        startTime: session.startTime,
        endTime: session.endTime,
        measurementsCount: session.measurements.length
      });
    }

    // Registrar archivo subido (simulado)
    logger.info(`Archivo registrado: ${req.file.originalname} tipo: ${fileInfo.tipo}`);

    // Limpiar archivo temporal
    fs.unlinkSync(req.file.path);

    res.json({
      success: true,
      message: `Archivo procesado exitosamente`,
      data: {
        fileName: req.file.originalname,
        vehicle: fileInfo.vehiculo,
        type: fileInfo.tipo,
        sessions: savedSessions,
        totalSessions: sessions.length,
        totalMeasurements: sessions.reduce((sum, s) => sum + s.measurements.length, 0)
      }
    });

  } catch (error) {
    logger.error('Error procesando archivo:', error);

    // Limpiar archivo temporal si existe
    if (req.file && fs.existsSync(req.file.path)) {
      fs.unlinkSync(req.file.path);
    }

    res.status(500).json({
      error: 'Error procesando archivo',
      details: (error as Error).message
    });
  }
});

// Función para validar archivos relacionados
function validateRelatedFiles(files: Express.Multer.File[]) {
  const vehicleGroups: { [key: string]: { [key: string]: { [key: string]: Express.Multer.File } } } = {};

  files.forEach(file => {
    const match = file.originalname.match(/^(ESTABILIDAD|GPS|ROTATIVO|CAN)_DOBACK(\d+)_(\d{8})\.txt$/);
    if (match) {
      const vehicleId = `DOBACK${match[2]}`;
      const date = match[3];
      const type = match[1].toLowerCase();

      if (!vehicleGroups[vehicleId]) {
        vehicleGroups[vehicleId] = {};
      }
      if (!vehicleGroups[vehicleId][date]) {
        vehicleGroups[vehicleId][date] = {};
      }

      vehicleGroups[vehicleId][date][type] = file;
    }
  });

  return vehicleGroups;
}

// Endpoint para subida múltiple de archivos (usa el flujo unificado)
// ✅ MEJORA: Validación de integridad con hash SHA256
async function calculateFileHash(buffer: Buffer): Promise<string> {
    return crypto.createHash('sha256').update(buffer).digest('hex');
}

// ✅ MEJORA: Detectar encoding del archivo
function detectEncoding(buffer: Buffer): string {
    // Detectar BOM (Byte Order Mark)
    if (buffer.length >= 3 && buffer[0] === 0xEF && buffer[1] === 0xBB && buffer[2] === 0xBF) {
        return 'utf8';
    }
    if (buffer.length >= 2 && buffer[0] === 0xFF && buffer[1] === 0xFE) {
        return 'utf16le';
    }
    if (buffer.length >= 2 && buffer[0] === 0xFE && buffer[1] === 0xFF) {
        return 'utf16be';
    }
    // Por defecto UTF-8 (archivos Doback son UTF-8)
    return 'utf8';
}

router.post('/multiple', upload.array('files', 60), async (req, res) => {
  const cleanupTempFiles = () => {
    if (!req.files) return;
    (req.files as Express.Multer.File[]).forEach((file: Express.Multer.File) => {
      if (file?.path && fs.existsSync(file.path)) {
        fs.unlinkSync(file.path);
      }
    });
  };

  try {
    if (!req.files || (req.files as Express.Multer.File[]).length === 0) {
      return res.status(400).json({ error: 'No se proporcionaron archivos' });
    }

    // ✅ NUEVO: Validar tamaño de archivos
    const MAX_FILE_SIZE = 100 * 1024 * 1024; // 100 MB por archivo
    const MAX_TOTAL_SIZE = 500 * 1024 * 1024; // 500 MB total

    const files = req.files as Express.Multer.File[];
    const totalSize = files.reduce((sum, f) => sum + f.size, 0);

    if (totalSize > MAX_TOTAL_SIZE) {
      cleanupTempFiles();
      return res.status(400).json({
        error: `Tamaño total excede ${MAX_TOTAL_SIZE / 1024 / 1024}MB (actual: ${(totalSize / 1024 / 1024).toFixed(2)}MB)`
      });
    }

    for (const file of files) {
      if (file.size > MAX_FILE_SIZE) {
        cleanupTempFiles();
        return res.status(400).json({
          error: `Archivo ${file.originalname} excede ${MAX_FILE_SIZE / 1024 / 1024}MB (actual: ${(file.size / 1024 / 1024).toFixed(2)}MB)`
        });
      }
    }

    const userId = (req as any).user?.id;
    if (!userId) {
      cleanupTempFiles();
      return res.status(401).json({ error: 'Usuario no autenticado' });
    }
    const orgManual = requireOrgForLegacyUpload(req);
    if ('status' in orgManual) {
      cleanupTempFiles();
      return res.status(orgManual.status).json({ error: orgManual.message, code: orgManual.code });
    }
    const { organizationId } = orgManual;

    logger.info('📁 Subida manual iniciada', {
      userId,
      organizationId,
      files: (req.files as Express.Multer.File[]).map(file => file.originalname)
    });

    const vehicleGroups = validateRelatedFiles(req.files as Express.Multer.File[]);
    const vehicleIds = Object.keys(vehicleGroups);
    const dateKeys = vehicleIds.flatMap(v => Object.keys(vehicleGroups[v] || {}));
    const results: any[] = [];
    const errors: Array<{ file: string; error: string }> = [];
    const allSessionIds: string[] = [];

        for (const [vehicleId, dates] of Object.entries(vehicleGroups)) {
      for (const [date, types] of Object.entries(dates)) {
        const archivos: Array<{ nombre: string; buffer: Buffer }> = [];

        for (const [type, file] of Object.entries(types)) {
          if (!file?.path) continue;

          try {
            const buffer = fs.readFileSync(file.path);
            
            // ✅ MEJORA: Validar encoding
            const encoding = detectEncoding(buffer);
            if (encoding !== 'utf8' && encoding !== 'utf16le' && encoding !== 'utf16be') {
                logger.warn(`⚠️ Encoding inesperado en ${file.originalname}: ${encoding}, usando UTF-8`);
            }
            
            // ✅ MEJORA: Calcular hash para validación de integridad
            const fileHash = await calculateFileHash(buffer);
            
            // ✅ MEJORA: Verificar si archivo ya fue procesado (opcional - requiere tabla processedFiles)
            // Por ahora solo logueamos el hash para debugging
            logger.debug(`📋 Hash SHA256 de ${file.originalname}: ${fileHash.substring(0, 16)}...`);
            
            archivos.push({ nombre: file.originalname, buffer });
          } catch (readError: any) {
            logger.error(`❌ Error leyendo archivo temporal ${file.path}`, readError);
            errors.push({ file: file.originalname, error: readError.message });
          }
        }

        if (archivos.length === 0) {
          errors.push({ file: `${vehicleId}_${date}`, error: 'Sin archivos válidos para procesar' });
          continue;
        }

        try {
          const processingResult = await unifiedFileProcessorV2.procesarArchivos(
            archivos,
            organizationId,
            userId
          );

          allSessionIds.push(...processingResult.sessionIds);
          if (processingResult.problemas?.length) {
            processingResult.problemas.forEach(problem => {
              errors.push({ file: problem.archivo, error: problem.error });
            });
          }

          const sessionDetails = processingResult.sessionDetails || [];

          const summarizeFiles = () => {
            const summary: Record<string, { fileName: string; sessionsCount: number; measurementsCount: number; fileSize: number }> = {};

            sessionDetails.forEach(session => {
              (['estabilidad', 'gps', 'rotativo'] as const).forEach(key => {
                const detail = session[key];
                if (!detail) return;
                if (!summary[key]) {
                  const originalFile = types[key as keyof typeof types];
                  summary[key] = {
                    fileName: detail.fileName,
                    sessionsCount: 0,
                    measurementsCount: 0,
                    fileSize: originalFile?.size || 0
                  };
                }
                summary[key].fileName = detail.fileName;
                summary[key].sessionsCount += 1;
                summary[key].measurementsCount += detail.measurements || 0;
              });
            });

            return summary;
          };

          results.push({
            vehicleId,
            date,
            files: summarizeFiles(),
            sessions: sessionDetails.map(session => ({
              sessionNumber: session.sessionNumber,
              sessionId: session.sessionId,
              startTime: session.startTime,
              endTime: session.endTime,
              durationSeconds: session.durationSeconds,
              measurements: session.measurements,
              status: session.status,
              reason: session.reason
            })),
            totalSessions: processingResult.sesionesCreadas,
            totalMeasurements: processingResult.estadisticas.totalMediciones
          });
        } catch (processingError: any) {
          logger.error(`❌ Error procesando grupo ${vehicleId} ${date}`, processingError);
          errors.push({ file: `${vehicleId}_${date}`, error: processingError.message });
        }
      }
    }

    cleanupTempFiles();

    if (allSessionIds.length > 0) {
      try {
        const { UploadPostProcessor } = await import('../services/upload/UploadPostProcessor');
        const postResult = await UploadPostProcessor.process(allSessionIds);
        try {
          const { processSessionsWithAdvancedViolations } = await import('../services/SpeedViolationPostProcessor');
          await processSessionsWithAdvancedViolations(allSessionIds);
        } catch (violErr: any) {
          logger.warn('Violaciones motor avanzado omitidas:', violErr?.message);
        }
        logger.info('✅ Post-procesamiento de subida manual completado', {
          events: postResult.eventsGenerated,
          segments: postResult.segmentsGenerated
        });
      } catch (postError: any) {
        logger.error('❌ Error en post-procesamiento de subida manual', postError);
        errors.push({ file: 'post-processing', error: postError.message });
      }
    }

    res.json({
      success: true,
      message: `Procesados ${req.files.length} archivos exitosamente`,
      data: {
        totalFiles: req.files.length,
        vehicleGroups: results.length,
        results,
        errors: errors.length > 0 ? errors : undefined
      }
    });
  } catch (error: any) {
    logger.error('❌ Error procesando archivos múltiples', error);
    cleanupTempFiles();
    res.status(500).json({
      error: 'Error procesando archivos múltiples',
      details: error.message
    });
  }
});

// Endpoint de prueba
router.get('/test', (req, res) => {
  res.json({
    success: true,
    message: 'Endpoint de subida múltiple funcionando correctamente',
    timestamp: new Date().toISOString(),
    features: ['Estabilidad', 'GPS', 'Rotativo', 'CAN']
  });
});

// Endpoint para obtener archivos subidos (simulado)
// Endpoint para análisis integral de archivos CMadrid
router.get('/analyze-cmadrid', async (req, res) => {
  try {
    const cmadridPath = getCMadridPath();

    if (!fs.existsSync(cmadridPath)) {
      return res.status(404).json({ error: 'Directorio CMadrid no encontrado' });
    }

    const analysis = {
      summary: {
        totalVehicles: 0,
        totalFiles: 0,
        totalSessions: 0,
        totalMeasurements: 0
      },
      vehicles: {} as any,
      files: [] as any[],
      sessions: [] as any[]
    };

    // Leer directorios de vehículos
    const vehicleDirs = fs.readdirSync(cmadridPath).filter(item =>
      fs.statSync(path.join(cmadridPath, item)).isDirectory() && item.startsWith('doback')
    );

    analysis.summary.totalVehicles = vehicleDirs.length;

    for (const vehicleDir of vehicleDirs) {
      const vehiclePath = path.join(cmadridPath, vehicleDir);
      const vehicleId = vehicleDir.toUpperCase();

      analysis.vehicles[vehicleId] = {
        vehicleId,
        files: {
          estabilidad: 0,
          gps: 0,
          rotativo: 0
        },
        sessions: 0,
        measurements: 0
      };

      // Analizar cada tipo de archivo
      const types = ['estabilidad', 'GPS', 'ROTATIVO'];

      for (const type of types) {
        const typePath = path.join(vehiclePath, type.toLowerCase());

        if (fs.existsSync(typePath)) {
          const files = fs.readdirSync(typePath).filter(file => file.endsWith('.txt'));

          for (const file of files) {
            const filePath = path.join(typePath, file);
            const content = fs.readFileSync(filePath, 'utf8');

            let sessions: any[] = [];
            if (type === 'estabilidad') {
              sessions = parseStabilityFile(content);
            } else if (type === 'GPS') {
              sessions = parseGpsFile(content);
            } else if (type === 'ROTATIVO') {
              sessions = parseRotativoFile(content);
            }

            const fileAnalysis = {
              fileName: file,
              vehicleId,
              type: type.toLowerCase(),
              sessionsCount: sessions.length,
              measurementsCount: sessions.reduce((sum, s) => sum + s.measurements.length, 0),
              sessions: sessions.map(s => ({
                sessionNumber: s.sessionNumber,
                startTime: s.startTime,
                measurementsCount: s.measurements.length
              }))
            };

            analysis.files.push(fileAnalysis);
            analysis.vehicles[vehicleId].files[type.toLowerCase()]++;
            analysis.vehicles[vehicleId].sessions += sessions.length;
            analysis.vehicles[vehicleId].measurements += fileAnalysis.measurementsCount;

            analysis.summary.totalFiles++;
            analysis.summary.totalSessions += sessions.length;
            analysis.summary.totalMeasurements += fileAnalysis.measurementsCount;
          }
        }
      }
    }

    res.json({
      success: true,
      analysis
    });

  } catch (error) {
    logger.error('Error analizando CMadrid:', error);
    res.status(500).json({
      error: 'Error analizando archivos CMadrid',
      details: (error as Error).message
    });
  }
});

/**
 * GET /api/upload/files
 * Listar archivos subidos
 */
router.get('/files', async (req, res) => {
  try {
    const uploadsDir = path.join(__dirname, '../../uploads');

    if (!fs.existsSync(uploadsDir)) {
      return res.json({
        success: true,
        data: { files: [] }
      });
    }

    const files = fs.readdirSync(uploadsDir).map(filename => {
      const stats = fs.statSync(path.join(uploadsDir, filename));
      const typeMatch = filename.match(/^(ESTABILIDAD|GPS|ROTATIVO|CAN)_/i);

      return {
        name: filename,
        size: stats.size,
        uploadDate: stats.mtime.toISOString(),
        type: typeMatch ? typeMatch[1].toLowerCase() : 'desconocido'
      };
    });

    res.json({
      success: true,
      data: { files }
    });
  } catch (error) {
    logger.error('Error listando archivos:', error);
    res.status(500).json({
      success: false,
      error: 'Error al listar archivos',
      details: (error as Error).message
    });
  }
});

/**
 * GET /api/upload/recent-sessions
 * Obtener sesiones recientes (filtradas por organización si el usuario está autenticado)
 */
router.get('/recent-sessions', async (req, res) => {
  try {
    // ✅ Filtrar por organización si el usuario está autenticado
    const whereClause: any = {};
    
    // Si hay token de autenticación, filtrar por organización
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      try {
        const token = authHeader.split(' ')[1];
        const decoded = jwt.verify(token, config.jwt.secret) as any;
        
        if (decoded.organizationId) {
          whereClause.organizationId = decoded.organizationId;
        }
      } catch (jwtError) {
        logger.warn('Token JWT inválido en recent-sessions, devolviendo sin filtrar');
      }
    }

    const sessions = await prisma.session.findMany({
      where: whereClause,
      take: 20,
      orderBy: { createdAt: 'desc' },
      include: {
        Vehicle: {
          select: {
            name: true,
            identifier: true
          }
        }
      }
    });

    logger.info(`✅ Sesiones recientes obtenidas: ${sessions.length}`, {
      hasOrgFilter: !!whereClause.organizationId,
      organizationId: whereClause.organizationId
    });

    res.json({
      success: true,
      data: {
        sessions: sessions.map((s: any) => ({
          id: s.id,
          vehicleName: s.Vehicle?.name || s.Vehicle?.identifier || 'Desconocido',
          licensePlate: s.Vehicle?.identifier || 'N/A',
          sessionNumber: s.sessionNumber || 0,
          sessionType: s.sessionType || 'N/A',
          startTime: s.startTime,
          endTime: s.endTime,
          createdAt: s.createdAt,
          totalMeasurements: 0, // Por ahora, se podría calcular
          status: 'completed'
        }))
      }
    });
  } catch (error) {
    logger.error('Error obteniendo sesiones recientes:', error);
    // ✅ Devolver array vacío en lugar de error 500
    res.json({
      success: true,
      data: {
        sessions: []
      }
    });
  }
});

/**
 * POST /api/upload/process-all-cmadrid
 * Procesar automáticamente todos los archivos de CMadrid
 * ✅ ACTUALIZADO: Procesa en segundo plano y devuelve ID de reporte
 * ✅ Usa UnifiedFileProcessor para correlación correcta
 * ✅ Ahora correlaciona ESTABILIDAD + GPS + ROTATIVO del mismo día
 */
router.post('/process-all-cmadrid', authenticate, async (req, res) => {
  try {
    logger.info('🚀 Iniciando procesamiento automático UNIFICADO de CMadrid...');

    // ✅ NUEVO: Leer configuración del request (si viene del frontend)
    const uploadConfig = req.body.config;
    if (uploadConfig) {
      logger.info('⚙️ Usando configuración personalizada del frontend', uploadConfig);
    }

    const user = (req as any).user;
    const adminExplicitOrg =
        user?.role === 'ADMIN' && !req.orgId
            ? String(
                  (req.body as { organizationId?: string })?.organizationId ||
                      req.get('x-organization-id') ||
                      ''
              ).trim() || undefined
            : undefined;

    const resolved = resolveOrgUserForCmadridBatch(
        req,
        config.pipeline.allowSystemOrgFallback,
        adminExplicitOrg
    );
    if ('status' in resolved) {
      return res.status(resolved.status).json({
        success: false,
        error: resolved.code,
        message: resolved.message
      });
    }
    const { organizationId, userId } = resolved;
    if (config.pipeline.allowSystemOrgFallback && organizationId === '00000000-0000-0000-0000-000000000002') {
      logger.warn('⚠️ process-all-cmadrid usando org/usuario seed (PIPELINE_ALLOW_SYSTEM_ORG_FALLBACK)', {
        organizationId,
        userId
      });
    }

    // ✅ NUEVO: Crear reporte inicial con estado PROCESSING
    const { ProcessingReportService } = await import('../services/ProcessingReportService');

    // ✅ WORKAROUND: Pasar updatedAt manualmente hasta que Prisma lo maneje automáticamente
    const reportId = await prisma.processingReport.create({
      data: {
        userId,
        organizationId,
        reportType: 'AUTOMATIC_CMADRID',
        status: 'PROCESSING',
        totalFiles: 0,
        totalSessions: 0,
        totalOmitted: 0,
        startTime: new Date(),
        updatedAt: new Date(), // ✅ WORKAROUND temporal
        reportData: { files: [], summary: { totalFiles: 0, totalSessionsCreated: 0, totalSessionsOmitted: 0, totalMeasurements: 0, totalEvents: 0, totalSegments: 0, totalGeofenceEvents: 0, totalRouteDistance: 0, totalSpeedViolations: 0, totalGpsPoints: 0, totalStabilityMeasurements: 0 } }
      }
    }).then(r => r.id);

    logger.info(`📝 Reporte creado con ID: ${reportId}`);

    // ✅ Devolver respuesta inmediata con el ID del reporte
    res.json({
      success: true,
      data: {
        reportId,
        message: 'Procesamiento iniciado en segundo plano',
        status: 'PROCESSING'
      }
    });

    // ✅ PROCESAR EN SEGUNDO PLANO (sin bloquear la respuesta)
    (async () => {
      const startTime = Date.now();

      // ✅ NUEVO: Crear logger de procesamiento a archivo .txt
      const { ProcessingLogger } = await import('../services/ProcessingLogger');
      const processingLogger = new ProcessingLogger(reportId);
      processingLogger.info(`Iniciando procesamiento automático de CMadrid`);
      processingLogger.info(`Reporte ID: ${reportId}`);
      processingLogger.info(`Usuario: ${userId}`);
      processingLogger.info(`Organización: ${organizationId}`);
      processingLogger.separator();

      try {
        // ✅ Asegurar que Prisma esté conectado
        try {
          await prisma.$connect();
          logger.info('✅ Prisma conectado correctamente');
          processingLogger.success('Prisma conectado correctamente');
        } catch (err) {
          logger.warn('⚠️ Prisma ya estaba conectado');
          processingLogger.warning('Prisma ya estaba conectado');
        }

        // ✅ RUTA CORRECTA: Usa variable de entorno (Windows o Ubuntu)
        const cmadridPath = getCMadridPath();

        if (!fs.existsSync(cmadridPath)) {
          throw new Error('Directorio CMadrid no encontrado');
        }

        const vehicleResults: Map<string, any> = new Map();
        let totalArchivosLeidos = 0;
        let totalSesionesCreadas = 0;

        // Leer directorios de vehículos
        const vehicleDirs = fs.readdirSync(cmadridPath).filter(item =>
          fs.statSync(path.join(cmadridPath, item)).isDirectory() && item.toLowerCase().startsWith('doback')
        );

        logger.info(`📁 Encontrados ${vehicleDirs.length} vehículos en CMadrid`);

        for (const vehicleDir of vehicleDirs) {
          try {
            const vehiclePath = path.join(cmadridPath, vehicleDir);
            const vehicleId = vehicleDir.toUpperCase();

            logger.info(`🚗 Procesando vehículo: ${vehicleId}`);

            // Agrupar archivos por fecha para este vehículo
            const archivosPorFecha: Map<string, any> = new Map();

            // Leer archivos de cada tipo (case-insensitive)
            const typeVariants = {
              estabilidad: ['estabilidad', 'ESTABILIDAD', 'Estabilidad'],
              gps: ['gps', 'GPS', 'Gps'],
              rotativo: ['rotativo', 'ROTATIVO', 'Rotativo']
            };

            for (const [type, variants] of Object.entries(typeVariants)) {
              let typePath: string | null = null;

              // Buscar cuál variante existe
              for (const variant of variants) {
                const testPath = path.join(vehiclePath, variant);
                if (fs.existsSync(testPath)) {
                  typePath = testPath;
                  break;
                }
              }

              if (typePath) {
                const files = fs.readdirSync(typePath).filter(f => f.endsWith('.txt'));

                for (const file of files) {
                  // Extraer fecha del nombre del archivo
                  const matchFecha = file.match(/_(\d{8})\.txt$/);
                  if (!matchFecha) continue;

                  const fechaStr = matchFecha[1]; // YYYYMMDD

                  // ✅ CORRECCIÓN: Mantener formato YYYYMMDD (sin guiones)
                  // UnifiedFileProcessorV2 espera este formato
                  const fecha = fechaStr;

                  if (!archivosPorFecha.has(fecha)) {
                    archivosPorFecha.set(fecha, {
                      fecha,
                      archivos: {}
                    });
                  }

                  const grupo = archivosPorFecha.get(fecha);
                  const filePath = path.join(typePath, file);

                  grupo.archivos[type] = {
                    nombre: file,
                    buffer: fs.readFileSync(filePath)
                  };

                  totalArchivosLeidos++;
                }
              }
            }

            logger.info(`📦 Encontrados ${archivosPorFecha.size} días con datos para ${vehicleId}`);
            processingLogger.separator(`Vehículo: ${vehicleId}`);
            processingLogger.info(`Días con datos: ${archivosPorFecha.size}`);

            // Inicializar stats del vehículo
            vehicleResults.set(vehicleId, {
              vehicle: vehicleId,
              savedSessions: 0,
              skippedSessions: 0,
              filesProcessed: 0,
              sessionDetails: [], // ✅ Detalles por sesión (ÚNICO dato enviado)
              errors: []
            });

            const vehicleStats = vehicleResults.get(vehicleId);

            // Procesar cada día usando UnifiedFileProcessor
            for (const [fecha, grupo] of archivosPorFecha.entries()) {
              logger.info(`📅 Procesando fecha: ${fecha}`);
              processingLogger.separator(`Procesando ${vehicleId} - Fecha ${fecha}`);

              // ✅ DEBUG: Ver qué archivos están en el grupo
              logger.info(`   🔍 DEBUG Grupo: EST=${!!grupo.archivos.estabilidad}, GPS=${!!grupo.archivos.gps}, ROT=${!!grupo.archivos.rotativo}`);
              processingLogger.info(`Archivos disponibles: ESTABILIDAD=${!!grupo.archivos.estabilidad}, GPS=${!!grupo.archivos.gps}, ROTATIVO=${!!grupo.archivos.rotativo}`);

              if (grupo.archivos.estabilidad) {
                logger.info(`   → ESTABILIDAD: ${grupo.archivos.estabilidad.nombre}`);
                processingLogger.info(`  - ESTABILIDAD: ${grupo.archivos.estabilidad.nombre}`);
              }
              if (grupo.archivos.gps) {
                logger.info(`   → GPS: ${grupo.archivos.gps.nombre}`);
                processingLogger.info(`  - GPS: ${grupo.archivos.gps.nombre}`);
              }
              if (grupo.archivos.rotativo) {
                logger.info(`   → ROTATIVO: ${grupo.archivos.rotativo.nombre}`);
                processingLogger.info(`  - ROTATIVO: ${grupo.archivos.rotativo.nombre}`);
              }

              try {
                // Preparar archivos para UnifiedFileProcessor
                const archivosArray: Array<{ nombre: string; buffer: Buffer }> = [];

                if (grupo.archivos.estabilidad) {
                  archivosArray.push({
                    nombre: grupo.archivos.estabilidad.nombre,
                    buffer: grupo.archivos.estabilidad.buffer
                  });
                }

                if (grupo.archivos.gps) {
                  archivosArray.push({
                    nombre: grupo.archivos.gps.nombre,
                    buffer: grupo.archivos.gps.buffer
                  });
                }

                if (grupo.archivos.rotativo) {
                  archivosArray.push({
                    nombre: grupo.archivos.rotativo.nombre,
                    buffer: grupo.archivos.rotativo.buffer
                  });
                }

                // ✅ Procesar con UnifiedFileProcessorV2 (correlación correcta con reglas estructuradas)
                const resultado = await unifiedFileProcessorV2.procesarArchivos(
                  archivosArray,
                  organizationId,
                  userId,
                  uploadConfig // ✅ NUEVO: Pasar configuración personalizada
                );

                // Contar sesiones
                totalSesionesCreadas += resultado.sesionesCreadas;
                vehicleStats.savedSessions += resultado.sesionesCreadas;
                vehicleStats.filesProcessed += archivosArray.length;
                vehicleStats.sessionDetails = vehicleStats.sessionDetails || [];

                // ✅ Agregar detalles de sesiones con nombres de archivos (SIMPLIFICADO)
                if (resultado.sessionDetails && resultado.sessionDetails.length > 0) {
                  vehicleStats.sessionDetails.push(...resultado.sessionDetails);
                }

                // ✅ NO agregamos archivos individuales (demasiado pesado para JSON)
                // Solo mantenemos sessionDetails que es lo que el frontend necesita

                logger.info(`✅ ${fecha}: ${resultado.sesionesCreadas} sesiones creadas (correlacionadas)`);
                processingLogger.success(`${fecha}: ${resultado.sesionesCreadas} sesiones creadas`);
                processingLogger.info(`  - Problemas: ${resultado.problemas.length}`);
                processingLogger.info(`  - Warnings: ${resultado.warnings.length}`);

              } catch (error: any) {
                logger.error(`❌ Error procesando fecha ${fecha}:`, error);
                processingLogger.error(`Error procesando fecha ${fecha}`, error);
                vehicleStats.errors.push(`Error en fecha ${fecha}: ${error.message}`);
              }
            }
          } catch (vehicleError: any) {
            logger.error(`❌ Error procesando vehículo ${vehicleDir}:`, vehicleError);
            if (!vehicleResults.has(vehicleDir)) {
              vehicleResults.set(vehicleDir, {
                vehicleId: vehicleDir.toUpperCase(),
                filesProcessed: 0,
                sessionsCreated: 0,
                errors: [`Error general del vehículo: ${vehicleError.message}`],
                sessionDetails: []
              });
            }
          }
        }

        const resultsArray = Array.from(vehicleResults.values());

        // ✅ NUEVO: Recopilar todos los sessionIds para post-procesamiento
        const allSessionIds: string[] = [];
        for (const vehicleResult of resultsArray) {
          if (vehicleResult.sessionDetails) {
            for (const sessionDetail of vehicleResult.sessionDetails) {
              if (sessionDetail.sessionId) {
                allSessionIds.push(sessionDetail.sessionId);
              }
            }
          }
        }

        // ✅ NUEVO: Ejecutar post-procesamiento automático (generar eventos y segmentos)
        if (allSessionIds.length > 0) {
          logger.info(`🔄 Iniciando post-procesamiento para ${allSessionIds.length} sesiones...`);

          try {
            const { UploadPostProcessor } = await import('../services/upload/UploadPostProcessor');
            const postProcessResult = await UploadPostProcessor.process(allSessionIds);
            try {
              const { processSessionsWithAdvancedViolations } = await import('../services/SpeedViolationPostProcessor');
              await processSessionsWithAdvancedViolations(allSessionIds);
            } catch (violErr: any) {
              logger.warn('Violaciones motor avanzado omitidas:', violErr?.message);
            }

            logger.info('✅ Post-procesamiento completado', {
              eventsGenerated: postProcessResult.eventsGenerated,
              segmentsGenerated: postProcessResult.segmentsGenerated,
              duration: postProcessResult.duration
            });

            // ✅ Agregar eventos a sessionDetails de cada vehículo
            if (postProcessResult.sessionDetails) {
              const eventsBySession = new Map(
                postProcessResult.sessionDetails.map(s => [s.sessionId, s])
              );

              logger.info(`📋 Post-procesamiento completó con detalles de eventos`, {
                totalSessions: postProcessResult.sessionDetails.length,
                totalEvents: postProcessResult.eventsGenerated,
                firstSessionExample: postProcessResult.sessionDetails[0]
              });

              for (const vehicleResult of resultsArray) {
                if (vehicleResult.sessionDetails) {
                  vehicleResult.sessionDetails = vehicleResult.sessionDetails.map((session: any) => {
                    const eventData = eventsBySession.get(session.sessionId);
                    return {
                      ...session,
                      eventsGenerated: eventData?.eventsGenerated || 0,
                      segmentsGenerated: eventData?.segmentsGenerated || 0,
                      events: eventData?.events || []
                    };
                  });
                }
              }

              logger.info(`📊 Eventos agregados a sessionDetails`, {
                vehiclesWithData: resultsArray.filter(v => v.sessionDetails?.some((s: any) => s.eventsGenerated > 0)).length
              });
            }
          } catch (error: any) {
            logger.error('❌ Error en post-procesamiento:', error);
            // Continuar sin fallar
          }
        }

        // Invalidar cache de KPIs
        if (totalSesionesCreadas > 0) {
          kpiCacheService.invalidate(organizationId);
          logger.info('✅ Cache de KPIs invalidado');
        }

        const duration = Math.floor((Date.now() - startTime) / 1000);
        const durationMinutes = (duration / 60).toFixed(2);
        logger.info(`✅ Procesamiento completado: ${totalArchivosLeidos} archivos, ${totalSesionesCreadas} sesiones creadas en ${duration}s`);

        // ✅ NUEVO: Logging final a archivo .txt
        processingLogger.separator('RESUMEN DE PROCESAMIENTO');
        processingLogger.info(`Archivos procesados: ${totalArchivosLeidos}`);
        processingLogger.info(`Sesiones creadas: ${totalSesionesCreadas}`);
        processingLogger.info(`Duración: ${durationMinutes} minutos (${duration}s)`);

        const finalStats = {
          'Archivos totales': totalArchivosLeidos,
          'Sesiones creadas': totalSesionesCreadas,
          'Duración (segundos)': duration,
          'Duración (minutos)': durationMinutes,
          'Errores': 0 // TODO: Contar errores reales
        };
        processingLogger.stats('ESTADÍSTICAS FINALES', finalStats);
        processingLogger.finalize({
          totalFiles: totalArchivosLeidos,
          totalSessions: totalSesionesCreadas,
          totalOmitted: 0,
          errors: 0,
          warnings: 0
        });
        logger.info(`📝 Log completo guardado en: ${processingLogger.getLogPath()}`);

        // ✅ Preparar datos del reporte final
        const reportData = {
          files: resultsArray.map((v: any) => ({
            fileName: v.vehicle,
            vehicleName: v.vehicle,
            vehicleId: v.vehicle,
            date: new Date().toISOString().split('T')[0],
            sessionsCreated: v.savedSessions || 0,
            sessionsOmitted: v.skippedSessions || 0,
            sessionDetails: (v.sessionDetails || []).map((s: any) => ({
              sessionNumber: s.sessionNumber || 0,
              sessionId: s.sessionId,
              startTime: s.startTime || '',
              endTime: s.endTime || '',
              measurements: s.measurements || 0,
              status: s.status || 'saved',
              reason: s.reason || '',
              eventsGenerated: s.eventsGenerated || 0,
              segmentsGenerated: s.segmentsGenerated || 0,
              events: s.events || []
            }))
          })),
          summary: {
            totalFiles: totalArchivosLeidos,
            totalSessionsCreated: totalSesionesCreadas,
            totalSessionsOmitted: 0,
            totalMeasurements: resultsArray.reduce((sum: number, v: any) => sum + (v.sessionDetails?.reduce((s: number, d: any) => s + (d.measurements || 0), 0) || 0), 0),
            totalEvents: resultsArray.reduce((sum: number, v: any) => sum + (v.sessionDetails?.reduce((s: number, d: any) => s + (d.eventsGenerated || 0), 0) || 0), 0),
            totalSegments: resultsArray.reduce((sum: number, v: any) => sum + (v.sessionDetails?.reduce((s: number, d: any) => s + (d.segmentsGenerated || 0), 0) || 0), 0),
            totalGeofenceEvents: 0,
            totalRouteDistance: 0,
            totalSpeedViolations: 0,
            totalGpsPoints: 0,
            totalStabilityMeasurements: 0
          }
        };

        // ✅ Actualizar reporte con datos completos (WORKAROUND: updatedAt manual)
        await prisma.processingReport.update({
          where: { id: reportId },
          data: {
            status: 'COMPLETED',
            totalFiles: totalArchivosLeidos,
            totalSessions: totalSesionesCreadas,
            totalOmitted: 0,
            endTime: new Date(),
            duration,
            reportData: reportData as any,
            updatedAt: new Date() // ✅ WORKAROUND temporal
          }
        });

        logger.info(`✅ Reporte ${reportId} actualizado con estado COMPLETED`);

      } catch (error: any) {
        logger.error('❌ Error en procesamiento en segundo plano:', error);

        // Actualizar reporte con estado FAILED (WORKAROUND: updatedAt manual)
        try {
          await prisma.processingReport.update({
            where: { id: reportId },
            data: {
              status: 'FAILED',
              errorMessage: error.message,
              endTime: new Date(),
              duration: Math.floor((Date.now() - startTime) / 1000),
              updatedAt: new Date() // ✅ WORKAROUND temporal
            }
          });
        } catch (updateError) {
          logger.error('❌ Error actualizando reporte con estado FAILED:', updateError);
        }
      }
    })(); // ✅ Ejecutar función async en segundo plano

  } catch (error) {
    logger.error('❌ Error iniciando procesamiento automático:', error);
    res.status(500).json({
      success: false,
      error: 'Error iniciando procesamiento automático',
      details: (error as Error).message
    });
  }
});

/**
 * 🔄 ENDPOINT: Regenerar eventos de todas las sesiones de la organización activa (req.orgId)
 * Útil tras actualizar la lógica de detección. No afecta otras organizaciones.
 */
const regenerateHandler: RequestHandler = async (req: ExpressRequest, res: ExpressResponse, _next: NextFunction): Promise<void> => {
  try {
    const organizationId = (req as ExpressRequest & { orgId?: string }).orgId;
    if (!organizationId) {
      res.status(403).json({ success: false, error: 'Organización requerida' });
      return;
    }

    logger.info('🔄 Iniciando regeneración de eventos por organización...', { organizationId });

    const deleteResult = await prisma.$executeRaw`
      DELETE FROM stability_events se
      USING "Session" s
      WHERE se.session_id = s.id AND s."organizationId" = ${organizationId}
    `;
    logger.info(`🗑️ Eventos eliminados (solo org): ${deleteResult}`, { organizationId });

    const sessions = await prisma.session.findMany({
      where: { organizationId },
      select: { id: true },
      orderBy: { startTime: 'desc' }
    });

    logger.info(`📋 Regenerando eventos para ${sessions.length} sesiones...`);

    const { UploadPostProcessor } = await import('../services/upload/UploadPostProcessor');
    const sessionIds = sessions.map(s => s.id);

    const processor = UploadPostProcessor as { process: (ids: string[]) => Promise<{ eventsGenerated: number; segmentsGenerated: number; duration: number; errors: unknown[] }> };
    const result = await processor.process(sessionIds);

    logger.info('✅ Regeneración completada', {
      totalSessions: sessions.length,
      eventsGenerated: result.eventsGenerated,
      segmentsGenerated: result.segmentsGenerated,
      duration: result.duration,
      errors: result.errors.length
    });

    res.json({
      success: true,
      data: {
        totalSessions: sessions.length,
        eventsGenerated: result.eventsGenerated,
        segmentsGenerated: result.segmentsGenerated,
        duration: result.duration,
        errors: result.errors
      }
    });

  } catch (error: unknown) {
    logger.error('❌ Error regenerando eventos:', error);
    const errMsg = error instanceof Error ? error.message : String(error);
    (res as express.Response).status(500).json({
      success: false,
      error: 'Error regenerando eventos',
      details: errMsg
    });
  }
};
router.post('/regenerate-all-events', regenerateHandler);

export default router;