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

// Obtener eventos por organización (ADMIN override via requireOrg query param)
// Use: GET /organization/:organizationId → GET /?organizationId=... (handled by requireOrg)
router.get('/organization/:organizationId', (req, res) => {
    // Let requireOrg handle org override via query param — just forward the param
    if (req.user?.role === 'ADMIN' && req.params.organizationId) {
        req.orgId = req.params.organizationId;
    }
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
