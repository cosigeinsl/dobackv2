/**
 * Estado en memoria del modo mantenimiento del sistema.
 * Por defecto usa MAINTENANCE_MODE en .env; los admins pueden cambiarlo desde la UI.
 */

const defaultFromEnv =
  process.env.MAINTENANCE_MODE === 'true' || process.env.MAINTENANCE_MODE === '1';

let maintenanceModeEnabled = defaultFromEnv;

export function getMaintenanceMode(): boolean {
  return maintenanceModeEnabled;
}

export function setMaintenanceMode(enabled: boolean): void {
  maintenanceModeEnabled = enabled;
}
