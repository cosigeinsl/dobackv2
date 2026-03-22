const API_URL = '/api/parks';

export interface Park {
  id: string;
  name: string;
  address?: string;
  location?: { lat: number; lng: number };
  organizationId: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface CreateParkDTO {
  name: string;
  address?: string;
  location?: { lat: number; lng: number };
  organizationId: string;
}

export type UpdateParkDTO = Partial<CreateParkDTO>;

export async function getAllParks(token: string): Promise<Park[]> {
    const res = await fetch(API_URL, {
        headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) throw new Error('Error al obtener parques');
    return res.json() as Promise<Park[]>;
}

export async function getParkById(id: string, token: string): Promise<Park> {
    const res = await fetch(`${API_URL}/${id}`, {
        headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) throw new Error('Error al obtener parque');
    return res.json() as Promise<Park>;
}

export async function createPark(data: CreateParkDTO, token: string): Promise<Park> {
    const res = await fetch(API_URL, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(data),
    });
    if (!res.ok) throw new Error('Error al crear parque');
    return res.json() as Promise<Park>;
}

export async function updatePark(id: string, data: UpdateParkDTO, token: string): Promise<Park> {
    const res = await fetch(`${API_URL}/${id}`, {
        method: 'PUT',
        headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(data),
    });
    if (!res.ok) throw new Error('Error al actualizar parque');
    return res.json() as Promise<Park>;
}

export async function deletePark(id: string, token: string): Promise<void> {
    const res = await fetch(`${API_URL}/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) throw new Error('Error al eliminar parque');
} 