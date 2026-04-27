// Minimal seed script for VehicleConfiguration only
import { PrismaClient } from '@prisma/client'

const prisma = new PrismaClient()

async function main() {
  // Create VehicleConfiguration for 11.11 (DOBACK024) to enable sensor anomaly mitigation
  // This will apply siSmoothingWindow: 5 and sensorAnomalyMitigation: true
  try {
    await prisma.vehicleConfiguration.upsert({
      where: { vehicleId: 24 },
      update: {
        siSmoothingWindow: 5,
        sensorAnomalyMitigation: true,
        updatedAt: new Date()
      },
      create: {
        vehicleId: 24,
        siSmoothingWindow: 5,
        sensorAnomalyMitigation: true,
        createdAt: new Date(),
        updatedAt: new Date()
      }
    })
    
    console.log('✅ VehicleConfiguration for DOBACK024 (vehicleId 24) created/updated')
  } catch (error) {
    console.error('❌ Error creating VehicleConfiguration:', error)
    throw error
  }
}

main()
  .then(async () => {
    await prisma.$disconnect()
    process.exit(0)
  })
  .catch(async (error) => {
    console.error('❌ Seed failed:', error)
    await prisma.$disconnect()
    process.exit(1)
  })