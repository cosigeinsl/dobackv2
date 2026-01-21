/**
 * 📚 MÓDULO DE FORMACIÓN
 * 
 * Consolida:
 * - caseStudies.ts
 * - evaluations.ts
 * - students.ts
 * - studentExercises.ts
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
import studentsRoutes from '../students';
import studentExercisesRoutes from '../studentExercises';

// Rutas consolidadas
router.use('/case-studies', caseStudiesRoutes);
router.use('/evaluations', evaluationsRoutes);
router.use('/students', studentsRoutes);
router.use('/student-exercises', studentExercisesRoutes);

export default router;
