/**
 * Script para limpiar la caché de autenticación local
 * Útil cuando hay problemas con roles desactualizados
 */

console.log('🧹 Limpiando caché de autenticación...');

// Limpiar localStorage relacionado con autenticación
const keysToRemove = [
    'auth_token',
    'refresh_token',
    'auth_user'
];

keysToRemove.forEach(key => {
    if (localStorage.getItem(key)) {
        localStorage.removeItem(key);
        console.log(`✅ Removido: ${key}`);
    } else {
        console.log(`ℹ️ No encontrado: ${key}`);
    }
});

// Limpiar cualquier otro dato relacionado
const allKeys = Object.keys(localStorage);
allKeys.forEach(key => {
    if (key.includes('auth') || key.includes('token') || key.includes('user')) {
        localStorage.removeItem(key);
        console.log(`🧽 Removido adicional: ${key}`);
    }
});

console.log('\n🎉 Caché de autenticación limpiado completamente');
console.log('🔄 Ahora haz login de nuevo para obtener datos frescos del servidor');

console.log('\n📋 Pasos a seguir:');
console.log('1. Cerrar esta ventana/terminal');
console.log('2. Ir al navegador y hacer logout');
console.log('3. Hacer login de nuevo');
console.log('4. Verificar que aparezca tu rol correcto');