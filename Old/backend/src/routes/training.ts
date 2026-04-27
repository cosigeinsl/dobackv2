import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { Router, Request, Response, NextFunction } from 'express';
import { config } from '../config/env';
import { trainingAuthLimiter, kioskRepairLimiter, trainingUploadLimiter } from '../middleware/rateLimit';
import { trainingAuth, requireTrainingRole } from '../middleware/trainingAuth';
import * as authController from '../controllers/training/authController';
import * as uploadController from '../controllers/training/uploadController';
import * as studentController from '../controllers/training/studentController';
import * as instructorController from '../controllers/training/instructorController';
import * as adminController from '../controllers/training/adminController';
import * as sessionDataController from '../controllers/training/sessionDataController';

const router = Router();

// Health (público)
router.get('/health', authController.health);

// Auth (rate limited para protección brute force)
router.post('/auth/start', trainingAuthLimiter, authController.kioskStart); // público: kioskCode → vehicleId + orgId
router.post('/auth/rfid', trainingAuthLimiter, authController.rfidLogin);
router.post('/auth/refresh', trainingAuthLimiter, authController.refreshToken); // público: renueva access token con refresh token

// Dev login: nunca en producción (evita bypass RFID en prod por error de config)
if (config.training.devLoginEnabled && config.app.env !== 'production') {
    router.post('/auth/dev-login', trainingAuthLimiter, authController.devLogin);
}

// Rutas protegidas
router.get('/me', trainingAuth, authController.me);

// Student (ALUMNO)
router.get('/student/routes', trainingAuth, requireTrainingRole('ALUMNO'), studentController.getRoutes);
router.get('/student/sessions', trainingAuth, requireTrainingRole('ALUMNO'), studentController.getSessionHistory);
router.post('/student/sessions/start', trainingAuth, requireTrainingRole('ALUMNO'), studentController.startSession);
router.post('/student/sessions/:id/finish', trainingAuth, requireTrainingRole('ALUMNO'), studentController.finishSession);

// Session data for viewer/comparator (INSTRUCTOR, ADMIN_TRAINING)
router.get('/sessions/:id/gps-track', trainingAuth, requireTrainingRole('INSTRUCTOR', 'ADMIN_TRAINING'), sessionDataController.getGpsTrack);
router.get('/sessions/:id/metrics', trainingAuth, requireTrainingRole('INSTRUCTOR', 'ADMIN_TRAINING'), sessionDataController.getMetrics);
router.get('/sessions/:id/events', trainingAuth, requireTrainingRole('INSTRUCTOR', 'ADMIN_TRAINING'), sessionDataController.getSessionEvents);

// Instructor (INSTRUCTOR, ADMIN_TRAINING)
router.get('/instructor/students', trainingAuth, requireTrainingRole('INSTRUCTOR', 'ADMIN_TRAINING'), instructorController.getStudents);
router.get('/instructor/students/:id', trainingAuth, requireTrainingRole('INSTRUCTOR', 'ADMIN_TRAINING'), instructorController.getStudentDetail);
router.get('/instructor/sessions', trainingAuth, requireTrainingRole('INSTRUCTOR', 'ADMIN_TRAINING'), instructorController.getSessionsList);
router.get('/instructor/sessions/:id/summary', trainingAuth, requireTrainingRole('INSTRUCTOR', 'ADMIN_TRAINING'), instructorController.getSessionSummary);
router.get('/instructor/sessions/:id/exam-result', trainingAuth, requireTrainingRole('INSTRUCTOR', 'ADMIN_TRAINING'), instructorController.getExamResult);
router.post('/instructor/sessions/:id/pdf', trainingAuth, requireTrainingRole('INSTRUCTOR', 'ADMIN_TRAINING'), instructorController.generateSessionPDF);
router.get('/instructor/sessions/:id/pdf/download', trainingAuth, requireTrainingRole('INSTRUCTOR', 'ADMIN_TRAINING'), instructorController.downloadSessionPDF);
router.post('/instructor/sessions/:id/invalidate', trainingAuth, requireTrainingRole('INSTRUCTOR', 'ADMIN_TRAINING'), instructorController.invalidateSession);
router.post('/instructor/sessions/:id/evaluation-override', trainingAuth, requireTrainingRole('INSTRUCTOR', 'ADMIN_TRAINING'), instructorController.overrideEvaluation);

// Admin (ADMIN_TRAINING only)
router.get('/admin/vehicles', trainingAuth, requireTrainingRole('ADMIN_TRAINING'), adminController.getVehicles);
router.get('/admin/kiosks', trainingAuth, requireTrainingRole('ADMIN_TRAINING'), adminController.getKiosks);
router.post('/admin/kiosks', trainingAuth, requireTrainingRole('ADMIN_TRAINING'), adminController.createKiosk);
router.put('/admin/kiosks/:id', trainingAuth, requireTrainingRole('ADMIN_TRAINING'), adminController.updateKiosk);
router.post('/admin/kiosks/:id/repair', kioskRepairLimiter, trainingAuth, requireTrainingRole('ADMIN_TRAINING'), adminController.repairKiosk);
router.get('/admin/routes', trainingAuth, requireTrainingRole('ADMIN_TRAINING'), adminController.getRoutes);
router.post('/admin/routes', trainingAuth, requireTrainingRole('ADMIN_TRAINING'), adminController.createRoute);
router.put('/admin/routes/:id', trainingAuth, requireTrainingRole('ADMIN_TRAINING'), adminController.updateRoute);
router.delete('/admin/routes/:id', trainingAuth, requireTrainingRole('ADMIN_TRAINING'), adminController.deleteRoute);
router.get('/admin/users', trainingAuth, requireTrainingRole('ADMIN_TRAINING'), adminController.getUsers);
router.post('/admin/users', trainingAuth, requireTrainingRole('ADMIN_TRAINING'), adminController.createUser);
router.put('/admin/users/:id', trainingAuth, requireTrainingRole('ADMIN_TRAINING'), adminController.updateUser);
router.put('/admin/users/:id/vehicle', trainingAuth, requireTrainingRole('ADMIN_TRAINING'), adminController.updateUserVehicle);
router.get('/admin/rfid', trainingAuth, requireTrainingRole('ADMIN_TRAINING'), adminController.getRfid);
router.post('/admin/rfid', trainingAuth, requireTrainingRole('ADMIN_TRAINING'), adminController.createRfid);
router.delete('/admin/rfid/:id', trainingAuth, requireTrainingRole('ADMIN_TRAINING'), adminController.deleteRfid);
router.get('/admin/sessions/unassigned', trainingAuth, requireTrainingRole('ADMIN_TRAINING'), adminController.getUnassignedSessions);
router.post('/admin/sessions/:id/assign', trainingAuth, requireTrainingRole('ADMIN_TRAINING'), adminController.assignSession);
router.post('/admin/sessions/:id/reprocess', trainingAuth, requireTrainingRole('ADMIN_TRAINING'), adminController.reprocessSession);
router.post('/admin/sessions/:id/validate', trainingAuth, requireTrainingRole('ADMIN_TRAINING'), adminController.validateSession);
router.get('/admin/audit-log', trainingAuth, requireTrainingRole('ADMIN_TRAINING'), adminController.getAuditLog);
router.get('/admin/exam-config', trainingAuth, requireTrainingRole('ADMIN_TRAINING'), adminController.getExamConfig);
router.put('/admin/exam-config', trainingAuth, requireTrainingRole('ADMIN_TRAINING'), adminController.upsertExamConfig);

const UPLOAD_ALLOWED_EXTENSIONS = new Set(['.csv', '.txt', '.bin', '.dat', '.log', '.gz']);
const upload = multer({
    storage: multer.diskStorage({
        destination: (req, file, cb) => {
            const orgId = (req as any).trainingOrgId || 'unknown';
            const vehicleId = (req as any).trainingVehicleId || 'unknown';
            const uploadPath = path.join('uploads', 'training', orgId, vehicleId);
            fs.mkdirSync(uploadPath, { recursive: true });
            cb(null, uploadPath);
        },
        filename: (req, file, cb) => {
            const uniqueSuffix = `${Date.now()}-${Math.round(Math.random() * 1E9)}`;
            const ext = path.extname(file.originalname);
            cb(null, `${file.fieldname}-${uniqueSuffix}${ext}`);
        },
    }),
    limits: { fileSize: 100 * 1024 * 1024, files: 20 },
    fileFilter: (_req, file, cb) => {
        const ext = path.extname(file.originalname).toLowerCase();
        cb(null, UPLOAD_ALLOWED_EXTENSIONS.has(ext));
    },
});
const uploadFields = upload.fields([
    { name: 'GPS', maxCount: 20 },
    { name: 'ESTABILIDAD', maxCount: 20 },
    { name: 'ROTATIVO', maxCount: 20 },
]);
router.post(
    '/admin/upload',
    trainingUploadLimiter,
    trainingAuth,
    requireTrainingRole('ADMIN_TRAINING'),
    (req: Request, res: Response, next: NextFunction) => {
        uploadFields(req, res, (err: unknown) => {
            if (err instanceof multer.MulterError) {
                return res.status(400).json({ success: false, error: `Error de archivo: ${err.message}` });
            }
            if (err) return next(err);
            next();
        });
    },
    uploadController.uploadFiles
);

export default router;
