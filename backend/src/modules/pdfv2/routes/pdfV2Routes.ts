import { Router } from 'express';
import { authenticate } from '../../../middleware/auth';
import { requireOrg } from '../../../middleware/requireOrg';
import { pdfV2Controller } from '../controllers/pdfV2Controller';

const router = Router();

router.use(authenticate);
router.use(requireOrg);

router.get('/health', (req, res) => pdfV2Controller.health(req, res));
router.get('/hello/download', (req, res) => pdfV2Controller.downloadHelloPdf(req, res));
router.post('/session/:sessionId', (req, res) => pdfV2Controller.generateSessionPdf(req, res));
router.post('/comparator', (req, res) => pdfV2Controller.generateComparatorPdf(req, res));

export default router;
