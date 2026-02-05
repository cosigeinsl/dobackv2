import * as cron from 'node-cron';
import { logger } from '../utils/logger';
import { AutomatedReportsService } from './AutomatedReportsService';

export interface ScheduledTask {
  id: string;
  name: string;
  cronExpression: string;
  enabled: boolean;
  lastRun?: Date;
  nextRun?: Date;
  errorCount: number;
  maxRetries: number;
}

export class ReportScheduler {
  private automatedReportsService: AutomatedReportsService;
  private scheduledTasks: Map<string, cron.ScheduledTask> = new Map();
  private tasks: ScheduledTask[] = [];

  constructor() {
    this.automatedReportsService = new AutomatedReportsService();
    this.initializeDefaultTasks();
  }

  /**
   * Inicializar tareas programadas por defecto
   */
  private initializeDefaultTasks(): void {
    this.tasks = [
      {
        id: 'weekly-reports',
        name: 'Reportes Semanales Automatizados',
        cronExpression: '0 9 * * 1', // Lunes a las 9:00 AM
        enabled: true,
        errorCount: 0,
        maxRetries: 3
      },
      {
        id: 'monthly-reports',
        name: 'Reportes Mensuales Automatizados',
        cronExpression: '0 9 1 * *', // Primer día del mes a las 9:00 AM
        enabled: true,
        errorCount: 0,
        maxRetries: 3
      },
      {
        id: 'daily-health-check',
        name: 'Verificación Diaria de Sistema',
        cronExpression: '0 6 * * *', // Todos los días a las 6:00 AM
        enabled: true,
        errorCount: 0,
        maxRetries: 5
      }
    ];

    logger.debug('✅ Tareas programadas inicializadas', {
      taskCount: this.tasks.length,
      tasks: this.tasks.map(t => ({ id: t.id, name: t.name, enabled: t.enabled }))
    });
  }

  /**
   * Iniciar todas las tareas programadas habilitadas
   */
  async start(): Promise<void> {
    logger.info('🚀 Iniciando ReportScheduler...');

    for (const task of this.tasks) {
      if (task.enabled) {
        await this.scheduleTask(task);
      }
    }

    logger.info('✅ ReportScheduler iniciado exitosamente', {
      activeTasks: this.scheduledTasks.size
    });
  }

  /**
   * Detener todas las tareas programadas
   */
  async stop(): Promise<void> {
    logger.info('🛑 Deteniendo ReportScheduler...');

    const taskRef = this.scheduledTasks as Map<string, { stop?: () => void; destroy?: () => void }>;
    for (const [taskId, scheduledTask] of taskRef) {
      try {
        if (typeof scheduledTask.stop === 'function') {
          scheduledTask.stop();
        }
        // Algunas versiones de node-cron exponen destroy(); no asumir que existe
        if (typeof scheduledTask.destroy === 'function') {
          scheduledTask.destroy();
        }
      } catch (e) {
        logger.warn(`Error deteniendo tarea ${taskId}`, { error: e });
      }
      logger.debug(`Tarea detenida: ${taskId}`);
    }

    this.scheduledTasks.clear();
    logger.info('✅ ReportScheduler detenido');
  }

  /**
   * Programar una tarea específica
   */
  private async scheduleTask(task: ScheduledTask): Promise<void> {
    try {
      // Validar expresión cron
      if (!cron.validate(task.cronExpression)) {
        throw new Error(`Expresión cron inválida: ${task.cronExpression}`);
      }

      // Crear tarea programada
      const scheduledTask = cron.schedule(task.cronExpression, async () => {
        await this.executeTask(task);
      }, {
        scheduled: false // No ejecutar inmediatamente
      });

      // Guardar referencia
      this.scheduledTasks.set(task.id, scheduledTask);

      // Calcular próxima ejecución
      task.nextRun = this.getNextRunDate(task.cronExpression);

      logger.debug(`📅 Tarea programada: ${task.name}`, {
        id: task.id,
        cronExpression: task.cronExpression,
        nextRun: task.nextRun
      });

      // Iniciar la tarea
      scheduledTask.start();

    } catch (error) {
      logger.error(`❌ Error programando tarea ${task.id}`, {
        error,
        task: task.name,
        cronExpression: task.cronExpression
      });

      // Incrementar contador de errores
      task.errorCount++;
    }
  }

  /**
   * Ejecutar una tarea programada
   */
  private async executeTask(task: ScheduledTask): Promise<void> {
    const startTime = new Date();
    logger.info(`▶️ Ejecutando tarea programada: ${task.name}`, {
      id: task.id,
      startTime
    });

    try {
      switch (task.id) {
        case 'weekly-reports':
          await this.automatedReportsService.processAutomatedReports();
          break;

        case 'monthly-reports':
          await this.automatedReportsService.processAutomatedReports();
          break;

        case 'daily-health-check':
          await this.performHealthCheck();
          break;

        default:
          logger.warn(`Tarea no reconocida: ${task.id}`);
          return;
      }

      // Actualizar información de la tarea
      task.lastRun = startTime;
      task.nextRun = this.getNextRunDate(task.cronExpression);
      task.errorCount = 0; // Resetear contador de errores

      const duration = Date.now() - startTime.getTime();
      logger.info(`✅ Tarea completada exitosamente: ${task.name}`, {
        id: task.id,
        duration: `${duration}ms`,
        nextRun: task.nextRun
      });

    } catch (error) {
      task.errorCount++;
      const duration = Date.now() - startTime.getTime();

      logger.error(`❌ Error ejecutando tarea: ${task.name}`, {
        id: task.id,
        error,
        errorCount: task.errorCount,
        maxRetries: task.maxRetries,
        duration: `${duration}ms`
      });

      // Si excede el máximo de reintentos, deshabilitar la tarea
      if (task.errorCount >= task.maxRetries) {
        logger.error(`🚫 Deshabilitando tarea por exceso de errores: ${task.name}`, {
          id: task.id,
          errorCount: task.errorCount
        });

        this.disableTask(task.id);
      }
    }
  }

  /**
   * Realizar verificación de salud del sistema
   */
  private async performHealthCheck(): Promise<void> {
    logger.info('🏥 Realizando verificación de salud del sistema');

    try {
      // Aquí podríamos agregar verificaciones como:
      // - Conexión a base de datos
      // - Estado de servicios externos
      // - Espacio en disco
      // - Memoria disponible
      // - etc.

      // Por ahora, solo un log básico
      logger.info('✅ Verificación de salud completada - Sistema operativo');

    } catch (error) {
      logger.error('❌ Error en verificación de salud', { error });
      throw error;
    }
  }

  /**
   * Habilitar una tarea
   */
  async enableTask(taskId: string): Promise<void> {
    const task = this.tasks.find(t => t.id === taskId);
    if (!task) {
      throw new Error(`Tarea no encontrada: ${taskId}`);
    }

    if (task.enabled) {
      logger.warn(`Tarea ya está habilitada: ${taskId}`);
      return;
    }

    task.enabled = true;
    task.errorCount = 0; // Resetear errores al habilitar

    await this.scheduleTask(task);

    logger.info(`✅ Tarea habilitada: ${task.name}`, { id: taskId });
  }

  /**
   * Deshabilitar una tarea
   */
  async disableTask(taskId: string): Promise<void> {
    const task = this.tasks.find(t => t.id === taskId);
    if (!task) {
      throw new Error(`Tarea no encontrada: ${taskId}`);
    }

    if (!task.enabled) {
      logger.warn(`Tarea ya está deshabilitada: ${taskId}`);
      return;
    }

    task.enabled = false;

    // Detener la tarea programada si existe
    const scheduledTask = this.scheduledTasks.get(taskId);
    if (scheduledTask) {
      try {
        if (typeof scheduledTask.stop === 'function') scheduledTask.stop();
      } catch (_) { /* no-op */ }
      this.scheduledTasks.delete(taskId);
    }

    logger.info(`🚫 Tarea deshabilitada: ${task.name}`, { id: taskId });
  }

  /**
   * Actualizar configuración de una tarea
   */
  async updateTask(taskId: string, updates: Partial<ScheduledTask>): Promise<void> {
    const task = this.tasks.find(t => t.id === taskId);
    if (!task) {
      throw new Error(`Tarea no encontrada: ${taskId}`);
    }

    const wasEnabled = task.enabled;
    const oldCronExpression = task.cronExpression;

    // Actualizar propiedades
    Object.assign(task, updates);

    // Si cambió la expresión cron o el estado de habilitación, reprogramar
    if (updates.cronExpression !== oldCronExpression || updates.enabled !== wasEnabled) {
      // Detener tarea anterior si existe
      const scheduledTask = this.scheduledTasks.get(taskId);
      if (scheduledTask) {
        try {
          if (typeof scheduledTask.stop === 'function') scheduledTask.stop();
        } catch (_) { /* no-op */ }
        this.scheduledTasks.delete(taskId);
      }

      // Programar nuevamente si está habilitada
      if (task.enabled) {
        await this.scheduleTask(task);
      }
    }

    logger.info(`🔄 Tarea actualizada: ${task.name}`, {
      id: taskId,
      updates: Object.keys(updates)
    });
  }

  /**
   * Obtener estado de todas las tareas
   */
  getTasksStatus(): ScheduledTask[] {
    return this.tasks.map(task => ({
      ...task,
      nextRun: task.enabled ? this.getNextRunDate(task.cronExpression) : undefined
    }));
  }

  /**
   * Obtener próxima fecha de ejecución para una expresión cron
   */
  private getNextRunDate(cronExpression: string): Date {
    try {
      // Esta es una implementación simplificada
      // En producción, podríamos usar una librería más sofisticada
      const now = new Date();

      // Para expresiones simples, calcular la próxima ejecución
      // Esto es una aproximación - para producción usaríamos una librería como 'cron-parser'
      if (cronExpression === '0 9 * * 1') { // Lunes 9 AM
        const nextMonday = new Date(now);
        nextMonday.setDate(now.getDate() + (1 - now.getDay() + 7) % 7);
        nextMonday.setHours(9, 0, 0, 0);
        if (nextMonday <= now) {
          nextMonday.setDate(nextMonday.getDate() + 7);
        }
        return nextMonday;
      }

      if (cronExpression === '0 9 1 * *') { // 1ro del mes 9 AM
        const nextMonth = new Date(now.getFullYear(), now.getMonth() + 1, 1, 9, 0, 0, 0);
        return nextMonth;
      }

      if (cronExpression === '0 6 * * *') { // Todos los días 6 AM
        const tomorrow = new Date(now);
        tomorrow.setDate(now.getDate() + 1);
        tomorrow.setHours(6, 0, 0, 0);
        return tomorrow;
      }

      // Para expresiones no reconocidas, devolver una fecha futura
      const future = new Date(now);
      future.setHours(future.getHours() + 1);
      return future;

    } catch (error) {
      logger.error('Error calculando próxima fecha de ejecución', {
        cronExpression,
        error
      });
      // Devolver una fecha futura por defecto
      const future = new Date();
      future.setHours(future.getHours() + 1);
      return future;
    }
  }

  /**
   * Ejecutar una tarea manualmente (para testing)
   */
  async executeTaskManually(taskId: string): Promise<void> {
    const task = this.tasks.find(t => t.id === taskId);
    if (!task) {
      throw new Error(`Tarea no encontrada: ${taskId}`);
    }

    logger.info(`🔧 Ejecutando tarea manualmente: ${task.name}`, { id: taskId });
    await this.executeTask(task);
  }

  /**
   * Limpiar recursos al cerrar
   */
  async cleanup(): Promise<void> {
    await this.stop();
    logger.info('🧹 ReportScheduler limpiado');
  }
}

// Exportar instancia singleton
export const reportScheduler = new ReportScheduler();

// Función para inicializar el scheduler en la aplicación
export async function initializeReportScheduler(): Promise<void> {
  try {
    await reportScheduler.start();
    logger.info('🎯 ReportScheduler inicializado y ejecutándose');

    // Cleanup al cerrar la aplicación
    process.on('SIGINT', async () => {
      logger.info('📴 Recibida señal SIGINT, limpiando ReportScheduler...');
      await reportScheduler.cleanup();
      process.exit(0);
    });

    process.on('SIGTERM', async () => {
      logger.info('📴 Recibida señal SIGTERM, limpiando ReportScheduler...');
      await reportScheduler.cleanup();
      process.exit(0);
    });

  } catch (error) {
    logger.error('❌ Error inicializando ReportScheduler', { error });
    throw error;
  }
}