import { api } from './api';

const API_URL = '/api/kpis';

export async function getVehicleKPI(vehicleId: string, _token: string, date?: string) {
    const url = date
        ? `${API_URL}/vehicle?vehicleId=${vehicleId}&date=${date}`
        : `${API_URL}/vehicle?vehicleId=${vehicleId}`;
    const res = await api.get(url);
    return res.data;
}

export async function getParkKPI(parkId: string, _token: string, date?: string) {
    const url = date
        ? `${API_URL}/park?parkId=${parkId}&date=${date}`
        : `${API_URL}/park?parkId=${parkId}`;
    const res = await api.get(url);
    return res.data;
}
