/**
 * 🔍 REVISIÓN COMPLETA DE EVENTOS EN BASE DE DATOS
 * 
 * Verifica:
 * 1. Si se están usando los campos nuevos (turn_direction, lateral_accel, etc.)
 * 2. Si los detalles descriptivos se están guardando
 * 3. Si la subcategorización de eventos está funcionando
 * 4. Qué información falta en eventos como DERIVA_PELIGROSA
 */

import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function revisarEventos() {
    console.log('='.repeat(80));
    console.log('🔍 REVISIÓN COMPLETA DE EVENTOS EN BASE DE DATOS');
    console.log('='.repeat(80));

    // 1. Obtener eventos recientes
    const eventos = await prisma.stability_events.findMany({
        where: {
            timestamp: {
                gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) // Últimos 7 días
            }
        },
        select: {
            id: true,
            timestamp: true,
            type: true,
            severity: true,
            turn_direction: true,
            lateral_accel: true,
            longitudinal_accel: true,
            vertical_accel: true,
            angular_velocity: true,
            details: true,
            lat: true,
            lon: true,
            speed: true
        },
        orderBy: { timestamp: 'desc' },
        take: 100
    });

    console.log(`\n📊 Total de eventos analizados: ${eventos.length}`);

    // 2. Análisis de campos nuevos
    console.log(`\n📊 ANÁLISIS DE CAMPOS NUEVOS:`);
    console.log('─'.repeat(80));
    
    const conTurnDirection = eventos.filter(e => e.turn_direction !== null).length;
    const conLateralAccel = eventos.filter(e => e.lateral_accel !== null).length;
    const conLongitudinalAccel = eventos.filter(e => e.longitudinal_accel !== null).length;
    const conVerticalAccel = eventos.filter(e => e.vertical_accel !== null).length;
    const conAngularVelocity = eventos.filter(e => e.angular_velocity !== null).length;

    console.log(`  turn_direction: ${conTurnDirection}/${eventos.length} (${((conTurnDirection/eventos.length)*100).toFixed(1)}%)`);
    console.log(`  lateral_accel: ${conLateralAccel}/${eventos.length} (${((conLateralAccel/eventos.length)*100).toFixed(1)}%)`);
    console.log(`  longitudinal_accel: ${conLongitudinalAccel}/${eventos.length} (${((conLongitudinalAccel/eventos.length)*100).toFixed(1)}%)`);
    console.log(`  vertical_accel: ${conVerticalAccel}/${eventos.length} (${((conVerticalAccel/eventos.length)*100).toFixed(1)}%)`);
    console.log(`  angular_velocity: ${conAngularVelocity}/${eventos.length} (${((conAngularVelocity/eventos.length)*100).toFixed(1)}%)`);

    // 3. Análisis de turn_direction
    if (conTurnDirection > 0) {
        console.log(`\n📊 DISTRIBUCIÓN DE turn_direction:`);
        const distribucion = eventos
            .filter(e => e.turn_direction !== null)
            .reduce((acc, e) => {
                acc[e.turn_direction!] = (acc[e.turn_direction!] || 0) + 1;
                return acc;
            }, {} as Record<string, number>);
        
        Object.entries(distribucion).forEach(([dir, count]) => {
            console.log(`  ${dir}: ${count} (${((count/conTurnDirection)*100).toFixed(1)}%)`);
        });
    }

    // 4. Análisis de tipos de eventos
    console.log(`\n📊 ANÁLISIS DE TIPOS DE EVENTOS:`);
    console.log('─'.repeat(80));
    
    const tipos = new Map<string, number>();
    eventos.forEach(e => {
        const tipo = e.type || 'DESCONOCIDO';
        tipos.set(tipo, (tipos.get(tipo) || 0) + 1);
    });

    console.log(`  Tipos únicos: ${tipos.size}`);
    console.log(`\n  Distribución (top 10):`);
    Array.from(tipos.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 10)
        .forEach(([tipo, count]) => {
            console.log(`    ${tipo}: ${count} (${((count/eventos.length)*100).toFixed(1)}%)`);
        });

    // 5. Análisis de detalles descriptivos
    console.log(`\n📊 ANÁLISIS DE DETALLES DESCRIPTIVOS:`);
    console.log('─'.repeat(80));
    
    const conDescriptiveClassification = eventos.filter(e => {
        const details = e.details as any;
        return details?.descriptiveClassification !== undefined;
    }).length;

    console.log(`  Con descriptiveClassification: ${conDescriptiveClassification}/${eventos.length} (${((conDescriptiveClassification/eventos.length)*100).toFixed(1)}%)`);

    // 6. Análisis de eventos específicos (DERIVA_PELIGROSA, etc.)
    console.log(`\n📊 ANÁLISIS DE EVENTOS ESPECÍFICOS:`);
    console.log('─'.repeat(80));
    
    const eventosDeriva = eventos.filter(e => e.type?.includes('DERIVA_PELIGROSA'));
    const eventosVuelco = eventos.filter(e => e.type?.includes('VUELCO'));
    const eventosAceleracion = eventos.filter(e => e.type?.includes('ACELERACION'));
    const eventosFrenada = eventos.filter(e => e.type?.includes('FRENADA'));

    console.log(`  DERIVA_PELIGROSA: ${eventosDeriva.length}`);
    if (eventosDeriva.length > 0) {
        const muestra = eventosDeriva[0];
        console.log(`    Ejemplo:`);
        console.log(`      turn_direction: ${muestra.turn_direction || 'NULL'}`);
        console.log(`      lateral_accel: ${muestra.lateral_accel || 'NULL'}`);
        console.log(`      angular_velocity: ${muestra.angular_velocity || 'NULL'}`);
        console.log(`      details: ${JSON.stringify(muestra.details, null, 2).substring(0, 200)}...`);
    }

    console.log(`  VUELCO: ${eventosVuelco.length}`);
    if (eventosVuelco.length > 0) {
        const muestra = eventosVuelco[0];
        console.log(`    Ejemplo:`);
        console.log(`      turn_direction: ${muestra.turn_direction || 'NULL'}`);
        console.log(`      lateral_accel: ${muestra.lateral_accel || 'NULL'}`);
        console.log(`      vertical_accel: ${muestra.vertical_accel || 'NULL'}`);
    }

    console.log(`  ACELERACION: ${eventosAceleracion.length}`);
    if (eventosAceleracion.length > 0) {
        const muestra = eventosAceleracion[0];
        console.log(`    Ejemplo:`);
        console.log(`      turn_direction: ${muestra.turn_direction || 'NULL'}`);
        console.log(`      longitudinal_accel: ${muestra.longitudinal_accel || 'NULL'}`);
    }

    console.log(`  FRENADA: ${eventosFrenada.length}`);
    if (eventosFrenada.length > 0) {
        const muestra = eventosFrenada[0];
        console.log(`    Ejemplo:`);
        console.log(`      turn_direction: ${muestra.turn_direction || 'NULL'}`);
        console.log(`      longitudinal_accel: ${muestra.longitudinal_accel || 'NULL'}`);
    }

    // 7. Verificar qué información falta
    console.log(`\n📊 INFORMACIÓN FALTANTE:`);
    console.log('─'.repeat(80));
    
    const problemas: string[] = [];
    
    if (conTurnDirection < eventos.length * 0.9) {
        problemas.push(`⚠️  turn_direction faltante en ${eventos.length - conTurnDirection} eventos (${((1 - conTurnDirection/eventos.length)*100).toFixed(1)}%)`);
    }
    
    if (conLateralAccel < eventos.length * 0.9) {
        problemas.push(`⚠️  lateral_accel faltante en ${eventos.length - conLateralAccel} eventos (${((1 - conLateralAccel/eventos.length)*100).toFixed(1)}%)`);
    }
    
    if (conDescriptiveClassification < eventos.length * 0.9) {
        problemas.push(`⚠️  descriptiveClassification faltante en ${eventos.length - conDescriptiveClassification} eventos (${((1 - conDescriptiveClassification/eventos.length)*100).toFixed(1)}%)`);
    }

    if (problemas.length > 0) {
        problemas.forEach(p => console.log(`  ${p}`));
    } else {
        console.log(`  ✅ Todos los campos están presentes en >90% de los eventos`);
    }

    // 8. Análisis de detalles JSON
    console.log(`\n📊 ANÁLISIS DE DETALLES JSON:`);
    console.log('─'.repeat(80));
    
    const eventosConDetails = eventos.filter(e => e.details !== null);
    console.log(`  Eventos con details: ${eventosConDetails.length}/${eventos.length}`);
    
    if (eventosConDetails.length > 0) {
        const detalles = eventosConDetails.map(e => e.details as any);
        const camposEnDetails = new Set<string>();
        detalles.forEach(d => {
            if (d && typeof d === 'object') {
                Object.keys(d).forEach(k => camposEnDetails.add(k));
            }
        });
        
        console.log(`  Campos encontrados en details:`);
        Array.from(camposEnDetails).sort().forEach(campo => {
            const conCampo = detalles.filter(d => d && d[campo] !== undefined).length;
            console.log(`    ${campo}: ${conCampo}/${eventosConDetails.length} (${((conCampo/eventosConDetails.length)*100).toFixed(1)}%)`);
        });
    }

    // 9. Muestra de evento completo
    if (eventos.length > 0) {
        console.log(`\n📊 MUESTRA DE EVENTO COMPLETO:`);
        console.log('─'.repeat(80));
        const evento = eventos[0];
        console.log(JSON.stringify({
            id: evento.id,
            timestamp: evento.timestamp,
            type: evento.type,
            severity: evento.severity,
            turn_direction: evento.turn_direction,
            lateral_accel: evento.lateral_accel,
            longitudinal_accel: evento.longitudinal_accel,
            vertical_accel: evento.vertical_accel,
            angular_velocity: evento.angular_velocity,
            details: evento.details
        }, null, 2));
    }

    await prisma.$disconnect();
}

revisarEventos().catch(console.error);
