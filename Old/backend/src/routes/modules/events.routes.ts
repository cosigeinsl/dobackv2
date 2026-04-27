/**
 * 🚨 MÓDULO DE EVENTOS
 * 
 * Consolida:
 * - events.ts
 * - event.ts
 * - event.routes.ts
 * - eventos.ts
 * - stabilityEvents.ts
 * - generateEvents.ts
 */

import { Router } from 'express';
import { authenticate } from '../../middleware/auth';
import { requireOrg } from '../../middleware/requireOrg';

const router = Router();

// Aplicar middleware global
router.use(authenticate);
router.use(requireOrg);

// Importar y consolidar rutas de eventos
import eventRoutes from '../events';
import eventSingleRoutes from '../event';
import eventRestRoutes from '../event.routes';
import gestorDeEventosRouter from '../gestorDeEventos';
import stabilityEventsRoutes from '../stabilityEvents';
import generateEventsRoutes from '../generateEvents';

// Rutas consolidadas
router.use('/', eventRoutes);
router.use('/single', eventSingleRoutes);
router.use('/rest', eventRestRoutes);
router.use('/gestor', gestorDeEventosRouter);
router.use('/stability', stabilityEventsRoutes);
router.use('/generate', generateEventsRoutes);

export default router;
