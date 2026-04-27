import { Router } from 'express';
import { EventController } from '../controllers/EventController';
import { authenticate } from '../middleware/auth';
import { requireOrg } from '../middleware/requireOrg';

const router = Router();
const controller = new EventController();

router.use(authenticate);
router.use(requireOrg);

router.post(
    '/',
    controller.createEvent.bind(controller)
);
router.get('/', controller.getEvents.bind(controller));
router.get('/stats', controller.getEvents.bind(controller));

export default router;
