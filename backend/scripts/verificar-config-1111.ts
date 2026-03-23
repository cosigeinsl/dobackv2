/**
 * Verifica que no haya VehicleConfiguration especial para el 11.11
 * que pudiera explicar las incidencias elevadas.
 * Uso: npx ts-node --transpile-only scripts/verificar-config-1111.ts
 */
import * as dotenv from 'dotenv';
import * as path from 'path';
dotenv.config({ path: path.join(__dirname, '../.env') });
dotenv.config({ path: path.join(__dirname, '../../.env') });

import { prisma } from '../src/lib/prisma';

const VEHICLE_ID_1111 = '8d4b386b-1a6e-4365-a46b-cb5ba5c90c47';

async function main() {
  const config = await prisma.vehicleConfiguration.findUnique({
    where: { vehicleId: VEHICLE_ID_1111 }
  });
  if (!config) {
    console.log('✅ No existe VehicleConfiguration para el 11.11');
    console.log('   → No hay configuración especial que pueda inflar incidentes');
    return;
  }
  console.log('VehicleConfiguration encontrada para 11.11:');
  console.log(JSON.stringify(config, null, 2));
  if (config.stabilityThresholds && typeof config.stabilityThresholds === 'object') {
    const st = config.stabilityThresholds as Record<string, unknown>;
    if (st.sensorAnomalyMitigation || st.siSmoothingWindow || st.grave || st.leve || st.moderada) {
      console.log('\n⚠️ stabilityThresholds tiene valores que podrían afectar al detector');
    }
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
