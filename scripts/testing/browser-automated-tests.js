/**
 * Script de Pruebas Automatizadas desde el Navegador
 * Prueba todas las páginas y funcionalidades de DobackSoft V3
 * 
 * Este script debe ejecutarse desde el navegador (consola del navegador)
 * después de hacer login manualmente
 */

const TEST_CONFIG = {
    baseUrl: 'http://localhost:5174',
    backendUrl: 'http://localhost:9998',
    testTimeout: 10000,
    pages: [
        { path: '/dashboard', name: 'Panel de Control', priority: 'P0' },
        { path: '/dashboard?tab=0', name: 'Panel Principal', priority: 'P0' },
        { path: '/dashboard?tab=1', name: 'Estados y Tiempos', priority: 'P0' },
        { path: '/dashboard?tab=2', name: 'Puntos Negros', priority: 'P0' },
        { path: '/dashboard?tab=3', name: 'Velocidad', priority: 'P0' },
        { path: '/dashboard?tab=4', name: 'Visor Operativo', priority: 'P0' },
        { path: '/stability', name: 'Estabilidad', priority: 'P0' },
        { path: '/telemetry', name: 'Telemetría', priority: 'P0' },
        { path: '/ai', name: 'Inteligencia Artificial', priority: 'P1' },
        { path: '/geofences', name: 'Geofences', priority: 'P1' },
        { path: '/upload', name: 'Subir Archivos', priority: 'P0' },
        { path: '/ingestion', name: 'Ingesta Automática', priority: 'P1' },
        { path: '/operations', name: 'Operaciones', priority: 'P1' },
        { path: '/reports', name: 'Reportes', priority: 'P0' },
        { path: '/alerts', name: 'Alertas', priority: 'P1' },
        { path: '/observability', name: 'Observabilidad', priority: 'P2' },
        { path: '/administration', name: 'Administración', priority: 'P1' },
        { path: '/admin', name: 'Configuración Sistema', priority: 'P1' },
        { path: '/knowledge-base', name: 'Base de Conocimiento', priority: 'P2' }
    ]
};

const testResults = {
    startTime: Date.now(),
    pages: [],
    errors: [],
    warnings: [],
    improvements: []
};

// Función para esperar
const wait = (ms) => new Promise(resolve => setTimeout(resolve, ms));

// Función para probar una página
async function testPage(page) {
    console.log(`\n🔍 Probando: ${page.name} (${page.path})`);
    const pageResult = {
        path: page.path,
        name: page.name,
        priority: page.priority,
        status: 'unknown',
        loadTime: 0,
        errors: [],
        warnings: [],
        checks: []
    };

    try {
        const startTime = performance.now();
        
        // Navegar a la página
        window.location.href = `${TEST_CONFIG.baseUrl}${page.path}`;
        
        // Esperar a que la página cargue
        await wait(3000);
        
        const loadTime = performance.now() - startTime;
        pageResult.loadTime = loadTime;
        
        // Verificar que la página cargó
        if (document.readyState === 'complete') {
            pageResult.status = 'loaded';
            pageResult.checks.push('✅ Página cargó completamente');
            
            // Verificar errores en consola (si es posible)
            // Verificar elementos críticos
            const hasContent = document.body && document.body.innerHTML.length > 1000;
            if (hasContent) {
                pageResult.checks.push('✅ Contenido presente');
            } else {
                pageResult.warnings.push('⚠️ Poco contenido en la página');
            }
            
            // Verificar tiempo de carga
            if (loadTime > 5000) {
                pageResult.warnings.push(`⚠️ Tiempo de carga lento: ${loadTime.toFixed(0)}ms`);
            } else {
                pageResult.checks.push(`✅ Tiempo de carga aceptable: ${loadTime.toFixed(0)}ms`);
            }
            
            // Verificar errores visibles en la página
            const errorElements = document.querySelectorAll('[class*="error"], [class*="Error"]');
            if (errorElements.length > 0) {
                pageResult.warnings.push(`⚠️ ${errorElements.length} elementos con clase "error" encontrados`);
            }
            
            // Verificar que no hay mensajes de error obvios
            const bodyText = document.body.innerText || '';
            if (bodyText.includes('Error') || bodyText.includes('error') || bodyText.includes('ERROR')) {
                pageResult.warnings.push('⚠️ Posibles mensajes de error en el contenido');
            }
            
        } else {
            pageResult.status = 'timeout';
            pageResult.errors.push('⏱️ Timeout esperando carga de página');
        }
        
    } catch (error) {
        pageResult.status = 'error';
        pageResult.errors.push(`❌ Error: ${error.message}`);
        testResults.errors.push(`${page.name}: ${error.message}`);
    }
    
    testResults.pages.push(pageResult);
    
    // Esperar antes de la siguiente página
    await wait(2000);
    
    return pageResult;
}

// Función para probar funcionalidades específicas
async function testFunctionality() {
    console.log('\n🔧 Probando funcionalidades específicas...');
    
    // Probar exportación PDF (si está disponible)
    const pdfButtons = document.querySelectorAll('button[class*="pdf"], button[class*="export"], [aria-label*="PDF"], [aria-label*="Export"]');
    if (pdfButtons.length > 0) {
        console.log(`✅ ${pdfButtons.length} botones de exportación encontrados`);
    }
    
    // Probar filtros (si están disponibles)
    const filterInputs = document.querySelectorAll('input[type="date"], input[type="text"][placeholder*="filtro"], select');
    if (filterInputs.length > 0) {
        console.log(`✅ ${filterInputs.length} elementos de filtro encontrados`);
    }
    
    // Probar mapas (si están disponibles)
    const maps = document.querySelectorAll('[class*="map"], [id*="map"], .leaflet-container');
    if (maps.length > 0) {
        console.log(`✅ ${maps.length} mapas encontrados`);
    }
    
    // Probar gráficas (si están disponibles)
    const charts = document.querySelectorAll('canvas, svg[class*="chart"], [class*="chart"]');
    if (charts.length > 0) {
        console.log(`✅ ${charts.length} gráficas encontradas`);
    }
}

// Función principal
async function runTests() {
    console.log('🚀 Iniciando pruebas automatizadas de DobackSoft V3');
    console.log('='.repeat(60));
    
    // Verificar que estamos autenticados
    const token = localStorage.getItem('auth_token');
    if (!token) {
        console.error('❌ No hay token de autenticación. Por favor, haz login primero.');
        return;
    }
    console.log('✅ Token de autenticación encontrado');
    
    // Probar cada página
    for (const page of TEST_CONFIG.pages) {
        await testPage(page);
    }
    
    // Generar reporte
    const totalTime = (Date.now() - testResults.startTime) / 1000;
    const successful = testResults.pages.filter(p => p.status === 'loaded').length;
    const failed = testResults.pages.filter(p => p.status === 'error' || p.status === 'timeout').length;
    
    console.log('\n' + '='.repeat(60));
    console.log('📊 RESUMEN DE PRUEBAS');
    console.log('='.repeat(60));
    console.log(`Tiempo total: ${totalTime.toFixed(2)}s`);
    console.log(`Páginas probadas: ${testResults.pages.length}`);
    console.log(`✅ Exitosas: ${successful}`);
    console.log(`❌ Fallidas: ${failed}`);
    console.log(`⚠️ Advertencias: ${testResults.warnings.length}`);
    console.log(`❌ Errores: ${testResults.errors.length}`);
    
    // Mostrar detalles
    console.log('\n📋 DETALLES POR PÁGINA:');
    testResults.pages.forEach(page => {
        console.log(`\n${page.name} (${page.path}):`);
        console.log(`  Estado: ${page.status}`);
        console.log(`  Tiempo de carga: ${page.loadTime.toFixed(0)}ms`);
        page.checks.forEach(check => console.log(`  ${check}`));
        page.warnings.forEach(warning => console.log(`  ${warning}`));
        page.errors.forEach(error => console.log(`  ${error}`));
    });
    
    // Guardar resultados (si es posible)
    try {
        const resultsJson = JSON.stringify(testResults, null, 2);
        console.log('\n💾 Resultados JSON:');
        console.log(resultsJson);
    } catch (e) {
        console.error('Error guardando resultados:', e);
    }
}

// Exportar para uso
if (typeof module !== 'undefined' && module.exports) {
    module.exports = { runTests, testPage, testFunctionality };
}

// Si se ejecuta directamente en el navegador
if (typeof window !== 'undefined') {
    window.DobackSoftTests = { runTests, testPage, testFunctionality };
    console.log('✅ Script de pruebas cargado. Ejecuta: DobackSoftTests.runTests()');
}
