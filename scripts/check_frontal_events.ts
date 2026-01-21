import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

(async () => {
    const stats = await prisma.$queryRaw<Array<{ total: bigint; frontales: bigint }>>`
        SELECT 
            COUNT(*) as total,
            COUNT(CASE WHEN type LIKE '%FRONTAL%' THEN 1 END) as frontales
        FROM stability_events;
    `;
    
    console.log('📊 Eventos en base de datos:');
    console.log(`   Total: ${Number(stats[0].total).toLocaleString()}`);
    console.log(`   Frontales: ${Number(stats[0].frontales).toLocaleString()}`);
    
    if (Number(stats[0].frontales) > 0) {
        const examples = await prisma.$queryRaw<Array<{ type: string; severity: string; timestamp: Date }>>`
            SELECT type, severity, timestamp
            FROM stability_events
            WHERE type LIKE '%FRONTAL%'
            ORDER BY timestamp DESC
            LIMIT 5;
        `;
        
        console.log('\n📋 Ejemplos de eventos frontales:');
        examples.forEach((e, i) => {
            console.log(`   ${i + 1}. ${e.type} - ${e.severity} - ${e.timestamp.toISOString()}`);
        });
    }
    
    await prisma.$disconnect();
    process.exit(0);
})();
