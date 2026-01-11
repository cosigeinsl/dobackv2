/**
 * Script para verificar qué sistema de ingestion está siendo usado
 */

console.log('🔍 VERIFICACIÓN DEL SISTEMA DE INGESTION');
console.log('========================================');

// Verificar endpoints disponibles
const endpointsToCheck = [
    '/api/ingestion/summary',          // Sistema ANTIGUO
    '/api/ingestion/jobs',             // Sistema ANTIGUO
    '/api/ingestion/dashboard/summary', // Sistema ANTIGUO (dashboard)
    '/api/ingestion/dashboard/status',  // Sistema ANTIGUO (dashboard)
    '/api/automatic-upload/status',    // Sistema NUEVO
    '/api/automatic-upload/process-pending', // Sistema NUEVO
];

console.log('\n📡 Verificando endpoints disponibles...');

endpointsToCheck.forEach(async (endpoint) => {
    try {
        const response = await fetch(`http://localhost:9998${endpoint}`, {
            method: 'GET',
            headers: {
                'Authorization': localStorage.getItem('auth_token') ? `Bearer ${localStorage.getItem('auth_token')}` : '',
                'Content-Type': 'application/json'
            }
        });

        if (response.ok) {
            console.log(`   ✅ ${endpoint} - DISPONIBLE`);
        } else if (response.status === 401) {
            console.log(`   🔒 ${endpoint} - REQUIERE AUTENTICACIÓN`);
        } else {
            console.log(`   ❌ ${endpoint} - ERROR ${response.status}`);
        }
    } catch (error) {
        console.log(`   🚫 ${endpoint} - NO DISPONIBLE (${error.message})`);
    }
});

console.log('\n📊 INTERPRETACIÓN:');
console.log('   • Si /api/ingestion/* funcionan → Sistema ANTIGUO (correcto)');
console.log('   • Si /api/automatic-upload/* funcionan → Sistema NUEVO (problemas)');
console.log('   • La página actual debería usar SOLO el sistema antiguo');

console.log('\n🔧 RECOMENDACIONES:');
console.log('   1. Verificar que la página use IngestionStatusDashboard (sistema antiguo)');
console.log('   2. Verificar que use SingleSessionUpload para subida');
console.log('   3. Verificar que use IngestionDashboard para gestión');