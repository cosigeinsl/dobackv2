const { PrismaClient } = require('@prisma/client');
const { logger } = require('./utils/logger');
const path = require('path');
const prisma = new PrismaClient();

async function setupDailyProcessing() {
    try {
        logger.info('🚀 Configurando sistema de procesamiento diario automático...');

        // Verificar conexión a la base de datos
        logger.info('📡 Verificando conexión a la base de datos...');
        await prisma.$connect();
        logger.info('✅ Conexión a la base de datos establecida');

        // 1. Verificar que existe la organización CMadrid
        let organization = await prisma.organization.findFirst({
            where: {
                name: {
                    contains: 'CMadrid',
                    mode: 'insensitive'
                }
            }
        });

        if (!organization) {
            logger.info('📋 Creando organización CMadrid...');
            organization = await prisma.organization.create({
                data: {
                    name: 'CMadrid',
                    apiKey: 'cmadrid-api-key-' + Date.now()
                }
            });
            logger.info('✅ Organización CMadrid creada:', organization.id);
        } else {
            logger.info('✅ Organización CMadrid encontrada:', organization.id);
        }

        // 2. Verificar que existen los vehículos
        const vehicleIds = ['doback022', 'doback023', 'doback024', 'doback025', 'doback027', 'doback028'];
        const vehicles = [];

        for (const vehicleId of vehicleIds) {
            let vehicle = await prisma.vehicle.findFirst({
                where: {
                    id: vehicleId,
                    organizationId: organization.id
                }
            });

            if (!vehicle) {
                logger.info(`📋 Creando vehículo ${vehicleId}...`);
                vehicle = await prisma.vehicle.create({
                    data: {
                        id: vehicleId,
                        name: `Vehículo ${vehicleId}`,
                        organizationId: organization.id,
                        active: true,
                        type: 'BOMBERO',
                        plate: `PL-${vehicleId}`,
                        model: 'Doback',
                        year: 2025
                    }
                });
                logger.info(`✅ Vehículo ${vehicleId} creado`);
            } else {
                logger.info(`✅ Vehículo ${vehicleId} encontrado`);
            }

            vehicles.push(vehicle);
        }

        // 3. Verificar estructura de directorios
        const fs = require('fs');
        const basePath = path.join(process.cwd(), 'backend/data/datosDoback/CMadrid');
        
        logger.info(`📁 Verificando estructura de directorios en: ${basePath}`);

        for (const vehicle of vehicles) {
            const vehiclePath = path.join(basePath, vehicle.id);
            
            if (!fs.existsSync(vehiclePath)) {
                logger.info(`📁 Creando directorio para vehículo ${vehicle.id}...`);
                fs.mkdirSync(vehiclePath, { recursive: true });
                
                // Crear subdirectorios
                const subdirs = ['CAN', 'estabilidad', 'GPS', 'ROTATIVO'];
                for (const subdir of subdirs) {
                    const subdirPath = path.join(vehiclePath, subdir);
                    if (!fs.existsSync(subdirPath)) {
                        fs.mkdirSync(subdirPath, { recursive: true });
                        logger.info(`  📁 Creado subdirectorio: ${subdir}`);
                    }
                }
            } else {
                logger.info(`✅ Directorio del vehículo ${vehicle.id} existe`);
            }
        }

        // 4. Crear usuario administrador si no existe
        const adminEmail = 'admin@cmadrid.com';
        let adminUser = await prisma.user.findUnique({
            where: { email: adminEmail }
        });

        if (!adminUser) {
            logger.info('👤 Creando usuario administrador...');
            const bcrypt = require('bcrypt');
            const hashedPassword = await bcrypt.hash('admin123', 10);

            adminUser = await prisma.user.create({
                data: {
                    email: adminEmail,
                    name: 'Administrador CMadrid',
                    password: hashedPassword,
                    role: 'ADMIN',
                    organizationId: organization.id,
                    status: 'ACTIVE'
                }
            });
            logger.info('✅ Usuario administrador creado:', adminEmail);
        } else {
            logger.info('✅ Usuario administrador existe:', adminEmail);
        }

        // 5. Mostrar resumen de configuración
        logger.info('\n🎉 Configuración completada exitosamente!');
        logger.info('\n📊 Resumen:');
        logger.info(`  - Organización: ${organization.name} (${organization.id})`);
        logger.info(`  - Vehículos configurados: ${vehicles.length}`);
        logger.info(`  - Usuario admin: ${adminEmail} / admin123`);
        logger.info(`  - Ruta de datos: ${basePath}`);
        
        logger.info('\n🔧 Próximos pasos:');
        logger.info('  1. Reiniciar el servidor backend');
        logger.info('  2. El servicio de procesamiento diario se iniciará automáticamente');
        logger.info('  3. Procesará datos todos los días a las 2:00 AM');
        logger.info('  4. Usar /api/independent para procesamiento manual');
        logger.info('  5. Usar /api/daily-processing para monitoreo');

    } catch (error) {
        logger.error('❌ Error en la configuración:', error);
        throw error;
    } finally {
        await prisma.$disconnect();
    }
}

// Ejecutar si es llamado directamente
if (require.main === module) {
    setupDailyProcessing()
        .then(() => {
            logger.info('\n✅ Configuración finalizada');
            process.exit(0);
        })
        .catch((error) => {
            logger.error('\n💥 Error en la configuración:', error);
            process.exit(1);
        });
}

module.exports = { setupDailyProcessing };
