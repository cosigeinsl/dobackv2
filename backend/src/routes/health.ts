import { Router } from 'express';
import { dbManager } from '../config/database';
import { logger } from '../utils/logger';
import { prisma } from '../lib/prisma';

const router = Router();

router.get('/', async (req, res) => {
    try {
        const isHealthy = await dbManager.healthCheck();
        if (isHealthy) {
            res.json({ status: 'healthy' });
        } else {
            res.status(503).json({ status: 'unhealthy' });
        }
    } catch (error) {
        logger.error('Health check failed', { error });
        res.status(500).json({ status: 'error', message: 'Health check failed' });
    }
});

// Health check básico (liveness)
router.get('/live', (req, res) => {
    res.status(200).json({ 
        alive: true, 
        uptime: process.uptime(),
        timestamp: new Date().toISOString()
    });
});

// Health check de readiness (verificar que está listo para tráfico)
router.get('/ready', async (req, res) => {
    try {
        const checks: Record<string, { status: string; message?: string; responseTime?: number }> = {};

        // Check de base de datos
        const dbStart = Date.now();
        try {
            await prisma.$queryRaw`SELECT 1`;
            checks.database = {
                status: 'ok',
                responseTime: Date.now() - dbStart
            };
        } catch (error) {
            checks.database = {
                status: 'error',
                message: error instanceof Error ? error.message : 'Database connection failed',
                responseTime: Date.now() - dbStart
            };
        }

        // Check de S3 (si está configurado)
        if (process.env.AWS_S3_BUCKET) {
            const s3Start = Date.now();
            try {
                // Verificar que las credenciales están configuradas
                if (process.env.AWS_ACCESS_KEY_ID && process.env.AWS_SECRET_ACCESS_KEY) {
                    checks.s3 = {
                        status: 'ok',
                        message: 'S3 credentials configured',
                        responseTime: Date.now() - s3Start
                    };
                } else {
                    checks.s3 = {
                        status: 'warning',
                        message: 'S3 bucket configured but credentials missing',
                        responseTime: Date.now() - s3Start
                    };
                }
            } catch (error) {
                checks.s3 = {
                    status: 'error',
                    message: error instanceof Error ? error.message : 'S3 check failed',
                    responseTime: Date.now() - s3Start
                };
            }
        }

        // Verificar que todos los checks críticos están ok
        const allCriticalOk = checks.database?.status === 'ok';
        const hasWarnings = Object.values(checks).some(c => c.status === 'warning');

        const statusCode = allCriticalOk ? (hasWarnings ? 200 : 200) : 503;

        res.status(statusCode).json({
            ready: allCriticalOk,
            checks,
            uptime: process.uptime(),
            timestamp: new Date().toISOString()
        });
    } catch (error) {
        logger.error('Readiness check failed', { error });
        res.status(503).json({
            ready: false,
            error: 'Readiness check failed',
            message: error instanceof Error ? error.message : 'Unknown error'
        });
    }
});

export default router;
