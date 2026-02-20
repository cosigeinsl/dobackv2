import { Request, Response } from 'express';
import { pdfV2Engine } from '../engine/pdfV2Engine';
import { logger } from '../../../utils/logger';
import { collectSessionReport } from '../collectors/sessionCollector';
import { renderSessionReportHtml } from '../render/templates/sessionReport';
import { collectComparatorReport } from '../collectors/comparatorCollector';
import { renderComparatorReportHtml } from '../render/templates/comparatorReport';

export class PdfV2Controller {
    async downloadHelloPdf(req: Request, res: Response): Promise<void> {
        try {
            const { buffer, renderer } = await pdfV2Engine.generateHelloPdf();

            res.setHeader('X-PDFV2-Renderer', renderer);
            res.setHeader('Content-Type', 'application/pdf');
            res.setHeader('Content-Disposition', 'attachment; filename="pdfv2-hello.pdf"');
            res.send(buffer);
        } catch (error) {
            logger.error('pdfv2 hello generation failed', {
                userId: req.user?.id,
                orgId: req.orgId,
                error: error instanceof Error ? error.message : String(error)
            });

            res.status(500).json({ success: false, error: 'No se pudo generar el PDFV2 de prueba' });
        }
    }

    async generateSessionPdf(req: Request, res: Response): Promise<void> {
        try {
            const orgId = req.orgId;
            const sessionId = req.params.sessionId;
            if (!orgId || !sessionId) {
                res.status(400).json({ success: false, error: 'orgId/sessionId requeridos' });
                return;
            }

            const { report, gpsRoute } = await collectSessionReport(sessionId, orgId);
            const html = renderSessionReportHtml({ report, route: gpsRoute });
            const renderResult = await pdfV2Engine.generateReportPdf({
                html,
                title: `PDFV2 Session ${sessionId}`,
                fallbackLines: [
                    'PDFV2_SESSION_REPORT',
                    'SECTION_STABILITY',
                    'SECTION_SPEED',
                    'SECTION_GEOFENCE',
                    'DISTANCE_SOURCE_'
                ]
            });

            res.setHeader('X-PDFV2-Renderer', renderResult.renderer);
            res.setHeader('Content-Type', 'application/pdf');
            res.setHeader('Content-Disposition', `attachment; filename="pdfv2-session-${sessionId}.pdf"`);
            res.send(renderResult.buffer);
        } catch (error) {
            logger.error('pdfv2 session generation failed', {
                sessionId: req.params.sessionId,
                orgId: req.orgId,
                error: error instanceof Error ? error.message : String(error)
            });
            res.status(500).json({ success: false, error: 'No se pudo generar PDFV2 de sesión' });
        }
    }

    async generateComparatorPdf(req: Request, res: Response): Promise<void> {
        try {
            const orgId = req.orgId;
            const { sessionAId, sessionBId } = req.body || {};
            if (!orgId || !sessionAId || !sessionBId) {
                res.status(400).json({ success: false, error: 'sessionAId/sessionBId requeridos' });
                return;
            }

            const { report, routeA, routeB } = await collectComparatorReport({ sessionAId, sessionBId, orgId });
            const html = renderComparatorReportHtml({ report, routeA, routeB });
            const renderResult = await pdfV2Engine.generateReportPdf({
                html,
                title: `PDFV2 Comparator ${sessionAId} vs ${sessionBId}`,
                fallbackLines: [
                    'PDFV2_COMPARATOR_REPORT',
                    'SECTION_MAP_A',
                    'SECTION_MAP_B',
                    'SECTION_STABILITY_A',
                    'SECTION_SPEED_A',
                    'SECTION_GEOFENCE_A',
                    'SECTION_STABILITY_B',
                    'SECTION_SPEED_B',
                    'SECTION_GEOFENCE_B'
                ]
            });

            res.setHeader('X-PDFV2-Renderer', renderResult.renderer);
            res.setHeader('Content-Type', 'application/pdf');
            res.setHeader('Content-Disposition', `attachment; filename="pdfv2-comparator-${sessionAId}-vs-${sessionBId}.pdf"`);
            res.send(renderResult.buffer);
        } catch (error) {
            logger.error('pdfv2 comparator generation failed', {
                body: req.body,
                orgId: req.orgId,
                error: error instanceof Error ? error.message : String(error)
            });
            res.status(500).json({ success: false, error: 'No se pudo generar PDFV2 comparador' });
        }
    }

    async health(req: Request, res: Response): Promise<void> {
        const result = await pdfV2Engine.healthcheck();

        if (result.status !== 'healthy') {
            logger.warn('pdfv2 healthcheck degraded', {
                userId: req.user?.id,
                orgId: req.orgId,
                status: result.status,
                reason: result.reason,
                durationMs: result.durationMs
            });
        }

        const httpStatus = result.status === 'unhealthy' ? 503 : 200;
        res.status(httpStatus).json({
            success: result.ok,
            data: {
                engine: result.renderer,
                status: result.status,
                reason: result.reason,
                durationMs: result.durationMs
            }
        });
    }
}

export const pdfV2Controller = new PdfV2Controller();
