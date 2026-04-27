import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  try {
    console.log('🔍 Checking VehicleConfiguration for vehicleId 24 (DOBACK024)...');
    
    const vehicleConfig = await prisma.vehicleConfiguration.findUnique({
      where: { vehicleId: 24 }
    });
    
    if (vehicleConfig) {
      console.log('✅ VehicleConfiguration found:', vehicleConfig);
    } else {
      console.log('❌ No VehicleConfiguration found for vehicleId 24');
      console.log('📝 Creating VehicleConfiguration with sensor anomaly mitigation...');
      
      const newConfig = await prisma.vehicleConfiguration.create({
        data: {
          vehicleId: 24,
          siSmoothingWindow: 5,
          sensorAnomalyMitigation: true,
          createdAt: new Date(),
          updatedAt: new Date()
        }
      });
      
      console.log('✅ VehicleConfiguration created:', newConfig);
    }
  } catch (error) {
    console.error('❌ Error checking/creating VehicleConfiguration:', error);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

main();