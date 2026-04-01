import { Router } from 'express';
import { EventController } from '../controllers/EventController';
import { authenticate } from '../middleware/auth';

const router = Router();
const controller = new EventController();

// Rutas públicas
router.post(
    '/',
    authenticate,
    controller.createEvent.bind(controller)
);
router.get('/', authenticate, controller.getEvents.bind(controller));
router.get('/stats', authenticate, controller.getEvents.bind(controller));

export default router;
