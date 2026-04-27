import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

const VEHICLE_11_11_ID = "8d4b386b-1a6e-4365-a46b-cb5ba5c90c47";

async function fixDoback024() {
  try {
    console.log("🔍 Fetching vehicle 11.11 (DOBACK024)...");
    const vehicle = await prisma.vehicle.findUnique({
      where: { id: VEHICLE_11_11_ID },
      include: { Organization: true },
    });

    if (!vehicle) {
      console.log("❌ Vehicle 11.11 not found");
      return;
    }

    console.log(`✅ Found: ${vehicle.name} (org: ${vehicle.Organization?.name || 'N/A'})`);

    // Check if VehicleConfiguration exists
    const config = await prisma.vehicleConfiguration.findUnique({
      where: { vehicleId: VEHICLE_11_11_ID },
    });

    if (!config) {
      console.log("❌ VehicleConfiguration does not exist for vehicle 11.11");
      return;
    }

    console.log("✅ VehicleConfiguration found");
    console.log("Current stabilityThresholds:", JSON.stringify(config.stabilityThresholds, null, 2));

    // Merge siSmoothingWindow and sensorAnomalyMitigation into stabilityThresholds
    const currentThresholds = (config.stabilityThresholds as Record<string, unknown>) || {};
    const updatedThresholds = {
      ...currentThresholds,
      siSmoothingWindow: 5,
      sensorAnomalyMitigation: "always", // 'auto' | 'always' | 'never'
    };

    console.log("🔧 Updating stabilityThresholds with sensor anomaly mitigation...");
    const updated = await prisma.vehicleConfiguration.update({
      where: { vehicleId: VEHICLE_11_11_ID },
      data: {
        stabilityThresholds: updatedThresholds,
        updatedAt: new Date(),
      },
    });

    console.log("✅ VehicleConfiguration updated:");
    console.log(JSON.stringify(updated.stabilityThresholds, null, 2));
  } catch (error) {
    console.error("❌ Error:", error);
  } finally {
    await prisma.$disconnect();
  }
}

fixDoback024();
