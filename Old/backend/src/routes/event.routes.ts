import { Router } from 'express';
import { EventController } from '../controllers/EventController';
import { authenticate } from '../middleware/auth';
import { requireOrg } from '../middleware/requireOrg';

const router = Router();
const eventController = new EventController();

// Asegurar que todos los métodos estén vinculados al contexto del controlador
const boundController = {
    getEvents: eventController.getEvents.bind(eventController),
    getEvent: eventController.getEvent.bind(eventController),
    createEvent: eventController.createEvent.bind(eventController),
    updateEvent: eventController.updateEvent.bind(eventController),
    updateEventStatus: eventController.updateEventStatus.bind(eventController),
    deleteEvent: eventController.deleteEvent.bind(eventController)
};

// Autenticación y organización (handlers usan req.orgId)
router.use(authenticate, requireOrg);

// Obtener eventos
router.get('/', boundController.getEvents);

// Obtener clusters de eventos (debe ir antes de rutas con :id)
router.get('/cluster', eventController.getEventClusters.bind(eventController));

// Obtener evento específico
router.get('/:id', boundController.getEvent);

// Obtener eventos por organización — ADMIN only (non-ADMIN already scoped by requireOrg)
router.get('/organization/:organizationId', (req, res) => {
    if (req.user?.role !== 'ADMIN') {
        return res.status(403).json({ success: false, message: 'Solo ADMIN puede consultar otras organizaciones' });
    }
    const targetOrg = req.params.organizationId?.trim();
    if (!targetOrg) {
        return res.status(400).json({ success: false, message: 'organizationId requerido' });
    }
    req.orgId = targetOrg;
    boundController.getEvents(req, res);
});

// Crear evento
router.post('/', boundController.createEvent);

// Actualizar evento
router.put('/:id', boundController.updateEvent);

// Actualizar estado de evento
router.patch('/:id/status', boundController.updateEventStatus);

// Eliminar evento
router.delete('/:id', boundController.deleteEvent);

export default router;
