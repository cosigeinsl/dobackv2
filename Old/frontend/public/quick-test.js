// Script rápido de pruebas - Copiar y pegar en consola del navegador
(async function() {
    console.log('🚀 Iniciando pruebas rápidas de DobackSoft V3');
    
    // 1. Intentar login
    console.log('🔐 [1] Login...');
    const emailInput = document.querySelector('input[type="email"], input[autocomplete="email"]');
    const passwordInput = document.querySelector('input[type="password"]');
    const submitBtn = document.querySelector('button[type="submit"]');
    
    if (emailInput && passwordInput && submitBtn) {
        emailInput.value = 'antoniohermoso92@manager.com';
        passwordInput.value = 'password123';
        emailInput.dispatchEvent(new Event('input', { bubbles: true }));
        passwordInput.dispatchEvent(new Event('input', { bubbles: true }));
        await new Promise(r => setTimeout(r, 500));
        submitBtn.click();
        console.log('✅ Formulario enviado, esperando login...');
        await new Promise(r => setTimeout(r, 5000));
    }
    
    // 2. Verificar si estamos logueados
    const token = localStorage.getItem('auth_token');
    if (!token) {
        console.error('❌ No hay token. Por favor, haz login manualmente primero.');
        return;
    }
    console.log('✅ Autenticado!');
    
    // 3. Lista de páginas a probar
    const pages = [
        '/dashboard', '/dashboard?tab=0', '/dashboard?tab=1', '/dashboard?tab=2',
        '/dashboard?tab=3', '/dashboard?tab=4', '/stability', '/telemetry',
        '/ai', '/geofences', '/upload', '/reports', '/operations'
    ];
    
    const results = [];
    
    // 4. Probar cada página
    for (const page of pages) {
        console.log(`\n🔍 Probando: ${page}`);
        const start = performance.now();
        
        window.location.href = window.location.origin + page;
        await new Promise(r => setTimeout(r, 5000));
        
        const loadTime = performance.now() - start;
        const hasContent = document.body.innerText.length > 500;
        const hasErrors = document.body.innerText.match(/error|Error|ERROR/i);
        
        results.push({
            page,
            loadTime: Math.round(loadTime),
            hasContent,
            hasErrors: !!hasErrors,
            status: hasContent ? 'OK' : 'ERROR'
        });
        
        console.log(`  ${hasContent ? '✅' : '❌'} ${Math.round(loadTime)}ms`);
        
        await new Promise(r => setTimeout(r, 2000));
    }
    
    // 5. Mostrar resultados
    console.log('\n📊 RESUMEN:');
    console.table(results);
    
    return results;
})();
