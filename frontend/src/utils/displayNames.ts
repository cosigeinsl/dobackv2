/**
 * Helpers de display para anonimización (Modo Feria).
 * NUNCA usar vehicle.name, park.name o driver.name directamente en UI cuando anonymize=true.
 */

/** Hash estable para generar números a partir de id */
function stableHash(id: string): number {
  let h = 0;
  for (let i = 0; i < id.length; i++) {
    const c = id.charCodeAt(i);
    h = (h << 5) - h + c;
    h = h & h;
  }
  return Math.abs(h);
}

/**
 * Obtiene el nombre de display de un vehículo.
 * Si anonymize: extrae número final (DOBACK028 → 28) → "DEMO28"; si no hay número, usa hash(id).
 */
export function getVehicleDisplayName(
  vehicle: { id: string; name?: string | null },
  anonymize: boolean
): string {
  const name = vehicle.name ?? '';
  if (!anonymize) return name || vehicle.id;
  const match = name.match(/(\d+)$/);
  const num = match ? parseInt(match[1], 10) : stableHash(vehicle.id) % 1000;
  return `DEMO${num}`;
}

/**
 * Obtiene el nombre de display de un parque.
 * Si anonymize: "Parque A", "Parque B", etc. (index 0-based).
 * Para índice estable, pasar la lista ordenada por id y el índice.
 */
export function getParkDisplayName(
  park: { id: string; name?: string | null },
  anonymize: boolean,
  index?: number
): string {
  const name = park.name ?? '';
  if (!anonymize) return name || park.id;
  const i = index ?? stableHash(park.id) % 26;
  return `Parque ${String.fromCharCode(65 + (i % 26))}`;
}

/**
 * Obtiene el nombre de display de un conductor.
 * Si anonymize: "Conductor 01", "Conductor 02", etc. (index 0-based).
 */
export function getDriverDisplayName(
  driver: { id: string; name?: string | null },
  anonymize: boolean,
  index?: number
): string {
  const name = driver.name ?? '';
  if (!anonymize) return name || driver.id;
  const i = index ?? stableHash(driver.id) % 1000;
  return `Conductor ${String(i + 1).padStart(2, '0')}`;
}
