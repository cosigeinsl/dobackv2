-- Crear tabla para KPIs avanzados
CREATE TABLE "AdvancedVehicleKPI" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "vehicleId" TEXT NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "organizationId" TEXT NOT NULL,
    
    -- Estados básicos (en minutos)
    "tiempoEnParque" INTEGER NOT NULL DEFAULT 0,
    "tiempoEnTaller" INTEGER NOT NULL DEFAULT 0,
    "tiempoFueraParque" INTEGER NOT NULL DEFAULT 0,
    "tiempoEnZonaSensible" INTEGER NOT NULL DEFAULT 0,
    
    -- Estados con rotativo (en minutos)
    "tiempoEnParqueConRotativo" INTEGER NOT NULL DEFAULT 0,
    "tiempoEnParqueSinRotativo" INTEGER NOT NULL DEFAULT 0,
    "tiempoFueraParqueConRotativo" INTEGER NOT NULL DEFAULT 0,
    "tiempoFueraParqueSinRotativo" INTEGER NOT NULL DEFAULT 0,
    "tiempoEnTallerConRotativo" INTEGER NOT NULL DEFAULT 0,
    "tiempoEnTallerSinRotativo" INTEGER NOT NULL DEFAULT 0,
    
    -- Eventos por tipo
    "eventosCriticos" INTEGER NOT NULL DEFAULT 0,
    "eventosPeligrosos" INTEGER NOT NULL DEFAULT 0,
    "eventosModerados" INTEGER NOT NULL DEFAULT 0,
    "eventosLeves" INTEGER NOT NULL DEFAULT 0,
    
    -- Eventos por ubicación
    "eventosCriticosEnParque" INTEGER NOT NULL DEFAULT 0,
    "eventosCriticosFueraParque" INTEGER NOT NULL DEFAULT 0,
    "eventosCriticosEnTaller" INTEGER NOT NULL DEFAULT 0,
    "eventosPeligrososEnParque" INTEGER NOT NULL DEFAULT 0,
    "eventosPeligrososFueraParque" INTEGER NOT NULL DEFAULT 0,
    "eventosPeligrososEnTaller" INTEGER NOT NULL DEFAULT 0,
    
    -- Velocidad
    "tiempoExcediendoVelocidad" INTEGER NOT NULL DEFAULT 0,
    "tiempoExcediendoVelocidadEnParque" INTEGER NOT NULL DEFAULT 0,
    "tiempoExcediendoVelocidadFueraParque" INTEGER NOT NULL DEFAULT 0,
    "tiempoExcediendoVelocidadEnTaller" INTEGER NOT NULL DEFAULT 0,
    "maxVelocidadAlcanzada" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "velocidadPromedio" DECIMAL(10,2) NOT NULL DEFAULT 0,
    
    -- Detalles de velocidad
    "excesosVelocidadLeves" INTEGER NOT NULL DEFAULT 0,
    "excesosVelocidadModerados" INTEGER NOT NULL DEFAULT 0,
    "excesosVelocidadGraves" INTEGER NOT NULL DEFAULT 0,
    "excesosVelocidadMuyGraves" INTEGER NOT NULL DEFAULT 0,
    
    -- Estadísticas adicionales
    "totalPuntosGPS" INTEGER NOT NULL DEFAULT 0,
    "totalTiempo" INTEGER NOT NULL DEFAULT 0,
    "distanciaRecorrida" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "tiempoEnMovimiento" INTEGER NOT NULL DEFAULT 0,
    "tiempoDetenido" INTEGER NOT NULL DEFAULT 0,
    
    -- Claves operativas (compatibilidad)
    "clave2Minutes" INTEGER NOT NULL DEFAULT 0,
    "clave5Minutes" INTEGER NOT NULL DEFAULT 0,
    "outOfParkMinutes" INTEGER NOT NULL DEFAULT 0,
    "timeInWorkshop" INTEGER NOT NULL DEFAULT 0,
    "eventsHigh" INTEGER NOT NULL DEFAULT 0,
    "eventsModerate" INTEGER NOT NULL DEFAULT 0,
    
    -- Metadatos
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "calculatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "isValid" BOOLEAN NOT NULL DEFAULT true,
    "calculationVersion" TEXT NOT NULL DEFAULT '1.0',
    
    CONSTRAINT "AdvancedVehicleKPI_pkey" PRIMARY KEY ("id")
);

-- Crear índices para optimizar consultas
CREATE INDEX "AdvancedVehicleKPI_vehicleId_date_idx" ON "AdvancedVehicleKPI"("vehicleId", "date");
CREATE INDEX "AdvancedVehicleKPI_organizationId_date_idx" ON "AdvancedVehicleKPI"("organizationId", "date");
CREATE INDEX "AdvancedVehicleKPI_date_idx" ON "AdvancedVehicleKPI"("date");
CREATE INDEX "AdvancedVehicleKPI_calculatedAt_idx" ON "AdvancedVehicleKPI"("calculatedAt");

-- Crear restricción única para evitar duplicados
CREATE UNIQUE INDEX "AdvancedVehicleKPI_vehicleId_date_unique" ON "AdvancedVehicleKPI"("vehicleId", "date");

-- Agregar foreign key constraints
ALTER TABLE "AdvancedVehicleKPI" ADD CONSTRAINT "AdvancedVehicleKPI_vehicleId_fkey" FOREIGN KEY ("vehicleId") REFERENCES "Vehicle"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "AdvancedVehicleKPI" ADD CONSTRAINT "AdvancedVehicleKPI_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;