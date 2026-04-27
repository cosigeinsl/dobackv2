/**
 * 📚 MÓDULO DE FORMACIÓN
 * 
 * Consolida:
 * - caseStudies.ts
 * - evaluations.ts
 * - conductores.ts
 * - conductorExercises.ts
 */

import { Router } from 'express';
import { authenticate } from '../../middleware/auth';
import { requireOrg } from '../../middleware/requireOrg';

const router = Router();

// Aplicar middleware global
router.use(authenticate);
router.use(requireOrg);

// Importar y consolidar rutas de formación
import caseStudiesRoutes from '../caseStudies';
import evaluationsRoutes from '../evaluations';
import conductoresRoutes from '../conductores';
import conductorExercisesRoutes from '../conductorExercises';

// Rutas consolidadas
router.use('/case-studies', caseStudiesRoutes);
router.use('/evaluations', evaluationsRoutes);
router.use('/conductores', conductoresRoutes);
router.use('/conductor-exercises', conductorExercisesRoutes);

export default router;
