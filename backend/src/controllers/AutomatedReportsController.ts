import { Request, Response } from 'express';
import { AuthRequest } from '../types/auth';
import { logger } from '../utils/logger';
import { prisma } from '../lib/prisma';
import { AutomatedReportsService } from '../services/AutomatedReportsService';
import { reportScheduler, ScheduledTask } from '../services/ReportScheduler';

export class AutomatedReportsController {
  private automatedReportsService: AutomatedReportsService;

  constructor() {
    this.automatedReportsService = new AutomatedReportsService();
  }

  /**
   * GET /api/automated-reports/config
   * Obtener configuraci?n de reportes automatizados para una organizaci?n
   */
  async getConfig(req: AuthRequest, res: Response): Promise<void> {
    try {
      const orgId = req.orgId;
      if (!orgId) {
        logger.error('getConfig: ID de organizaci?n no proporcionado');
        res.status(400).json({ error: 'ID de organizaci?n requerido' });
        return;
      }

      logger.info('Buscando configuraci?n para organizaci?n', {
        orgId,
        userId: req.user?.id,
        tokenOrgId: req.orgId,
        reqOrgId: req.orgId
      });

      // Verificar si existe algún registro en organizationConfig para debug
      const allConfigs = await prisma.organizationConfig.findMany({
        select: {
          organizationId: true,
          automatedReportsEnabled: true,
          automatedReportsFrequency: true,
          automatedReportsRecipients: true,
          updatedAt: true
        },
        take: 10
      });

      logger.info('Todas las configuraciones existentes', {
        total: allConfigs.length,
        configs: allConfigs.map(c => ({
          orgId: c.organizationId,
          enabled: c.automatedReportsEnabled,
          frequency: c.automatedReportsFrequency,
          recipientsCount: c.automatedReportsRecipients?.length || 0,
          updatedAt: c.updatedAt
        }))
      });

      const config = await prisma.organizationConfig.findUnique({
        where: { organizationId: orgId },
        select: {
          organizationId: true,
          automatedReportsEnabled: true,
          automatedReportsFrequency: true,
          automatedReportsRecipients: true,
          automatedReportsLastSent: true,
          updatedAt: true,
          createdAt: true
        }
      });

      logger.info('Resultado de b?squeda de configuraci?n', {
        orgId,
        configFound: !!config,
        configData: config ? {
          enabled: config.automatedReportsEnabled,
          frequency: config.automatedReportsFrequency,
          recipientsCount: config.automatedReportsRecipients?.length || 0,
          updatedAt: config.updatedAt,
          createdAt: config.createdAt
        } : null
      });

      // Si no existe configuraci?n, devolver valores por defecto
      const defaultConfig = {
        organizationId: orgId,
        automatedReportsEnabled: false,
        automatedReportsFrequency: null,
        automatedReportsRecipients: [],
        automatedReportsLastSent: null
      };

      const finalConfig = config || defaultConfig;

      logger.info('Configuraci?n final enviada al frontend', {
        orgId,
        usingDefault: !config,
        data: finalConfig
      });

      res.json({
        success: true,
        data: finalConfig
      });

    } catch (error) {
      logger.error('Error obteniendo configuraci?n de reportes automatizados', {
        error: error.message || error,
        stack: error.stack,
        orgId: req.orgId
      });
      res.status(500).json({ error: 'Error interno del servidor' });
    }
  }

  /**
   * PUT /api/automated-reports/config
   * Actualizar configuraci?n de reportes automatizados
   */
  async updateConfig(req: AuthRequest, res: Response): Promise<void> {
    try {
      const orgId = req.orgId;
      if (!orgId) {
        res.status(400).json({ error: 'ID de organizaci?n requerido' });
        return;
      }

      const {
        enabled,
        frequency,
        recipients
      } = req.body;

      // Validaciones
      if (typeof enabled !== 'boolean') {
        res.status(400).json({ error: 'El campo enabled debe ser un booleano' });
        return;
      }

      if (enabled) {
        if (!frequency || !['weekly', 'monthly'].includes(frequency)) {
          res.status(400).json({ error: 'Frecuencia debe ser "weekly" o "monthly"' });
          return;
        }

        if (!Array.isArray(recipients) || recipients.length === 0) {
          res.status(400).json({ error: 'Debe proporcionar al menos un destinatario' });
          return;
        }

        // Validar emails
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        for (const email of recipients) {
          if (!emailRegex.test(email)) {
            res.status(400).json({ error: `Email inv?lido: ${email}` });
            return;
          }
        }
      }

      // Verificar si ya existe una configuraci?n
      const existingConfig = await prisma.organizationConfig.findUnique({
        where: { organizationId: orgId }
      });

      logger.info('Verificando configuraci?n existente', {
        orgId,
        exists: !!existingConfig,
        existingData: existingConfig ? {
          enabled: existingConfig.automatedReportsEnabled,
          frequency: existingConfig.automatedReportsFrequency,
          recipients: existingConfig.automatedReportsRecipients?.length || 0,
          updatedAt: existingConfig.updatedAt
        } : null,
        userId: req.user?.id,
        tokenOrgId: req.orgId
      });

      // Actualizar configuraci?n
      logger.info('Intentando upsert configuraci?n', {
        orgId,
        enabled,
        frequency,
        recipientsCount: recipients?.length || 0,
        existingConfig: existingConfig ? 'EXISTS' : 'NOT_EXISTS'
      });

      const config = await prisma.organizationConfig.upsert({
        where: { organizationId: orgId },
        update: {
          automatedReportsEnabled: enabled,
          automatedReportsFrequency: enabled ? frequency : null,
          automatedReportsRecipients: enabled ? recipients : [],
          updatedAt: new Date()
        },
        create: {
          Organization: { connect: { id: orgId } },
          automatedReportsEnabled: enabled,
          automatedReportsFrequency: enabled ? frequency : null,
          automatedReportsRecipients: enabled ? recipients : [],
          reportSchedule: 'MONTHLY',
          notificationSettings: {},
          stabilityThresholds: {},
          telemetryThresholds: {},
          updatedAt: new Date()
        }
      });

      // Verificar que se guard? correctamente con m?ltiples intentos
      let verifyConfig: {
        id: string;
        organizationId: string;
        automatedReportsEnabled: boolean;
        automatedReportsFrequency: string | null;
        automatedReportsRecipients: string[];
        updatedAt: Date;
      } | null = null;
      for (let attempt = 1; attempt <= 3; attempt++) {
        try {
          verifyConfig = await prisma.organizationConfig.findUnique({
            where: { organizationId: orgId },
            select: {
              id: true,
              organizationId: true,
              automatedReportsEnabled: true,
              automatedReportsFrequency: true,
              automatedReportsRecipients: true,
              updatedAt: true
            }
          });

          if (verifyConfig) break;

          logger.warn(`Intento ${attempt}: Configuraci?n no encontrada despu?s del upsert, esperando...`);
          await new Promise(resolve => setTimeout(resolve, 500)); // Esperar 500ms
        } catch (verifyError) {
          logger.error(`Error en verificaci?n intento ${attempt}`, { verifyError });
        }
      }

      logger.info('Configuraci?n de reportes automatizados actualizada y verificada', {
        orgId,
        enabled,
        frequency,
        recipientCount: recipients?.length || 0,
        operation: existingConfig ? 'UPDATE' : 'CREATE',
        configId: config.id,
        verified: !!verifyConfig,
        verificationAttempts: verifyConfig ? 1 : 3,
        verifiedData: verifyConfig ? {
          enabled: verifyConfig.automatedReportsEnabled,
          frequency: verifyConfig.automatedReportsFrequency,
          recipients: verifyConfig.automatedReportsRecipients?.length || 0,
          updatedAt: verifyConfig.updatedAt
        } : null
      });

      if (!verifyConfig) {
        logger.error('ERROR: Configuraci?n no se guard? correctamente', { orgId });
        res.status(500).json({ error: 'Error guardando configuraci?n' });
        return;
      }

      res.json({
        success: true,
        data: config,
        message: 'Configuraci?n actualizada exitosamente'
      });

    } catch (error) {
      logger.error('Error actualizando configuraci?n de reportes automatizados', { error, orgId: req.orgId });
      res.status(500).json({ error: 'Error interno del servidor' });
    }
  }

  /**
   * POST /api/automated-reports/test
   * Enviar un reporte de prueba al usuario actual
   */
  async sendTestReport(req: AuthRequest, res: Response): Promise<void> {
    try {
      const orgId = req.orgId;
      const userEmail = req.user?.email;

      if (!orgId) {
        res.status(400).json({ error: 'ID de organizaci?n requerido' });
        return;
      }

      if (!userEmail) {
        res.status(400).json({ error: 'Email del usuario no disponible' });
        return;
      }

      logger.info('Enviando reporte de prueba', { orgId, userEmail });

      // Generar reporte semanal de prueba
      const reportData = await this.automatedReportsService.generateWeeklyReport(orgId);

      // Enviar solo al usuario actual
      await this.automatedReportsService.sendReportByEmail(reportData, [userEmail]);

      res.json({
        success: true,
        data: {
          message: 'Reporte de prueba enviado exitosamente',
          recipient: userEmail
        }
      });

    } catch (error) {
      logger.error('Error enviando reporte de prueba', { error, orgId: req.orgId });
      res.status(500).json({ error: 'Error enviando reporte de prueba' });
    }
  }

  /**
   * GET /api/automated-reports/scheduler/status
   * Obtener estado del programador de tareas
   */
  async getSchedulerStatus(req: Request, res: Response): Promise<void> {
    try {
      const tasks = reportScheduler.getTasksStatus();

      res.json({
        success: true,
        data: {
          tasks,
          serverTime: new Date().toISOString()
        }
      });

    } catch (error) {
      logger.error('Error obteniendo estado del scheduler', { error });
      res.status(500).json({ error: 'Error interno del servidor' });
    }
  }

  /**
   * POST /api/automated-reports/scheduler/:taskId/execute
   * Ejecutar una tarea manualmente (solo para administradores)
   */
  async executeTaskManually(req: AuthRequest, res: Response): Promise<void> {
    try {
      const { taskId } = req.params;
      const isAdmin = req.user?.role === 'ADMIN';

      if (!isAdmin) {
        res.status(403).json({ error: 'Solo administradores pueden ejecutar tareas manualmente' });
        return;
      }

      logger.info('Ejecutando tarea manualmente', { taskId, userId: req.user?.id });

      await reportScheduler.executeTaskManually(taskId);

      res.json({
        success: true,
        message: `Tarea ${taskId} ejecutada manualmente`
      });

    } catch (error) {
      logger.error('Error ejecutando tarea manualmente', {
        error,
        taskId: req.params.taskId,
        userId: req.user?.id
      });

      const errorMessage = error instanceof Error ? error.message : 'Error desconocido';
      res.status(500).json({ error: errorMessage });
    }
  }

  /**
   * PUT /api/automated-reports/scheduler/:taskId
   * Actualizar configuraci?n de una tarea programada (solo administradores)
   */
  async updateTask(req: AuthRequest, res: Response): Promise<void> {
    try {
      const { taskId } = req.params;
      const { enabled, cronExpression } = req.body;
      const isAdmin = req.user?.role === 'ADMIN';

      if (!isAdmin) {
        res.status(403).json({ error: 'Solo administradores pueden modificar tareas programadas' });
        return;
      }

      logger.info('Actualizando tarea programada', {
        taskId,
        enabled,
        cronExpression,
        userId: req.user?.id
      });

      await reportScheduler.updateTask(taskId, { enabled, cronExpression });

      res.json({
        success: true,
        message: `Tarea ${taskId} actualizada exitosamente`
      });

    } catch (error) {
      logger.error('Error actualizando tarea programada', {
        error,
        taskId: req.params.taskId,
        userId: req.user?.id
      });

      const errorMessage = error instanceof Error ? error.message : 'Error desconocido';
      res.status(500).json({ error: errorMessage });
    }
  }

  /**
   * POST /api/automated-reports/generate/:type
   * Generar un reporte manualmente (weekly/monthly)
   */
  async generateManualReport(req: AuthRequest, res: Response): Promise<void> {
    try {
      const { type } = req.params;
      const orgId = req.orgId;

      if (!orgId) {
        res.status(400).json({ error: 'ID de organizaci?n requerido' });
        return;
      }

      if (!['weekly', 'monthly'].includes(type)) {
        res.status(400).json({ error: 'Tipo debe ser "weekly" o "monthly"' });
        return;
      }

      logger.info('Generando reporte manual', { type, orgId, userId: req.user?.id });

      let reportData;
      if (type === 'weekly') {
        reportData = await this.automatedReportsService.generateWeeklyReport(orgId);
      } else {
        reportData = await this.automatedReportsService.generateMonthlyReport(orgId);
      }

      res.json({
        success: true,
        data: reportData,
        message: `Reporte ${type} generado exitosamente`
      });

    } catch (error) {
      logger.error('Error generando reporte manual', {
        error,
        type: req.params.type,
        orgId: req.orgId
      });

      res.status(500).json({ error: 'Error generando reporte' });
    }
  }

  /**
   * GET /api/automated-reports/templates
   * Obtener plantillas automáticas personalizadas
   */
  async getAutoTemplates(req: Request, res: Response): Promise<void> {
    try {
      const orgId = req.orgId;
      if (!orgId) {
        res.status(400).json({ error: 'ID de organización requerido' });
        return;
      }

      // Por ahora retornamos plantillas mock, pero en el futuro esto vendría de la BD
      const templates = [
        {
          id: 'weekly-executive',
          name: 'Reporte Semanal Ejecutivo',
          description: 'Envío semanal de KPIs principales y alertas críticas',
          reportTemplates: ['estados-tiempos-kpis', 'puntos-negros-eventos'],
          frequency: 'weekly',
          recipients: ['admin@empresa.com'],
          enabled: true,
          createdAt: new Date().toISOString()
        },
        {
          id: 'monthly-fleet',
          name: 'Análisis Mensual de Flota',
          description: 'Reporte mensual completo con análisis de velocidad y rutas',
          reportTemplates: ['analisis-velocidad', 'sesiones-recorridos'],
          frequency: 'monthly',
          recipients: ['operaciones@empresa.com'],
          enabled: false,
          createdAt: new Date().toISOString()
        }
      ];

      res.json({
        success: true,
        data: templates
      });

    } catch (error) {
      logger.error('Error obteniendo plantillas automáticas', { error, orgId: req.orgId });
      res.status(500).json({ error: 'Error interno del servidor' });
    }
  }

  /**
   * POST /api/automated-reports/templates
   * Crear plantilla automática personalizada
   */
  async createAutoTemplate(req: Request, res: Response): Promise<void> {
    try {
      const orgId = req.orgId;
      if (!orgId) {
        res.status(400).json({ error: 'ID de organización requerido' });
        return;
      }

      const { name, description, reportTemplates, frequency, recipients, enabled } = req.body;

      // Validaciones básicas
      if (!name || !reportTemplates || !frequency || !recipients) {
        res.status(400).json({ error: 'Faltan campos requeridos' });
        return;
      }

      // Aquí iría la lógica para guardar en BD
      const newTemplate = {
        id: `template_${Date.now()}`,
        name,
        description,
        reportTemplates,
        frequency,
        recipients,
        enabled: enabled || false,
        createdAt: new Date().toISOString(),
        organizationId: orgId
      };

      logger.info('Plantilla automática creada', { templateId: newTemplate.id, orgId });

      res.json({
        success: true,
        data: newTemplate,
        message: 'Plantilla automática creada exitosamente'
      });

    } catch (error) {
      logger.error('Error creando plantilla automática', { error, orgId: req.orgId });
      res.status(500).json({ error: 'Error interno del servidor' });
    }
  }

  /**
   * POST /api/automated-reports/test-auto
   * Probar envío automático (solo administradores)
   */
  async sendTestAutoReport(req: AuthRequest, res: Response): Promise<void> {
    try {
      const orgId = req.orgId;
      if (!orgId) {
        res.status(400).json({ error: 'ID de organizaci?n requerido' });
        return;
      }

      // Obtener configuración actual
      const config = await prisma.organizationConfig.findUnique({
        where: { organizationId: orgId },
        select: {
          automatedReportsEnabled: true,
          automatedReportsFrequency: true,
          automatedReportsRecipients: true,
          automatedReportsLastSent: true
        }
      });

      if (!config) {
        res.status(404).json({ error: 'Configuraci?n no encontrada' });
        return;
      }

      if (!config.automatedReportsEnabled) {
        res.status(400).json({ error: 'Reportes automatizados no est?n habilitados' });
        return;
      }

      if (!config.automatedReportsRecipients || config.automatedReportsRecipients.length === 0) {
        res.status(400).json({ error: 'No hay destinatarios configurados' });
        return;
      }

      logger.info('Enviando reporte de prueba automatico', {
        orgId,
        frequency: config.automatedReportsFrequency,
        userId: req.user?.id,
        tokenOrgId: req.orgId,
        reqOrgId: req.orgId
      });

      // Generar reporte según frecuencia
      let reportData;
      if (config.automatedReportsFrequency === 'weekly') {
        reportData = await this.automatedReportsService.generateWeeklyReport(orgId);
      } else if (config.automatedReportsFrequency === 'monthly') {
        reportData = await this.automatedReportsService.generateMonthlyReport(orgId);
      } else {
        res.status(400).json({ error: 'Frecuencia no soportada' });
        return;
      }

      // Enviar por email
      await this.automatedReportsService.sendReportByEmail(reportData, config.automatedReportsRecipients);

      // Actualizar timestamp del último envío
      await prisma.organizationConfig.update({
        where: { organizationId: orgId },
        data: {
          automatedReportsLastSent: new Date()
        }
      });

      res.json({
        success: true,
        data: {
          message: `Reporte ${config.automatedReportsFrequency} enviado exitosamente`,
          recipients: config.automatedReportsRecipients,
          lastSent: new Date()
        }
      });

    } catch (error) {
      logger.error('Error enviando reporte de prueba automatico', { error, orgId: req.orgId });
      res.status(500).json({ error: 'Error enviando reporte de prueba automatico' });
    }
  }
}