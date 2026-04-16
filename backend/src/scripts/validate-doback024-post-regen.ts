import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

const VEHICLE_11_11_ID = "8d4b386b-1a6e-4365-a46b-cb5ba5c90c47";
const VEHICLE_11_30_ID = "f869eaf9-8c5d-4afb-949a-e1008116778c";

async function validateFix() {
  console.log("\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
  console.log("🔍 DOBACK024 Fix Validation - POST-REGENERATION");
  console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n");

  try {
    // 1. Verify VehicleConfiguration has the fix applied
    console.log("Step 1: Checking VehicleConfiguration...");
    const config = await prisma.vehicleConfiguration.findUnique({
      where: { vehicleId: VEHICLE_11_11_ID },
    });

    if (!config) {
      console.log("❌ FAILED: VehicleConfiguration for vehicle 11.11 not found");
      return;
    }

    const thresholds = config.stabilityThresholds as Record<string, unknown>;
    const hasFixApplied =
      thresholds.siSmoothingWindow === 5 &&
      (thresholds.sensorAnomalyMitigation === "always" || 
       thresholds.sensorAnomalyMitigation === true);

    if (!hasFixApplied) {
      console.log("❌ FAILED: Fix not applied in stabilityThresholds");
      console.log(`   siSmoothingWindow: ${thresholds.siSmoothingWindow} (expected 5)`);
      console.log(`   sensorAnomalyMitigation: ${thresholds.sensorAnomalyMitigation} (expected "always" or true)`);
      return;
    }

    console.log("✅ Fix verified in VehicleConfiguration:");
    console.log(`   - siSmoothingWindow: ${thresholds.siSmoothingWindow}`);
    console.log(`   - sensorAnomalyMitigation: ${thresholds.sensorAnomalyMitigation}\n`);

    // 2. Get vehicles for comparison
    console.log("Step 2: Fetching vehicles 11.11 and 11.30...");
    const vehicles = await prisma.vehicle.findMany({
      where: {
        id: { in: [VEHICLE_11_11_ID, VEHICLE_11_30_ID] },
      },
      select: {
        id: true,
        name: true,
        Organization: { select: { name: true } },
      },
    });

    console.log(`✅ Found ${vehicles.length} vehicles:`);
    vehicles.forEach(v => 
      console.log(`   - ${v.name} (${v.id}) - ${v.Organization?.name}`)
    );
    console.log();

    // 3. Count stability events (AFTER regeneration)
    console.log("Step 3: Counting stability events (POST-regeneration)...");
    const eventCounts = await Promise.all(
      [VEHICLE_11_11_ID, VEHICLE_11_30_ID].map(async (vehicleId) => {
        const sessions = await prisma.session.findMany({
          where: { vehicleId },
          select: { id: true },
        });

        const sessionIds = sessions.map(s => s.id);

        if (sessionIds.length === 0) {
          return { vehicleId, sessionCount: 0, eventCount: 0 };
        }

        // Count distinct stability_events (session_id is text, not uuid)
        const result = await prisma.$queryRaw<Array<{ count: bigint }>>`
          SELECT COUNT(*) as count
          FROM stability_events
          WHERE session_id = ANY(${sessionIds}::text[])
        `;

        const totalCount = Number(result[0]?.count || 0);

        return {
          vehicleId,
          sessionCount: sessions.length,
          eventCount: totalCount,
        };
      })
    );

    console.log("✅ Event counts (POST-regeneration):");
    const counts11_11 = eventCounts[0];
    const counts11_30 = eventCounts[1];

    console.log(`   - Vehicle 11.11: ${counts11_11.eventCount} events across ${counts11_11.sessionCount} sessions`);
    console.log(`   - Vehicle 11.30: ${counts11_30.eventCount} events across ${counts11_30.sessionCount} sessions`);

    const ratio = counts11_30.eventCount > 0 
      ? counts11_11.eventCount / counts11_30.eventCount 
      : counts11_11.eventCount;

    console.log(`   - Ratio 11.11/11.30: ${ratio.toFixed(2)}x\n`);

    // 4. Validation criteria
    console.log("Step 4: Validation Criteria...");
    const isFixed = ratio < 1.5; // Should be closer to 1.0x (same as other vehicles)

    if (isFixed) {
      console.log("✅ SUCCESS: Event ratio is normalized!");
      console.log(`   Expected: ~1.0x (same as 11.30)`);
      console.log(`   Actual: ${ratio.toFixed(2)}x`);
      console.log(`   Status: FIXED ✓`);
    } else {
      console.log("⚠️  WARNING: Event ratio is still elevated");
      console.log(`   Expected: ~1.0x (same as 11.30)`);
      console.log(`   Actual: ${ratio.toFixed(2)}x`);
      console.log(`   Status: Still has ${(ratio - 1.0).toFixed(2)}x more events than expected`);
    }

    console.log("\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
    console.log(isFixed ? "✅ VALIDATION PASSED" : "⚠️  VALIDATION INCOMPLETE");
    console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n");

  } catch (error) {
    console.error("❌ Error:", error);
  } finally {
    await prisma.$disconnect();
  }
}

validateFix();
