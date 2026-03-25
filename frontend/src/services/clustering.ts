const API_URL = '/api/events/cluster';

export async function getEventClusters(params: Record<string, string | number | boolean>, token: string): Promise<unknown> {
    const stringParams: Record<string, string> = Object.fromEntries(
        Object.entries(params).map(([k, v]) => [k, String(v)])
    );
    const query = new URLSearchParams(stringParams).toString();
    const url = `${API_URL}?${query}`;
    const res = await fetch(url, {
        headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) throw new Error('Error al obtener clusters de eventos');
    return res.json();
} 