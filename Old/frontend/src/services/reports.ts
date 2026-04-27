const API_URL = '/api/reports';

export type GenerateReportParams = Record<string, unknown>;

/** Respuesta mínima tras crear informe (el backend puede añadir más campos). */
export interface GenerateReportResponse {
    id?: string;
    reportId?: string;
    [key: string]: unknown;
}

export async function generateReport(params: GenerateReportParams, token: string): Promise<GenerateReportResponse> {
    const res = await fetch(API_URL, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(params),
    });
    if (!res.ok) throw new Error('Error al generar informe');
    return (await res.json()) as GenerateReportResponse;
}

export async function downloadReport(reportId: string, token: string): Promise<Blob> {
    const res = await fetch(`${API_URL}/${reportId}/download`, {
        headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) throw new Error('Error al descargar informe');
    return res.blob();
} 