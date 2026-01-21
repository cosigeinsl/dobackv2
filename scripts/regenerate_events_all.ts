/**
 * Script para regenerar eventos con detección frontal
 * Obtiene automáticamente el organizationId y regenera eventos
 */

import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function regenerateAllEvents(limit?: number) {
    console.log('🔄 Regenerando eventos con detección frontal...\n');

    try {
        await prisma.$connect();
        console.log('✅ Conectado a base de datos\n');

        // Obtener primera organización
        const org = await prisma.organization.findFirst({
            select: { id: true, name: true }
        });

        if (!org) {
            console.error('❌ No se encontró ninguna organización');
            return;
        }

        console.log(`📊 Organización: ${org.name} (${org.id})\n`);

        // Obtener sesiones con eventos
        let query = `
            SELECT DISTINCT s.id, s."startTime"
            FROM "Session" s
            INNER JOIN stability_events e ON e.session_id = s.id
            WHERE s."organizationId" = '${org.id}'
            ORDER BY s."startTime" DESC
        `;
        
        if (limit) {
            query += ` LIMIT ${limit}`;
        }

        const sessions = await prisma.$queryRawUnsafe<Array<{
            id: string;
            startTime: Date;
        }>>(query);

        console.log(`📊 Sesiones encontradas: ${sessions.length}\n`);

        if (sessions.length === 0) {
            console.log('ℹ️ No hay sesiones con eventos para regenerar');
            return;
        }

        // Importar detector desde backend
        const path = require('path');
        const fs = require('fs');
        const backendPath = path.join(process.cwd(), 'backend', 'src', 'services', 'EventDetectorWithGPS.ts');
        
        // Usar require con ts-node
        const modulePath = path.resolve(backendPath);
        delete require.cache[modulePath];
        
        // Ejecutar script del backend directamente
        const { execSync } = require('child_process');
        const scriptPath = path.join(process.cwd(), 'backend', 'src', 'scripts', 'regenerar-datos-sesiones.ts');
        
        console.log('🔄 Ejecutando script de regeneración del backend...\n');
        
        const cmd = `npx ts-node "${scriptPath}" "${org.id}" --force --only-events ${limit ? `--limit=${limit}` : ''}`;
        console.log(`Comando: ${cmd}\n`);
        
        execSync(cmd, { 
            stdio: 'inherit',
            cwd: path.join(process.cwd(), 'backend')
        });

    } catch (error: any) {
        console.error('❌ Error:', error.message);
        console.error(error);
    } finally {
        await prisma.$disconnect();
        process.exit(0);
    }
}

// Parsear argumentos
const args = process.argv.slice(2);
const limitArg = args.find(arg => arg.startsWith('--limit='));
const limit = limitArg ? parseInt(limitArg.split('=')[1]) : undefined;

regenerateAllEvents(limit).catch(console.error);
