/**
 * 🎬 Script de Demostración Automatizada - DobackSoft
 * 
 * Este script automatiza el recorrido por todas las pantallas del sistema,
 * señalando elementos, haciendo clic y generando capturas de pantalla.
 * 
 * Uso:
 *   node scripts/demo/automated-demo.js
 * 
 * Requisitos:
 *   npm install puppeteer
 */

const puppeteer = require('puppeteer');
const fs = require('fs').promises;
const path = require('path');

// Configuración
const CONFIG = {
    baseUrl: 'http://localhost:5174',
    loginEmail: 'admin@cosigein.com',
    loginPassword: 'admin123',
    headless: false, // Cambiar a true para modo sin ventana
    slowMo: 1000, // Ralentizar acciones en milisegundos (para mejor visualización)
    screenshotsDir: path.join(__dirname, '../../temp/demo-screenshots'),
    waitTimeout: 10000,
    viewport: {
        width: 1920,
        height: 1080
    }
};

// Utilidades
const delay = (ms) => new Promise(resolve => setTimeout(resolve, ms));
const log = (message, type = 'info') => {
    const timestamp = new Date().toLocaleTimeString();
    const colors = {
        info: '\x1b[36m',    // Cyan
        success: '\x1b[32m', // Green
        warning: '\x1b[33m', // Yellow
        error: '\x1b[31m',   // Red
        reset: '\x1b[0m'
    };
    console.log(`${colors[type]}[${timestamp}] ${message}${colors.reset}`);
};

/**
 * Crear directorio para screenshots
 */
async function setupScreenshotsDir() {
    try {
        await fs.mkdir(CONFIG.screenshotsDir, { recursive: true });
        log('✅ Directorio de screenshots creado', 'success');
    } catch (error) {
        log(`Error creando directorio: ${error.message}`, 'error');
    }
}

/**
 * Tomar screenshot con nombre descriptivo
 */
async function takeScreenshot(page, name, description = '') {
    try {
        const filename = `${Date.now()}-${name}.png`;
        const filepath = path.join(CONFIG.screenshotsDir, filename);
        await page.screenshot({ 
            path: filepath, 
            fullPage: true 
        });
        log(`📸 Screenshot: ${name}${description ? ` - ${description}` : ''}`, 'info');
        return filepath;
    } catch (error) {
        log(`Error tomando screenshot: ${error.message}`, 'error');
    }
}

/**
 * Hacer scroll suave hacia un elemento
 */
async function scrollToElement(page, selector, offset = -100) {
    try {
        await page.evaluate((sel, off) => {
            const element = document.querySelector(sel);
            if (element) {
                const elementPosition = element.getBoundingClientRect().top;
                const offsetPosition = elementPosition + window.pageYOffset + off;
                window.scrollTo({
                    top: offsetPosition,
                    behavior: 'smooth'
                });
            }
        }, selector, offset);
        await delay(500);
    } catch (error) {
        log(`Error haciendo scroll: ${error.message}`, 'warning');
    }
}

/**
 * Resaltar elemento (simular señalamiento)
 */
async function highlightElement(page, selector, duration = 2000) {
    try {
        await page.evaluate((sel, dur) => {
            const element = document.querySelector(sel);
            if (element) {
                const originalStyle = element.style.cssText;
                element.style.cssText = `
                    ${originalStyle}
                    position: relative;
                    z-index: 9999;
                    outline: 5px solid #ff0000 !important;
                    outline-offset: 5px !important;
                    box-shadow: 0 0 20px rgba(255, 0, 0, 0.8) !important;
                    transition: all 0.3s ease !important;
                `;
                setTimeout(() => {
                    element.style.cssText = originalStyle;
                }, dur);
            }
        }, selector, duration);
        await delay(duration);
    } catch (error) {
        log(`Error resaltando elemento: ${error.message}`, 'warning');
    }
}

/**
 * Esperar a que un elemento sea visible
 */
async function waitForElement(page, selector, timeout = CONFIG.waitTimeout) {
    try {
        await page.waitForSelector(selector, { visible: true, timeout });
        return true;
    } catch (error) {
        log(`Elemento no encontrado: ${selector}`, 'warning');
        return false;
    }
}

/**
 * Hacer clic en elemento con scroll y resaltado
 */
async function clickElement(page, selector, highlight = true) {
    try {
        if (highlight) {
            await scrollToElement(page, selector);
            await highlightElement(page, selector, 1500);
        }
        await page.click(selector);
        await delay(500);
        log(`🖱️  Click en: ${selector}`, 'info');
    } catch (error) {
        log(`Error haciendo clic: ${error.message}`, 'error');
    }
}

/**
 * Escribir texto en un campo
 */
async function typeText(page, selector, text, delayBetweenKeys = 50) {
    try {
        await page.focus(selector);
        await delay(300);
        await page.keyboard.type(text, { delay: delayBetweenKeys });
        await delay(300);
        log(`⌨️  Escribiendo: ${text}`, 'info');
    } catch (error) {
        log(`Error escribiendo texto: ${error.message}`, 'error');
    }
}

// ============================================================================
// PASO 1: LOGIN
// ============================================================================

async function step1_Login(page) {
    log('\n📋 PASO 1: LOGIN', 'info');
    log('=' .repeat(60), 'info');

    try {
        // Navegar a la página de login
        log('Navegando a la página de login...', 'info');
        await page.goto(CONFIG.baseUrl, { waitUntil: 'networkidle0' });
        await delay(2000);
        await takeScreenshot(page, '01-login-inicial', 'Pantalla de login completa');

        // Resaltar panel izquierdo
        log('Resaltando panel informativo izquierdo...', 'info');
        await scrollToElement(page, 'body');
        await highlightElement(page, '[class*="Grid"]:first-child', 2000);
        await takeScreenshot(page, '01-login-panel-izquierdo', 'Panel informativo');

        // Resaltar formulario de login
        log('Resaltando formulario de login...', 'info');
        await scrollToElement(page, 'input[type="email"]');
        await highlightElement(page, 'input[type="email"]', 2000);
        await takeScreenshot(page, '01-login-formulario', 'Formulario de acceso');

        // Escribir email
        log('Escribiendo email...', 'info');
        await typeText(page, 'input[type="email"]', CONFIG.loginEmail);
        await delay(1000);
        await takeScreenshot(page, '01-login-email', 'Email escrito');

        // Escribir contraseña
        log('Escribiendo contraseña...', 'info');
        await typeText(page, 'input[type="password"]', CONFIG.loginPassword);
        await delay(1000);
        await takeScreenshot(page, '01-login-password', 'Contraseña escrita');

        // Resaltar botón de login
        log('Resaltando botón de inicio de sesión...', 'info');
        await scrollToElement(page, 'button[type="submit"]');
        await highlightElement(page, 'button[type="submit"]', 2000);
        await takeScreenshot(page, '01-login-boton', 'Botón de inicio de sesión');

        // Hacer clic en login
        log('Haciendo clic en iniciar sesión...', 'info');
        await clickElement(page, 'button[type="submit"]', false);
        await delay(3000); // Esperar redirección
        await takeScreenshot(page, '01-login-completado', 'Login completado - Redirigiendo...');

        log('✅ Login completado', 'success');
        return true;
    } catch (error) {
        log(`❌ Error en login: ${error.message}`, 'error');
        return false;
    }
}

// ============================================================================
// PASO 2: KPIs EJECUTIVOS
// ============================================================================

async function step2_KPIsEjecutivos(page) {
    log('\n📋 PASO 2: KPIs EJECUTIVOS', 'info');
    log('=' .repeat(60), 'info');

    try {
        // Esperar a que cargue el dashboard
        log('Esperando a que cargue el dashboard...', 'info');
        await page.waitForSelector('[class*="dashboard"]', { timeout: 15000 });
        await delay(3000);
        await takeScreenshot(page, '02-kpis-inicial', 'Dashboard principal cargado');

        // Resaltar barra de filtros
        log('Resaltando barra de filtros...', 'info');
        await scrollToElement(page, '[class*="filters"]');
        await highlightElement(page, '[class*="filters"]', 2000);
        await takeScreenshot(page, '02-kpis-filtros', 'Barra de filtros');

        // Resaltar botones rápidos de fecha
        log('Resaltando botones rápidos de fecha...', 'info');
        const dateButtons = ['HOY', 'ESTA SEMANA', 'ESTE MES', 'TODO'];
        for (const buttonText of dateButtons) {
            try {
                const button = await page.evaluateHandle((text) => {
                    const buttons = Array.from(document.querySelectorAll('button'));
                    return buttons.find(btn => btn.textContent.includes(text));
                }, buttonText);
                if (button) {
                    await button.click();
                    await delay(500);
                    await takeScreenshot(page, `02-kpis-boton-${buttonText.toLowerCase().replace(' ', '-')}`, `Botón ${buttonText} seleccionado`);
                }
            } catch (error) {
                log(`Botón ${buttonText} no encontrado`, 'warning');
            }
        }

        // Resaltar primera columna (Métricas Generales)
        log('Resaltando columna de Métricas Generales...', 'info');
        await scrollToElement(page, '[class*="grid-cols-3"]');
        const firstColumn = await page.evaluate(() => {
            const columns = document.querySelectorAll('[class*="grid-cols-3"] > div');
            return columns[0];
        });
        if (firstColumn) {
            await highlightElement(page, '[class*="grid-cols-3"] > div:first-child', 2000);
            await takeScreenshot(page, '02-kpis-columna-1', 'Columna 1 - Métricas Generales');
        }

        // Resaltar segunda columna (Claves Operacionales)
        log('Resaltando columna de Claves Operacionales...', 'info');
        await highlightElement(page, '[class*="grid-cols-3"] > div:nth-child(2)', 2000);
        await takeScreenshot(page, '02-kpis-columna-2', 'Columna 2 - Claves Operacionales');

        // Resaltar tercera columna (Incidencias)
        log('Resaltando columna de Incidencias...', 'info');
        await highlightElement(page, '[class*="grid-cols-3"] > div:nth-child(3)', 2000);
        await takeScreenshot(page, '02-kpis-columna-3', 'Columna 3 - Incidencias');

        // Scroll hacia tabla de eventos
        log('Buscando tabla de eventos...', 'info');
        await page.evaluate(() => {
            window.scrollTo({ top: document.body.scrollHeight / 2, behavior: 'smooth' });
        });
        await delay(2000);
        await takeScreenshot(page, '02-kpis-tabla-eventos', 'Tabla de eventos detallados');

        // Resaltar botón de exportar
        log('Resaltando botón de exportar PDF...', 'info');
        await page.evaluate(() => {
            window.scrollTo({ top: 0, behavior: 'smooth' });
        });
        await delay(2000);
        const exportButton = await page.evaluateHandle(() => {
            const buttons = Array.from(document.querySelectorAll('button'));
            return buttons.find(btn => btn.textContent.includes('EXPORTAR') || btn.textContent.includes('PDF'));
        });
        if (exportButton) {
            await highlightElement(page, 'button:has-text("EXPORTAR"), button:has-text("PDF")', 2000);
            await takeScreenshot(page, '02-kpis-boton-exportar', 'Botón de exportar PDF');
        }

        log('✅ KPIs Ejecutivos completado', 'success');
        return true;
    } catch (error) {
        log(`❌ Error en KPIs Ejecutivos: ${error.message}`, 'error');
        return false;
    }
}

// ============================================================================
// PASO 3: PUNTOS NEGROS
// ============================================================================

async function step3_PuntosNegros(page) {
    log('\n📋 PASO 3: PUNTOS NEGROS', 'info');
    log('=' .repeat(60), 'info');

    try {
        // Buscar y hacer clic en la pestaña de Puntos Negros
        log('Buscando pestaña de Puntos Negros...', 'info');
        const puntosNegrosTab = await page.evaluateHandle(() => {
            const buttons = Array.from(document.querySelectorAll('button'));
            return buttons.find(btn => btn.textContent.includes('Puntos Negros'));
        });
        
        if (puntosNegrosTab) {
            await clickElement(page, 'button:has-text("Puntos Negros")', true);
            await delay(3000); // Esperar a que cargue la pestaña
            await takeScreenshot(page, '03-puntos-negros-inicial', 'Pantalla de Puntos Negros');
        } else {
            log('Pestaña de Puntos Negros no encontrada, buscando por icono...', 'warning');
            // Intentar buscar por icono de mapa
            await page.evaluate(() => {
                const tabs = Array.from(document.querySelectorAll('[class*="tab"]'));
                if (tabs.length >= 2) tabs[1].click();
            });
            await delay(3000);
        }

        // Resaltar filtros
        log('Resaltando filtros de Puntos Negros...', 'info');
        await scrollToElement(page, '[class*="filter"]');
        await highlightElement(page, '[class*="filter"]', 2000);
        await takeScreenshot(page, '03-puntos-negros-filtros', 'Filtros de Puntos Negros');

        // Resaltar estadísticas
        log('Resaltando tarjetas de estadísticas...', 'info');
        await scrollToElement(page, '[class*="Grid"]');
        await delay(1000);
        await takeScreenshot(page, '03-puntos-negros-estadisticas', 'Tarjetas de estadísticas');

        // Interactuar con el mapa
        log('Interactuando con el mapa...', 'info');
        await page.evaluate(() => {
            window.scrollTo({ top: document.body.scrollHeight / 2, behavior: 'smooth' });
        });
        await delay(2000);
        
        // Intentar hacer zoom en el mapa (Leaflet)
        try {
            const mapContainer = await page.$('.leaflet-container');
            if (mapContainer) {
                await page.evaluate(() => {
                    const map = window.L?.maps?.[Object.keys(window.L.maps)[0]];
                    if (map) {
                        map.setZoom(13);
                    }
                });
                await delay(2000);
                await takeScreenshot(page, '03-puntos-negros-mapa', 'Mapa de puntos negros');
            }
        } catch (error) {
            log('Mapa no encontrado o no interactuable', 'warning');
        }

        // Resaltar ranking de zonas críticas
        log('Buscando ranking de zonas críticas...', 'info');
        await page.evaluate(() => {
            window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' });
        });
        await delay(2000);
        await takeScreenshot(page, '03-puntos-negros-ranking', 'Ranking de zonas críticas');

        // Resaltar botón de exportar
        log('Resaltando botón de exportar PDF...', 'info');
        const exportBtn = await page.evaluateHandle(() => {
            const buttons = Array.from(document.querySelectorAll('button'));
            return buttons.find(btn => btn.textContent.includes('Exportar') || btn.textContent.includes('PDF'));
        });
        if (exportBtn) {
            await scrollToElement(page, 'button:has-text("Exportar"), button:has-text("PDF")');
            await highlightElement(page, 'button:has-text("Exportar"), button:has-text("PDF")', 2000);
            await takeScreenshot(page, '03-puntos-negros-boton-exportar', 'Botón de exportar PDF');
        }

        log('✅ Puntos Negros completado', 'success');
        return true;
    } catch (error) {
        log(`❌ Error en Puntos Negros: ${error.message}`, 'error');
        return false;
    }
}

// ============================================================================
// PASO 4: VELOCIDAD
// ============================================================================

async function step4_Velocidad(page) {
    log('\n📋 PASO 4: VELOCIDAD', 'info');
    log('=' .repeat(60), 'info');

    try {
        // Buscar y hacer clic en la pestaña de Velocidad
        log('Buscando pestaña de Velocidad...', 'info');
        const velocidadTab = await page.evaluateHandle(() => {
            const buttons = Array.from(document.querySelectorAll('button'));
            return buttons.find(btn => btn.textContent.includes('Velocidad'));
        });
        
        if (velocidadTab) {
            await clickElement(page, 'button:has-text("Velocidad")', true);
            await delay(3000);
            await takeScreenshot(page, '04-velocidad-inicial', 'Pantalla de Velocidad');
        } else {
            log('Pestaña de Velocidad no encontrada, intentando por índice...', 'warning');
            await page.evaluate(() => {
                const tabs = Array.from(document.querySelectorAll('[class*="tab"]'));
                if (tabs.length >= 3) tabs[2].click();
            });
            await delay(3000);
        }

        // Resaltar filtros de velocidad
        log('Resaltando filtros de velocidad...', 'info');
        await scrollToElement(page, '[class*="filter"]');
        await highlightElement(page, '[class*="filter"]', 2000);
        await takeScreenshot(page, '04-velocidad-filtros', 'Filtros de velocidad');

        // Resaltar estadísticas
        log('Resaltando tarjetas de estadísticas...', 'info');
        await scrollToElement(page, '[class*="Grid"]');
        await delay(1000);
        await takeScreenshot(page, '04-velocidad-estadisticas', 'Estadísticas de velocidad');

        // Interactuar con el mapa de velocidad
        log('Interactuando con el mapa de velocidad...', 'info');
        await page.evaluate(() => {
            window.scrollTo({ top: document.body.scrollHeight / 2, behavior: 'smooth' });
        });
        await delay(2000);
        await takeScreenshot(page, '04-velocidad-mapa', 'Mapa de excesos de velocidad');

        // Resaltar ranking de tramos
        log('Buscando ranking de tramos con excesos...', 'info');
        await page.evaluate(() => {
            window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' });
        });
        await delay(2000);
        await takeScreenshot(page, '04-velocidad-ranking', 'Ranking de tramos con excesos');

        // Resaltar información DGT
        log('Buscando información DGT...', 'info');
        const dgtInfo = await page.evaluateHandle(() => {
            const elements = Array.from(document.querySelectorAll('div'));
            return elements.find(el => el.textContent.includes('DGT') || el.textContent.includes('Límites'));
        });
        if (dgtInfo) {
            await scrollToElement(page, 'div:has-text("DGT"), div:has-text("Límites")');
            await highlightElement(page, 'div:has-text("DGT"), div:has-text("Límites")', 2000);
            await takeScreenshot(page, '04-velocidad-dgt', 'Información sobre límites DGT');
        }

        log('✅ Velocidad completado', 'success');
        return true;
    } catch (error) {
        log(`❌ Error en Velocidad: ${error.message}`, 'error');
        return false;
    }
}

// ============================================================================
// PASO 5: SESIONES Y RECORRIDOS
// ============================================================================

async function step5_SesionesRecorridos(page) {
    log('\n📋 PASO 5: SESIONES Y RECORRIDOS', 'info');
    log('=' .repeat(60), 'info');

    try {
        // Buscar y hacer clic en la pestaña de Sesiones & Recorridos
        log('Buscando pestaña de Sesiones & Recorridos...', 'info');
        const sesionesTab = await page.evaluateHandle(() => {
            const buttons = Array.from(document.querySelectorAll('button'));
            return buttons.find(btn => 
                btn.textContent.includes('Sesiones') || 
                btn.textContent.includes('Recorridos') ||
                btn.textContent.includes('Sesiones & Recorridos')
            );
        });
        
        if (sesionesTab) {
            await clickElement(page, 'button:has-text("Sesiones"), button:has-text("Recorridos")', true);
            await delay(3000);
            await takeScreenshot(page, '05-sesiones-inicial', 'Pantalla de Sesiones y Recorridos');
        } else {
            log('Pestaña de Sesiones no encontrada, intentando por índice...', 'warning');
            await page.evaluate(() => {
                const tabs = Array.from(document.querySelectorAll('[class*="tab"]'));
                if (tabs.length >= 4) tabs[3].click();
            });
            await delay(3000);
        }

        // Resaltar filtros
        log('Resaltando filtros...', 'info');
        await scrollToElement(page, '[class*="filter"]');
        await highlightElement(page, '[class*="filter"]', 2000);
        await takeScreenshot(page, '05-sesiones-filtros', 'Filtros de sesiones');

        // Resaltar ranking de días
        log('Resaltando ranking de días completos...', 'info');
        await page.evaluate(() => {
            window.scrollTo({ top: document.body.scrollHeight / 2, behavior: 'smooth' });
        });
        await delay(2000);
        await takeScreenshot(page, '05-sesiones-ranking', 'Ranking de días completos');

        // Hacer clic en un día del ranking si existe
        log('Intentando seleccionar un día del ranking...', 'info');
        try {
            await page.evaluate(() => {
                const rankingItems = Array.from(document.querySelectorAll('[class*="rank"], [class*="session"]'));
                if (rankingItems.length > 0) {
                    rankingItems[0].click();
                }
            });
            await delay(3000); // Esperar a que cargue el mapa
            await takeScreenshot(page, '05-sesiones-mapa-cargado', 'Mapa del recorrido cargado');
        } catch (error) {
            log('No se pudo seleccionar un día del ranking', 'warning');
        }

        // Interactuar con el mapa del recorrido
        log('Interactuando con el mapa del recorrido...', 'info');
        await page.evaluate(() => {
            window.scrollTo({ top: document.body.scrollHeight / 3, behavior: 'smooth' });
        });
        await delay(2000);
        await takeScreenshot(page, '05-sesiones-mapa', 'Mapa del recorrido del día');

        // Resaltar informe diario
        log('Buscando informe diario...', 'info');
        await page.evaluate(() => {
            window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' });
        });
        await delay(2000);
        await takeScreenshot(page, '05-sesiones-informe', 'Informe diario');

        // Resaltar botones de exportar
        log('Resaltando botones de exportar...', 'info');
        await page.evaluate(() => {
            window.scrollTo({ top: 0, behavior: 'smooth' });
        });
        await delay(2000);
        const exportButtons = await page.evaluateHandle(() => {
            const buttons = Array.from(document.querySelectorAll('button'));
            return buttons.filter(btn => 
                btn.textContent.includes('Exportar') || 
                btn.textContent.includes('PDF') ||
                btn.textContent.includes('Reportes')
            );
        });
        if (exportButtons && exportButtons.length > 0) {
            await highlightElement(page, 'button:has-text("Exportar"), button:has-text("PDF"), button:has-text("Reportes")', 2000);
            await takeScreenshot(page, '05-sesiones-botones-exportar', 'Botones de exportar');
        }

        log('✅ Sesiones y Recorridos completado', 'success');
        return true;
    } catch (error) {
        log(`❌ Error en Sesiones y Recorridos: ${error.message}`, 'error');
        return false;
    }
}

// ============================================================================
// FUNCIÓN PRINCIPAL
// ============================================================================

async function runAutomatedDemo() {
    log('🚀 Iniciando demostración automatizada de DobackSoft', 'info');
    log('=' .repeat(60), 'info');

    let browser = null;
    let page = null;

    try {
        // Configurar directorio de screenshots
        await setupScreenshotsDir();

        // Iniciar navegador
        log('Iniciando navegador...', 'info');
        browser = await puppeteer.launch({
            headless: CONFIG.headless,
            slowMo: CONFIG.slowMo,
            args: [
                '--start-maximized',
                '--disable-blink-features=AutomationControlled'
            ]
        });

        // Crear nueva página
        page = await browser.newPage();
        await page.setViewport(CONFIG.viewport);
        
        // Configurar timeout
        page.setDefaultTimeout(CONFIG.waitTimeout);
        page.setDefaultNavigationTimeout(CONFIG.waitTimeout * 2);

        // Ejecutar pasos de la demostración
        const steps = [
            { name: 'Login', fn: step1_Login },
            { name: 'KPIs Ejecutivos', fn: step2_KPIsEjecutivos },
            { name: 'Puntos Negros', fn: step3_PuntosNegros },
            { name: 'Velocidad', fn: step4_Velocidad },
            { name: 'Sesiones y Recorridos', fn: step5_SesionesRecorridos }
        ];

        let successCount = 0;
        for (const step of steps) {
            log(`\n▶️  Ejecutando paso: ${step.name}`, 'info');
            const success = await step.fn(page);
            if (success) {
                successCount++;
                await delay(2000); // Pausa entre pasos
            } else {
                log(`⚠️  Paso ${step.name} tuvo errores, pero continuando...`, 'warning');
            }
        }

        // Screenshot final
        await delay(2000);
        await takeScreenshot(page, '99-final', 'Demostración completada');

        // Resumen
        log('\n' + '=' .repeat(60), 'info');
        log(`✅ Demostración completada: ${successCount}/${steps.length} pasos exitosos`, 'success');
        log(`📸 Screenshots guardados en: ${CONFIG.screenshotsDir}`, 'info');
        log('=' .repeat(60), 'info');

        // Mantener el navegador abierto por 5 segundos más para revisar
        log('Manteniendo navegador abierto por 5 segundos más...', 'info');
        await delay(5000);

    } catch (error) {
        log(`❌ Error fatal: ${error.message}`, 'error');
        log(error.stack, 'error');
    } finally {
        if (browser) {
            await browser.close();
            log('Navegador cerrado', 'info');
        }
    }
}

// Ejecutar si se llama directamente
if (require.main === module) {
    runAutomatedDemo().catch(console.error);
}

module.exports = { runAutomatedDemo };


