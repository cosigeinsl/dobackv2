/**
 * Script para establecer login automático en el navegador
 * Ejecutar en la consola del navegador después de hacer login manualmente
 * o después de obtener token por API
 */

// Función para establecer token en localStorage
function setupBrowserLogin(token, user) {
    console.log('🔐 Configurando autenticación en el navegador...');
    
    // Guardar token
    localStorage.setItem('auth_token', token);
    localStorage.setItem('refresh_token', token);
    
    // Guardar usuario
    localStorage.setItem('auth_user', JSON.stringify(user));
    
    console.log('✅ Token y usuario guardados en localStorage');
    console.log('Usuario:', user.email);
    console.log('Rol:', user.role);
    
    // Recargar página para que React detecte el cambio
    console.log('🔄 Recargando página...');
    window.location.reload();
}

// Función para hacer login desde el navegador
async function loginFromBrowser(email, password) {
    console.log('🔐 Intentando login desde navegador...');
    
    try {
        const response = await fetch('http://localhost:9998/api/auth/login', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ email, password })
        });
        
        if (!response.ok) {
            throw new Error(`HTTP ${response.status}: ${response.statusText}`);
        }
        
        const data = await response.json();
        
        if (data.data && data.data.token && data.data.user) {
            setupBrowserLogin(data.data.token, data.data.user);
            return true;
        } else {
            console.error('❌ Respuesta inválida:', data);
            return false;
        }
    } catch (error) {
        console.error('❌ Error en login:', error);
        return false;
    }
}

// Exportar funciones
if (typeof window !== 'undefined') {
    window.DobackSoftLogin = {
        setupBrowserLogin,
        loginFromBrowser
    };
    console.log('✅ Funciones de login cargadas. Usa:');
    console.log('  DobackSoftLogin.loginFromBrowser("email", "password")');
    console.log('  DobackSoftLogin.setupBrowserLogin(token, user)');
}
