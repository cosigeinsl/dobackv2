/**
 * Endpoints centralizados para dobacksoft-next.
 * Sobrescribir con variables de entorno VITE_* en producción.
 */
const API_BASE = import.meta.env.VITE_API_URL ?? 'http://localhost:9998';
const WS_BASE = import.meta.env.VITE_WS_URL ?? API_BASE.replace(/^http/, 'ws');

export const WS_ENDPOINTS = {
  telemetry: (vehicleId: string) => `${WS_BASE}/telemetry/${vehicleId}`,
};
