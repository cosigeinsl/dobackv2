import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function validateFix() {
  console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
  console.log("🔍 DOBACK024 Fix Validation - E2E");
  console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n");

  try {
    // 1. Check VehicleConfiguration exists
    console.log("Step 1: Checking VehicleConfiguration...");
    const config = await prisma.vehicleConfiguration.findUnique({
      where: { vehicleId: "24" },
    });

    if (!config) {
      console.log("❌ FAILED: VehicleConfiguration for vehicle 24 not found");
      return;
    }

    console.log("✅ VehicleConfiguration exists:");
    console.log(`   - siSmoothingWindow: ${config.siSmoothingWindow}`);
    console.log(`   - sensorAnomalyMitigation: ${config.sensorAnomalyMitigation}\n`);

    // 2. Get vehicles for comparison
    console.log("Step 2: Fetching vehicles 24 (11.11) and 30 (11.30)...");
    const vehicles = await prisma.vehicle.findMany({
      where: {
        id: { in: ["24", "30"] },
      },
      select: {
        id: true,
        name: true,
        organization: { select: { name: true } },
      },
    });

    console.log(`✅ Found ${vehicles.length} vehicles:`);
    vehicles.forEach(v => console.log(`   - ${v.name} (${v.id}) - ${v.organization.name}`));
    console.log();

    // 3. Count stability events (BEFORE regeneration)
    console.log("Step 3: Counting stability events (current state)...");
    const eventCounts = await Promise.all(
      ["24", "30"].map(async (vehicleId) => {
        const sessions = await prisma.session.findMany({
          where: { vehicleId },
          select: { id: true },
        });

        const sessionIds = sessions.map(s => s.id);

        const count = await prisma.$queryRaw<Array<{ count: bigint }>>`
          SELECT COUNT(DISTINCT id) as count
          FROM stability_events
          WHERE "sessionId" = ANY(${sessionIds}::uuid[])
        `;

        const totalCount = Number(count[0]?.count || 0);

        return {
          vehicleId,
          sessionCount: sessions.length,
          eventCount: totalCount,
        };
      })
    );

    console.log("✅ Event counts (BEFORE regeneration):");
    eventCounts.forEach(({ vehicleId, sessionCount, eventCount }) => {
      console.log(`   - Vehicle ${vehicleId}: ${eventCount} events across ${sessionCount} sessions`);
    });

    const ratio = eventCounts[0].eventCount / (eventCounts[1].eventCount || 1);
    console.log(`   - Ratio 24/30: ${ratio.toFixed(2)}x\n`);

    console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
    console.log("✅ Validation Complete");
    console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
    console.log("\n⚠️  Next step: Run regeneration with --force flag");
    console.log("   Command: npm run scripts:regenerate-sessions -- --force --vehicle-id 24");

  } catch (error) {
    console.error("❌ Error:", error);
  } finally {
    await prisma.$disconnect();
  }
}

validateFix();
