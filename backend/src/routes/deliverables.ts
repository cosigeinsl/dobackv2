import { Router } from 'express';
import {
  getDeliverableVehicles,
  createDeliverableVehicle,
  updateDeliverableVehicle,
  deleteDeliverableVehicle,
  getDailyReviews,
  createDailyReview,
  getDashboard,
  getIncidents,
  createIncident,
  updateIncident,
  getWeeklyReport,
  generateDailyReport,
  getWeeklyReportWithDates,
  updateWeeklyReport,
  getVehicleHistory,
  syncVehiclesFromFleet
} from '../controllers/deliverablesController';
import { authenticate, requireAdmin } from '../middleware/auth';
import { requireOrg } from '../middleware/requireOrg';

const router = Router();

router.use(authenticate, requireOrg);

router.get('/vehicles', getDeliverableVehicles);
router.post('/vehicles', requireAdmin, createDeliverableVehicle);
router.put('/vehicles/:id', requireAdmin, updateDeliverableVehicle);
router.delete('/vehicles/:id', requireAdmin, deleteDeliverableVehicle);

router.get('/reviews', getDailyReviews);
router.post('/reviews', createDailyReview);

router.get('/dashboard', getDashboard);

router.get('/incidents', getIncidents);
router.post('/incidents', createIncident);
router.put('/incidents/:id', updateIncident);

router.get('/weekly-report', getWeeklyReport);
router.get('/weekly-reports', getWeeklyReportWithDates);
router.put('/weekly-report/:id', updateWeeklyReport);

router.get('/daily-report', generateDailyReport);

router.get('/vehicle-history/:vehicleId', getVehicleHistory);

router.post('/sync-vehicles', requireAdmin, syncVehiclesFromFleet);

export default router;
