const API_URL = '/api/reports';

export interface ReportParams {
    type: string;
    startDate?: string;
    endDate?: string;
    vehicleIds?: string[];
    organizationId?: string;
    format?: 'pdf' | 'excel' | 'csv';
}

export interface Report {
    id: string;
    name: string;
    type: string;
    status: 'pending' | 'completed' | 'failed';
    createdAt: string;
    completedAt?: string;
    url?: string;
}

export async function generateReport(params: ReportParams, token: string): Promise<Report> {
    const res = await fetch(API_URL, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(params),
    });
    if (!res.ok) throw new Error('Error al generar informe');
    return res.json() as Promise<Report>;
}

export async function downloadReport(reportId: string, token: string): Promise<Blob> {
    const res = await fetch(`${API_URL}/${reportId}/download`, {
        headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) throw new Error('Error al descargar informe');
    return res.blob();
} 