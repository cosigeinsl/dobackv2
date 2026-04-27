import { Router } from 'express';
import { AutomatedReportsController } from '../controllers/AutomatedReportsController';
import { authenticate } from '../middleware/auth';
import { requireOrg } from '../middleware/requireOrg';

const router = Router();
const controller = new AutomatedReportsController();

// Todas las rutas requieren autenticación y organización
router.use(authenticate);
router.use(requireOrg);

/**
 * @route GET /api/automated-reports/config
 * @desc Obtener configuración de reportes automatizados
 * @access Private (Todos los usuarios autenticados)
 */
router.get('/config', (req, res) => controller.getConfig(req, res));

/**
 * @route PUT /api/automated-reports/config
 * @desc Actualizar configuración de reportes automatizados
 * @access Private (ADMIN only)
 */
router.put('/config', (req, res) => {
  if (req.user?.role !== 'ADMIN') {
    return res.status(403).json({ error: 'Solo administradores pueden modificar la configuración' });
  }
  controller.updateConfig(req, res);
});

/**
 * @route POST /api/automated-reports/test
 * @desc Enviar reporte de prueba
 * @access Private (ADMIN only)
 */
router.post('/test', (req, res) => {
  if (req.user?.role !== 'ADMIN') {
    return res.status(403).json({ error: 'Solo administradores pueden enviar reportes de prueba' });
  }
  controller.sendTestReport(req, res);
});

/**
 * @route GET /api/automated-reports/scheduler/status
 * @desc Obtener estado del programador
 * @access Private (Todos los usuarios autenticados)
 */
router.get('/scheduler/status', (req, res) => controller.getSchedulerStatus(req, res));

/**
 * @route POST /api/automated-reports/scheduler/:taskId/execute
 * @desc Ejecutar tarea manualmente
 * @access Private (ADMIN only)
 */
router.post('/scheduler/:taskId/execute', (req, res) => {
  if (req.user?.role !== 'ADMIN') {
    return res.status(403).json({ error: 'Solo administradores pueden ejecutar tareas manualmente' });
  }
  controller.executeTaskManually(req, res);
});

/**
 * @route PUT /api/automated-reports/scheduler/:taskId
 * @desc Actualizar configuración de tarea
 * @access Private (ADMIN only)
 */
router.put('/scheduler/:taskId', (req, res) => {
  if (req.user?.role !== 'ADMIN') {
    return res.status(403).json({ error: 'Solo administradores pueden modificar tareas' });
  }
  controller.updateTask(req, res);
});

/**
 * @route POST /api/automated-reports/generate/:type
 * @desc Generar reporte manualmente
 * @access Private (ADMIN only)
 */
router.post('/generate/:type', (req, res) => {
  if (req.user?.role !== 'ADMIN') {
    return res.status(403).json({ error: 'Solo administradores pueden generar reportes manualmente' });
  }
  controller.generateManualReport(req, res);
});

/**
 * @route GET /api/automated-reports/templates
 * @desc Obtener plantillas automáticas personalizadas
 * @access Private (ADMIN only)
 */
router.get('/templates', (req, res) => {
  if (req.user?.role !== 'ADMIN') {
    return res.status(403).json({ error: 'Solo administradores pueden acceder a las plantillas' });
  }
  controller.getAutoTemplates(req, res);
});

/**
 * @route POST /api/automated-reports/templates
 * @desc Crear plantilla automática personalizada
 * @access Private (ADMIN only)
 */
router.post('/templates', (req, res) => {
  if (req.user?.role !== 'ADMIN') {
    return res.status(403).json({ error: 'Solo administradores pueden crear plantillas' });
  }
  controller.createAutoTemplate(req, res);
});

/**
 * @route POST /api/automated-reports/test-auto
 * @desc Probar envío automático con configuración actual
 * @access Private (ADMIN only)
 */
router.post('/test-auto', (req, res) => {
  if (req.user?.role !== 'ADMIN') {
    return res.status(403).json({ error: 'Solo administradores pueden probar el envío automático' });
  }
  controller.sendTestAutoReport(req, res);
});

export default router;