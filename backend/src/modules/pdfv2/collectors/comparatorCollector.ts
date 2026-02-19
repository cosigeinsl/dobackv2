import { PdfV2ComparatorReportDTO } from '../types/pdfV2ReportDto';
import { collectSessionReport } from './sessionCollector';

export async function collectComparatorReport(params: {
    sessionAId: string;
    sessionBId: string;
    orgId: string;
}): Promise<{ report: PdfV2ComparatorReportDTO; routeA: Array<{ lat: number; lng: number }>; routeB: Array<{ lat: number; lng: number }> }> {
    const [sessionA, sessionB] = await Promise.all([
        collectSessionReport(params.sessionAId, params.orgId),
        collectSessionReport(params.sessionBId, params.orgId)
    ]);

    return {
        report: {
            sessionA: sessionA.report,
            sessionB: sessionB.report
        },
        routeA: sessionA.gpsRoute,
        routeB: sessionB.gpsRoute
    };
}
