/**
 * TEST DE VALIDACIÓN FINAL
 * Usando el método que funcionó en tests anteriores
 */

const { chromium } = require('playwright');
const { logger } = require('./scripts/utils/logger');
const fs = require('fs');
const path = require('path');

const FRONTEND_URL = 'http://localhost:5174';
const SCREENSHOTS_DIR = path.join(__dirname, 'screenshots-validacion');

const TEST_USER = {
    email: 'antoniohermoso92@gmail.com',
    password: 'admin123'
};

if (!fs.existsSync(SCREENSHOTS_DIR)) {
    fs.mkdirSync(SCREENSHOTS_DIR);
}

async function testValidacionFinal() {
    logger.info('\n' + '='.repeat(80));
    logger.info('✅ VALIDACIÓN FINAL - FILTROS Y DATOS');
    logger.info('='.repeat(80) + '\n');
    
    const browser = await chromium.launch({ headless: false, slowMo: 1000 });
    const context = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
    const page = await context.newPage();
    
    // Capturar peticiones relevantes
    page.on('request', req => {
        if (req.url().includes('hotspots') || req.url().includes('speed') || req.url().includes('operational-keys')) {
            logger.info(`\n📡 REQUEST: ${req.method()} ${req.url()}`);
        }
    });
    
    page.on('response', async resp => {
        if (resp.url().includes('hotspots') || resp.url().includes('speed') || resp.url().includes('operational-keys')) {
            logger.info(`📥 RESPONSE: ${resp.status()}`);
            try {
                const json = await resp.json();
                if (json.data?.clusters) logger.info(`   ✅ Clusters: ${json.data.clusters.length}`);
                if (json.data?.totalClusters) logger.info(`   ✅ Total Clusters: ${json.data.totalClusters}`);
                if (json.data?.violations) logger.info(`   ✅ Violations: ${json.data.violations.length}`);
            } catch (e) {}
        }
    });
    
    try {
        // LOGIN (método que funcionó)
        logger.info('🔐 Realizando login...');
        await page.goto(FRONTEND_URL, { waitUntil: 'domcontentloaded' });
        await page.waitForTimeout(3000);
        
        const allInputs = await page.$$('input');
        logger.info(`   Inputs encontrados: ${allInputs.length}`);
        
        if (allInputs.length >= 2) {
            await allInputs[0].click();
            await page.keyboard.press('Control+A');
            await page.keyboard.type(TEST_USER.email);
            await page.waitForTimeout(1000);
            
            await allInputs[1].click();
            await page.keyboard.press('Control+A');
            await page.keyboard.type(TEST_USER.password);
            await page.waitForTimeout(1000);
        }
        
        const loginButton = await page.$('button:has-text("LOGIN_BUTTON")');
        if (loginButton) {
            logger.info('   Clickeando LOGIN_BUTTON...');
            await loginButton.click();
        }
        
        await page.waitForTimeout(10000);
        await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '01-despues-login.png') });
        logger.info('   ✅ Login completado\n');
        
        // Verificar que estamos en el dashboard
        const enDashboard = await page.evaluate(() => {
            return document.body.textContent.includes('Panel de Control') ||
                   document.body.textContent.includes('Horas de Conducción');
        });
        
        if (!enDashboard) {
            logger.info('⚠️  NO SE DETECTÓ EL DASHBOARD\n');
            await browser.close();
            return;
        }
        
        logger.info('✅ Dashboard detectado\n');
        
        // CLICK EN PUNTOS NEGROS (método que funcionó)
        logger.info('='.repeat(80));
        logger.info('🗺️  PROBANDO: PUNTOS NEGROS');
        logger.info('='.repeat(80) + '\n');
        
        const clickedPN = await page.evaluate(() => {
            const elementos = Array.from(document.querySelectorAll('*'));
            for (const el of elementos) {
                const text = el.textContent?.trim();
                if (text === 'Puntos Negros' && el.offsetParent !== null) {
                    el.click();
                    return true;
                }
            }
            return false;
        });
        
        if (clickedPN) {
            logger.info('✅ Click en Puntos Negros exitoso');
            await page.waitForTimeout(8000);
            await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '02-puntos-negros.png'), fullPage: true });
            
            // Extraer KPIs
            const kpis = await page.evaluate(() => {
                const extractNumber = (text, keyword) => {
                    const regex = new RegExp(keyword + '[^\\d]*(\\d+)', 'i');
                    const match = text.match(regex);
                    return match ? match[1] : '0';
                };
                
                const text = document.body.textContent;
                return {
                    totalClusters: extractNumber(text, 'Total Clusters'),
                    totalEventos: extractNumber(text, 'Total Eventos'),
                    graves: extractNumber(text, 'Graves'),
                    moderadas: extractNumber(text, 'Moderadas'),
                    leves: extractNumber(text, 'Leves')
                };
            });
            
            logger.info('\n📊 KPIs MOSTRADOS:');
            logger.info(`   Total Clusters: ${kpis.totalClusters}`);
            logger.info(`   Total Eventos: ${kpis.totalEventos}`);
            logger.info(`   Graves: ${kpis.graves}`);
            logger.info(`   Moderadas: ${kpis.moderadas}`);
            logger.info(`   Leves: ${kpis.leves}\n`);
            
            if (kpis.totalClusters !== '0') {
                logger.info('   ✅ PUNTOS NEGROS MOSTRANDO DATOS\n');
            } else {
                logger.info('   ⚠️  PUNTOS NEGROS MUESTRA 0\n');
            }
        } else {
            logger.info('⚠️  No se pudo hacer click en Puntos Negros\n');
        }
        
        // CLICK EN VELOCIDAD
        logger.info('='.repeat(80));
        logger.info('🚗 PROBANDO: VELOCIDAD');
        logger.info('='.repeat(80) + '\n');
        
        const clickedVel = await page.evaluate(() => {
            const elementos = Array.from(document.querySelectorAll('*'));
            for (const el of elementos) {
                const text = el.textContent?.trim();
                if (text === 'Velocidad' && el.offsetParent !== null) {
                    el.click();
                    return true;
                }
            }
            return false;
        });
        
        if (clickedVel) {
            logger.info('✅ Click en Velocidad exitoso');
            await page.waitForTimeout(8000);
            await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '03-velocidad.png'), fullPage: true });
            
            // Extraer KPIs
            const kpis = await page.evaluate(() => {
                const extractNumber = (text, keyword) => {
                    const regex = new RegExp(keyword + '[^\\d]*(\\d+)', 'i');
                    const match = text.match(regex);
                    return match ? match[1] : '0';
                };
                
                const text = document.body.textContent;
                return {
                    total: extractNumber(text, 'Total:'),
                    graves: extractNumber(text, 'Graves'),
                    leves: extractNumber(text, 'Leves'),
                    correctos: extractNumber(text, 'Correctos')
                };
            });
            
            logger.info('\n📊 KPIs MOSTRADOS:');
            logger.info(`   Total: ${kpis.total}`);
            logger.info(`   Graves: ${kpis.graves}`);
            logger.info(`   Leves: ${kpis.leves}`);
            logger.info(`   Correctos: ${kpis.correctos}\n`);
            
            if (kpis.total !== '0') {
                logger.info('   ✅ VELOCIDAD MOSTRANDO DATOS\n');
            } else {
                logger.info('   ⚠️  VELOCIDAD MUESTRA 0\n');
            }
        } else {
            logger.info('⚠️  No se pudo hacer click en Velocidad\n');
        }
        
        logger.info('='.repeat(80));
        logger.info(`📁 Screenshots en: ${SCREENSHOTS_DIR}`);
        logger.info('='.repeat(80) + '\n');
        
    } catch (error) {
        logger.error('❌ Error:', error.message);
        await page.screenshot({ path: path.join(SCREENSHOTS_DIR, 'ERROR.png') });
    } finally {
        await page.waitForTimeout(3000);
        await browser.close();
    }
}

testValidacionFinal().catch((e) => logger.error(e));

