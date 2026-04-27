/**
 * Script de diagnóstico para problemas de autenticación
 * Muestra el estado actual del localStorage y verifica conectividad
 */

console.log('🔍 DIAGNÓSTICO DE AUTENTICACIÓN');
console.log('================================');

// 1. Verificar localStorage
console.log('\n1. 📦 LOCALSTORAGE:');
const authToken = localStorage.getItem('auth_token');
const refreshToken = localStorage.getItem('auth_token');
const authUser = localStorage.getItem('auth_user');

console.log('   auth_token:', authToken ? `${authToken.substring(0, 20)}...` : '❌ No encontrado');
console.log('   refresh_token:', refreshToken ? `${refreshToken.substring(0, 20)}...` : '❌ No encontrado');
console.log('   auth_user:', authUser ? '✅ Presente' : '❌ No encontrado');

if (authUser) {
    try {
        const userData = JSON.parse(authUser);
        console.log('   👤 Usuario parseado:', {
            id: userData.id,
            email: userData.email,
            role: userData.role,
            organizationId: userData.organizationId
        });
    } catch (e) {
        console.log('   ❌ Error parseando usuario:', e.message);
    }
}

// 2. Verificar conectividad con backend
console.log('\n2. 🌐 CONECTIVIDAD BACKEND:');
console.log('   Backend URL esperado: http://localhost:9998');
console.log('   Intentando conectar...');

// Función para probar conectividad
async function testConnectivity() {
    try {
        const response = await fetch('http://localhost:9998/api/auth/verify', {
            method: 'GET',
            headers: {
                'Authorization': authToken ? `Bearer ${authToken}` : '',
                'Content-Type': 'application/json'
            }
        });

        if (response.ok) {
            const data = await response.json();
            console.log('   ✅ Backend responde correctamente');
            console.log('   📊 Respuesta:', data);
        } else {
            console.log('   ❌ Backend responde con error:', response.status, response.statusText);
        }
    } catch (error) {
        console.log('   ❌ Error de conexión:', error.message);
        console.log('   💡 Verifica que el backend esté ejecutándose en http://localhost:9998');
    }
}

testConnectivity();

// 3. Mostrar instrucciones
console.log('\n3. 🛠️ INSTRUCCIONES:');
console.log('   - Si localStorage está vacío: Haz login nuevamente');
console.log('   - Si el rol es null/undefined: Usa "Actualizar Perfil" en la página de error');
console.log('   - Si hay error de conexión: Verifica que el backend esté corriendo');

console.log('\n4. 🔄 PRÓXIMOS PASOS:');
console.log('   1. Abre la consola del navegador (F12)');
console.log('   2. Ve a la página /ingestion');
console.log('   3. Revisa los logs de la consola para más detalles');
console.log('   4. Si aún no funciona, ejecuta: node scripts/clear-auth-cache.js');