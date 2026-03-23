const API_URL = '/api/zones';

export interface Zone {
  id: string;
  name: string;
  type?: string;
  coordinates?: Array<{ lat: number; lng: number }>;
  organizationId: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface CreateZoneDTO {
  name: string;
  type?: string;
  coordinates?: Array<{ lat: number; lng: number }>;
  organizationId: string;
}

export type UpdateZoneDTO = Partial<CreateZoneDTO>;

export async function getAllZones(token: string): Promise<Zone[]> {
    const res = await fetch(API_URL, {
        headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) throw new Error('Error al obtener zonas');
    return res.json() as Promise<Zone[]>;
}

export async function getZoneById(id: string, token: string): Promise<Zone> {
    const res = await fetch(`${API_URL}/${id}`, {
        headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) throw new Error('Error al obtener zona');
    return res.json() as Promise<Zone>;
}

export async function createZone(data: CreateZoneDTO, token: string): Promise<Zone> {
    const res = await fetch(API_URL, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(data),
    });
    if (!res.ok) throw new Error('Error al crear zona');
    return res.json() as Promise<Zone>;
}

export async function updateZone(id: string, data: UpdateZoneDTO, token: string): Promise<Zone> {
    const res = await fetch(`${API_URL}/${id}`, {
        method: 'PUT',
        headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(data),
    });
    if (!res.ok) throw new Error('Error al actualizar zona');
    return res.json() as Promise<Zone>;
}

export async function deleteZone(id: string, token: string): Promise<void> {
    const res = await fetch(`${API_URL}/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) throw new Error('Error al eliminar zona');
} 