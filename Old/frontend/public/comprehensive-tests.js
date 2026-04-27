/**
 * Script de Pruebas Comprehensivas - Ejecutar en consola del navegador
 * Prueba, verifica, arregla y mejora todas las páginas y funcionalidades
 */

(function() {
    'use strict';

    const TEST_CONFIG = {
        baseUrl: window.location.origin,
        backendUrl: 'http://localhost:9998',
        loginEmail: 'antoniohermoso92@manager.com',
        loginPassword: 'password123',
        pages: [
            { path: '/dashboard', name: 'Panel de Control', priority: 'P0', tabs: [0, 1, 2, 3, 4, 5, 6] },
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

    const results = {
        startTime: Date.now(),
        login: { success: false, method: null },
        pages: [],
        errors: [],
        warnings: [],
        improvements: [],
        fixesApplied: []
    };

    // Función para hacer login
    async function doLogin() {
        console.log('🔐 [1] Intentando login automático...');
        
        // Verificar si ya estamos logueados
        const existingToken = localStorage.getItem('auth_token');
        if (existingToken) {
            console.log('✅ Ya hay un token en localStorage');
            results.login.success = true;
            results.login.method = 'existing_token';
            return true;
        }

        // Intentar login por API
        try {
            const response = await fetch(`${TEST_CONFIG.backendUrl}/api/auth/login`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    email: TEST_CONFIG.loginEmail,
                    password: TEST_CONFIG.loginPassword
                })
            });

            if (response.ok) {
                const data = await response.json();
                if (data.data && data.data.token) {
                    localStorage.setItem('auth_token', data.data.token);
                    localStorage.setItem('refresh_token', data.data.token);
                    localStorage.setItem('auth_user', JSON.stringify(data.data.user));
                    console.log('✅ Login exitoso por API');
                    results.login.success = true;
                    results.login.method = 'api';
                    return true;
                }
            }
        } catch (error) {
            console.warn('⚠️  Login por API falló:', error.message);
        }

        // Si API falla, intentar desde el formulario de la página
        console.log('🔄 Intentando login desde formulario...');
        const emailInput = document.querySelector('input[type="email"], input[autocomplete="email"]');
        const passwordInput = document.querySelector('input[type="password"]');
        const submitButton = document.querySelector('button[type="submit"]');

        if (emailInput && passwordInput && submitButton) {
            emailInput.value = TEST_CONFIG.loginEmail;
            passwordInput.value = TEST_CONFIG.loginPassword;
            
            // Disparar eventos de cambio
            emailInput.dispatchEvent(new Event('input', { bubbles: true }));
            passwordInput.dispatchEvent(new Event('input', { bubbles: true }));
            
            // Esperar un momento y hacer submit
            await new Promise(resolve => setTimeout(resolve, 500));
            submitButton.click();
            
            console.log('✅ Formulario de login enviado');
            results.login.method = 'form';
            
            // Esperar a que se complete el login
            await new Promise(resolve => setTimeout(resolve, 3000));
            
            const tokenAfterSubmit = localStorage.getItem('auth_token');
            if (tokenAfterSubmit) {
                results.login.success = true;
                return true;
            }
        }

        console.error('❌ No se pudo hacer login automático');
        results.errors.push('No se pudo hacer login automático');
        return false;
    }

    // Función para probar una página
    async function testPage(page, tabIndex = null) {
        const pagePath = tabIndex !== null ? `${page.path}?tab=${tabIndex}` : page.path;
        const pageName = tabIndex !== null ? `${page.name} (Tab ${tabIndex})` : page.name;
        
        console.log(`\n🔍 Probando: ${pageName} (${pagePath})`);
        
        const pageResult = {
            path: pagePath,
            name: pageName,
            priority: page.priority,
            status: 'unknown',
            loadTime: 0,
            errors: [],
            warnings: [],
            checks: [],
            elementsFound: {},
            functionalityTests: {}
        };

        try {
            const startTime = performance.now();
            
            // Navegar a la página
            window.location.href = `${TEST_CONFIG.baseUrl}${pagePath}`;
            
            // Esperar a que cargue
            await new Promise(resolve => {
                const checkLoad = setInterval(() => {
                    if (document.readyState === 'complete') {
                        clearInterval(checkLoad);
                        setTimeout(resolve, 2000); // Esperar 2s más para que React renderice
                    }
                }, 100);
                
                // Timeout después de 15 segundos
                setTimeout(() => {
                    clearInterval(checkLoad);
                    resolve();
                }, 15000);
            });

            const loadTime = performance.now() - startTime;
            pageResult.loadTime = loadTime;

            // Verificar carga
            if (document.readyState === 'complete') {
                pageResult.status = 'loaded';
                pageResult.checks.push('✅ Página cargó completamente');

                // Verificar contenido
                const bodyContent = document.body.innerText || '';
                const hasContent = bodyContent.length > 500;
                if (hasContent) {
                    pageResult.checks.push('✅ Contenido presente');
                } else {
                    pageResult.warnings.push('⚠️  Poco contenido en la página');
                }

                // Verificar tiempo de carga
                if (loadTime > 5000) {
                    pageResult.warnings.push(`⚠️  Tiempo de carga lento: ${Math.round(loadTime)}ms`);
                } else {
                    pageResult.checks.push(`✅ Tiempo de carga aceptable: ${Math.round(loadTime)}ms`);
                }

                // Buscar elementos comunes
                const buttons = document.querySelectorAll('button');
                const inputs = document.querySelectorAll('input, select, textarea');
                const charts = document.querySelectorAll('canvas, svg');
                const maps = document.querySelectorAll('[class*="map"], [id*="map"], .leaflet-container');
                const pdfButtons = Array.from(buttons).filter(btn => 
                    btn.textContent.toLowerCase().includes('pdf') || 
                    btn.textContent.toLowerCase().includes('export') ||
                    btn.getAttribute('aria-label')?.toLowerCase().includes('pdf')
                );

                pageResult.elementsFound = {
                    buttons: buttons.length,
                    inputs: inputs.length,
                    charts: charts.length,
                    maps: maps.length,
                    pdfButtons: pdfButtons.length
                };

                console.log(`  ✅ Encontrados: ${buttons.length} botones, ${inputs.length} inputs, ${charts.length} gráficas, ${maps.length} mapas, ${pdfButtons.length} botones PDF`);

                // Verificar errores en consola (si es posible)
                // Nota: No podemos acceder a console.errors directamente, pero podemos verificar errores visibles
                const errorElements = document.querySelectorAll('[class*="error"], [class*="Error"], .MuiAlert-error');
                if (errorElements.length > 0) {
                    pageResult.warnings.push(`⚠️  ${errorElements.length} elementos con clase "error" encontrados`);
                }

                // Verificar texto de error
                if (bodyContent.match(/error|Error|ERROR|exception|Exception/i)) {
                    const errorMatches = bodyContent.match(/(error|Error|ERROR|exception|Exception)/gi);
                    if (errorMatches && errorMatches.length > 3) {
                        pageResult.warnings.push('⚠️  Posibles mensajes de error en el contenido');
                    }
                }

                // Probar funcionalidades básicas
                if (buttons.length > 0) {
                    pageResult.functionalityTests.buttonsExist = true;
                }
                if (pdfButtons.length > 0) {
                    pageResult.functionalityTests.pdfExportAvailable = true;
                }
                if (maps.length > 0) {
                    pageResult.functionalityTests.mapsAvailable = true;
                }
                if (charts.length > 0) {
                    pageResult.functionalityTests.chartsAvailable = true;
                }

            } else {
                pageResult.status = 'timeout';
                pageResult.errors.push('⏱️  Timeout esperando carga de página');
            }

        } catch (error) {
            pageResult.status = 'error';
            pageResult.errors.push(`❌ Error: ${error.message}`);
            results.errors.push(`${pageName}: ${error.message}`);
        }

        results.pages.push(pageResult);
        return pageResult;
    }

    // Función principal
    async function runComprehensiveTests() {
        console.log('🚀 Iniciando pruebas comprehensivas de DobackSoft V3');
        console.log('='.repeat(60));

        // Paso 1: Login
        const loginSuccess = await doLogin();
        if (!loginSuccess) {
            console.error('❌ No se pudo hacer login. Abortando pruebas.');
            return;
        }

        // Esperar un momento después del login
        await new Promise(resolve => setTimeout(resolve, 2000));

        // Paso 2: Probar cada página
        console.log('\n[2] Probando páginas del sistema...');
        
        for (const page of TEST_CONFIG.pages) {
            // Si la página tiene tabs, probar cada tab
            if (page.tabs && page.tabs.length > 0) {
                for (const tabIndex of page.tabs) {
                    await testPage(page, tabIndex);
                    await new Promise(resolve => setTimeout(resolve, 2000));
                }
            } else {
                await testPage(page);
                await new Promise(resolve => setTimeout(resolve, 2000));
            }
        }

        // Paso 3: Generar reporte
        const totalTime = (Date.now() - results.startTime) / 1000;
        const successful = results.pages.filter(p => p.status === 'loaded').length;
        const failed = results.pages.filter(p => p.status === 'error' || p.status === 'timeout').length;

        console.log('\n' + '='.repeat(60));
        console.log('📊 RESUMEN DE PRUEBAS');
        console.log('='.repeat(60));
        console.log(`Tiempo total: ${totalTime.toFixed(2)}s`);
        console.log(`Login: ${results.login.success ? '✅ Exitoso (' + results.login.method + ')' : '❌ Fallido'}`);
        console.log(`Páginas probadas: ${results.pages.length}`);
        console.log(`✅ Exitosas: ${successful}`);
        console.log(`❌ Fallidas: ${failed}`);
        console.log(`⚠️  Advertencias: ${results.warnings.length}`);
        console.log(`❌ Errores: ${results.errors.length}`);

        // Mostrar detalles
        console.log('\n📋 DETALLES POR PÁGINA:');
        results.pages.forEach(page => {
            console.log(`\n${page.name} (${page.path}):`);
            console.log(`  Estado: ${page.status}`);
            console.log(`  Tiempo: ${Math.round(page.loadTime)}ms`);
            page.checks.forEach(check => console.log(`  ${check}`));
            page.warnings.forEach(warning => console.log(`  ${warning}`));
            page.errors.forEach(error => console.log(`  ${error}`));
            if (Object.keys(page.elementsFound).length > 0) {
                console.log(`  Elementos:`, page.elementsFound);
            }
        });

        // Guardar resultados
        try {
            const resultsJson = JSON.stringify(results, null, 2);
            console.log('\n💾 Resultados JSON:');
            console.log(resultsJson);
            
            // Intentar guardar en localStorage
            localStorage.setItem('test_results_' + Date.now(), resultsJson);
            console.log('✅ Resultados guardados en localStorage');
        } catch (e) {
            console.error('Error guardando resultados:', e);
        }

        return results;
    }

    // Exportar para uso
    if (typeof window !== 'undefined') {
        window.DobackSoftComprehensiveTests = {
            run: runComprehensiveTests,
            doLogin: doLogin,
            testPage: testPage,
            results: results,
            config: TEST_CONFIG
        };
        
        console.log('✅ Script de pruebas comprehensivas cargado');
        console.log('Ejecuta: DobackSoftComprehensiveTests.run()');
    }

    // Auto-ejecutar si estamos en la página de login
    if (window.location.pathname === '/login' || window.location.pathname.includes('login')) {
        console.log('📍 Detectada página de login - Ejecutando pruebas automáticamente...');
        setTimeout(() => {
            runComprehensiveTests().catch(console.error);
        }, 2000);
    }
})();
