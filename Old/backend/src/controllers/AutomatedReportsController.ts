import { Request, Response } from 'express';
import { AuthRequest } from '../types/auth';
import { logger } from '../utils/logger';
import { AutomatedReportsService } from '../services/AutomatedReportsService';
import { reportScheduler } from '../services/ReportScheduler';

export class AutomatedReportsController {
  private automatedReportsService: AutomatedReportsService;

  constructor() {
    this.automatedReportsService = new AutomatedReportsService();
  }

  /**
   * GET /api/automated-reports/config
   * Obtener configuración de reportes automatizados para una organización
   */
  async getConfig(req: AuthRequest, res: Response): Promise<void> {
    try {
      const orgId = req.orgId;
      if (!orgId) {
        logger.error('getConfig: ID de organización no proporcionado');
        res.status(400).json({ error: 'ID de organización requerido' });
        return;
      }

      logger.info('Buscando configuración para organización', {
        orgId,
        userId: req.user?.id,
      });

      const { config, allConfigsDebug } = await this.automatedReportsService.getReportConfig(orgId);

      logger.info('Todas las configuraciones existentes', {
        total: allConfigsDebug.length,
        configs: allConfigsDebug,
      });

      const defaultConfig = {
        organizationId: orgId,
        automatedReportsEnabled: false,
        automatedReportsFrequency: null,
        automatedReportsRecipients: [],
        automatedReportsLastSent: null,
      };

      const finalConfig = config
        ? {
            organizationId: config.organizationId,
            automatedReportsEnabled: config.enabled,
            automatedReportsFrequency: config.frequency,
            automatedReportsRecipients: config.recipients,
            automatedReportsLastSent: config.lastSent ?? null,
          }
        : defaultConfig;

      logger.info('Configuración final enviada al frontend', {
        orgId,
        usingDefault: !config,
        data: finalConfig,
      });

      res.json({
        success: true,
        data: finalConfig,
      });

    } catch (error) {
      logger.error('Error obteniendo configuración de reportes automatizados', {
        error: (error as Error).message || error,
        stack: (error as Error).stack,
        orgId: req.orgId,
      });
      res.status(500).json({ error: 'Error interno del servidor' });
    }
  }

  /**
   * PUT /api/automated-reports/config
   * Actualizar configuración de reportes automatizados
   */
  async updateConfig(req: AuthRequest, res: Response): Promise<void> {
    try {
      const orgId = req.orgId;
      if (!orgId) {
        res.status(400).json({ error: 'ID de organización requerido' });
        return;
      }

      const { enabled, frequency, recipients } = req.body;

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

        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        for (const email of recipients) {
          if (!emailRegex.test(email)) {
            res.status(400).json({ error: `Email inválido: ${email}` });
            return;
          }
        }
      }

      const { saved, verified, wasExisting } = await this.automatedReportsService.saveReportConfig(orgId, {
        enabled,
        frequency,
        recipients,
      });

      logger.info('Configuración de reportes automatizados actualizada y verificada', {
        orgId,
        enabled,
        frequency,
        recipientCount: recipients?.length || 0,
        operation: wasExisting ? 'UPDATE' : 'CREATE',
        verified: !!verified,
      });

      if (!verified) {
        logger.error('ERROR: Configuración no se guardó correctamente', { orgId });
        res.status(500).json({ error: 'Error guardando configuración' });
        return;
      }

      res.json({
        success: true,
        data: saved,
        message: 'Configuración actualizada exitosamente',
      });

    } catch (error) {
      logger.error('Error actualizando configuración de reportes automatizados', { error, orgId: req.orgId });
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
        res.status(400).json({ error: 'ID de organización requerido' });
        return;
      }

      if (!userEmail) {
        res.status(400).json({ error: 'Email del usuario no disponible' });
        return;
      }

      logger.info('Enviando reporte de prueba', { orgId, userEmail });

      const reportData = await this.automatedReportsService.generateWeeklyReport(orgId);
      await this.automatedReportsService.sendReportByEmail(reportData, [userEmail]);

      res.json({
        success: true,
        data: {
          message: 'Reporte de prueba enviado exitosamente',
          recipient: userEmail,
        },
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
          serverTime: new Date().toISOString(),
        },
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
        message: `Tarea ${taskId} ejecutada manualmente`,
      });

    } catch (error) {
      logger.error('Error ejecutando tarea manualmente', {
        error,
        taskId: req.params.taskId,
        userId: req.user?.id,
      });

      const errorMessage = error instanceof Error ? error.message : 'Error desconocido';
      res.status(500).json({ error: errorMessage });
    }
  }

  /**
   * PUT /api/automated-reports/scheduler/:taskId
   * Actualizar configuración de una tarea programada (solo administradores)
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
        userId: req.user?.id,
      });

      await reportScheduler.updateTask(taskId, { enabled, cronExpression });

      res.json({
        success: true,
        message: `Tarea ${taskId} actualizada exitosamente`,
      });

    } catch (error) {
      logger.error('Error actualizando tarea programada', {
        error,
        taskId: req.params.taskId,
        userId: req.user?.id,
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
        res.status(400).json({ error: 'ID de organización requerido' });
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
        message: `Reporte ${type} generado exitosamente`,
      });

    } catch (error) {
      logger.error('Error generando reporte manual', {
        error,
        type: req.params.type,
        orgId: req.orgId,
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
          createdAt: new Date().toISOString(),
        },
        {
          id: 'monthly-fleet',
          name: 'Análisis Mensual de Flota',
          description: 'Reporte mensual completo con análisis de velocidad y rutas',
          reportTemplates: ['analisis-velocidad', 'sesiones-recorridos'],
          frequency: 'monthly',
          recipients: ['operaciones@empresa.com'],
          enabled: false,
          createdAt: new Date().toISOString(),
        },
      ];

      res.json({
        success: true,
        data: templates,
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
        organizationId: orgId,
      };

      logger.info('Plantilla automática creada', { templateId: newTemplate.id, orgId });

      res.json({
        success: true,
        data: newTemplate,
        message: 'Plantilla automática creada exitosamente',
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
        res.status(400).json({ error: 'ID de organización requerido' });
        return;
      }

      logger.info('Enviando reporte de prueba automático', {
        orgId,
        userId: req.user?.id,
      });

      const result = await this.automatedReportsService.sendTestAutoReportForOrg(orgId);

      res.json({
        success: true,
        data: {
          message: `Reporte ${result.frequency} enviado exitosamente`,
          recipients: result.recipients,
          lastSent: result.lastSent,
        },
      });

    } catch (error) {
      const err = error as Error & { statusCode?: number };
      const statusCode = err.statusCode ?? 500;

      if (err.message === 'CONFIG_NOT_FOUND') {
        res.status(404).json({ error: 'Configuración no encontrada' });
        return;
      }
      if (err.message === 'REPORTS_NOT_ENABLED') {
        res.status(400).json({ error: 'Reportes automatizados no están habilitados' });
        return;
      }
      if (err.message === 'NO_RECIPIENTS') {
        res.status(400).json({ error: 'No hay destinatarios configurados' });
        return;
      }
      if (err.message === 'UNSUPPORTED_FREQUENCY') {
        res.status(400).json({ error: 'Frecuencia no soportada' });
        return;
      }

      logger.error('Error enviando reporte de prueba automático', { error, orgId: req.orgId });
      res.status(statusCode).json({ error: 'Error enviando reporte de prueba automático' });
    }
  }
}
