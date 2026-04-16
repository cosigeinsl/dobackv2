import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

const VEHICLE_11_11_ID = "8d4b386b-1a6e-4365-a46b-cb5ba5c90c47";

async function fixSofter() {
  console.log("🔧 Applying SOFTER fix for vehicle 11.11...");
  
  const updated = await prisma.vehicleConfiguration.update({
    where: { vehicleId: VEHICLE_11_11_ID },
    data: {
      stabilityThresholds: {
        siSmoothingWindow: 3,
        sensorAnomalyMitigation: "auto",
      },
      updatedAt: new Date(),
    },
  });

  console.log("✅ Fix applied:");
  console.log(JSON.stringify(updated.stabilityThresholds, null, 2));
  
  await prisma.$disconnect();
}

fixSofter();
