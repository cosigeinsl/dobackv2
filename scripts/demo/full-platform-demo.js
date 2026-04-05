/**
 * 🎬 DobackSoft — Demo Completo de Plataforma
 *
 * Recorre el 100% de las pantallas de DobackSoft:
 *   • Core (Dashboard, Stability, Telemetry, AI, Operations, Reports, Geofences, Vehicles, Admin...)
 *   • Formación Legacy (Visor, Casos, Evaluación, Conductores, Comparador, Subida Manual)
 *   • Training Module (Kiosk, Student, Instructor, Admin — auth separada)
 *
 * Uso:
 *   node scripts/demo/full-platform-demo.js                    # ventana visible
 *   node scripts/demo/full-platform-demo.js --headless          # sin ventana
 *   node scripts/demo/full-platform-demo.js --section=core      # solo core
 *   node scripts/demo/full-platform-demo.js --section=formacion # solo formación
 *   node scripts/demo/full-platform-demo.js --section=training  # solo training
 *
 * Requisitos:
 *   - Backend corriendo en localhost:9998
 *   - Frontend corriendo en localhost:5174
 *   - npm install puppeteer (en scripts/demo/)
 */

const puppeteer = require('puppeteer');
const fs = require('fs').promises;
const fsSync = require('fs');
const path = require('path');
const { spawn } = require('child_process');

// ─────────────────────────────────────────────
// CONFIG
// ─────────────────────────────────────────────
const CONFIG = {
  baseUrl: 'http://localhost:5174',
  // Core auth
  loginEmail: 'manager@cmadrid.com',
  loginPassword: 'admin123',
  // Training auth (dev mode)
  trainingKioskCode: 'KIOSK-01',
  trainingDevIdentifier: 'admin',
  // Browser — usa Chrome del sistema para evitar crashes de Chromium bundled en macOS
  executablePath: (() => {
    const chromePaths = [
      '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
      '/Applications/Chromium.app/Contents/MacOS/Chromium',
    ];
    const fs = require('fs');
    return chromePaths.find(p => fs.existsSync(p)) || undefined;
  })(),
  headless: process.argv.includes('--headless'),
  slowMo: 600,
  screenshotsDir: path.join(__dirname, '../../temp/demo-screenshots-full'),
  videoDir: path.join(__dirname, '../../temp/demo-video'),
  waitTimeout: 12000,
  viewport: { width: 1920, height: 1080 },
  // Section filter
  section: (() => {
    const arg = process.argv.find(a => a.startsWith('--section='));
    return arg ? arg.split('=')[1] : 'all';
  })(),
};

// ─────────────────────────────────────────────
// HELPERS
// ─────────────────────────────────────────────
const delay = (ms) => new Promise(resolve => setTimeout(resolve, ms));
let screenshotCounter = 0;

function log(msg, level = 'info') {
  const time = new Date().toLocaleTimeString();
  const prefix = { info: '  ', success: '✅', error: '❌', warn: '⚠️', section: '📋' }[level] || '  ';
  console.log(`[${time}] ${prefix} ${msg}`);
}

function sectionHeader(name) {
  console.log('\n' + '═'.repeat(70));
  log(name, 'section');
  console.log('═'.repeat(70));
}

async function screenshot(page, name, description = '') {
  screenshotCounter++;
  const num = String(screenshotCounter).padStart(3, '0');
  const filename = `${num}-${name}.png`;
  const filepath = path.join(CONFIG.screenshotsDir, filename);
  try {
    await page.screenshot({ path: filepath, fullPage: false });
    log(`📸 ${num} ${name}${description ? ` — ${description}` : ''}`);
  } catch (e) {
    log(`Screenshot failed: ${name} — ${e.message}`, 'warn');
  }
  return filepath;
}

async function highlight(page, selector, duration = 1500) {
  try {
    await page.evaluate((sel, dur) => {
      const el = document.querySelector(sel);
      if (!el) return;
      const orig = el.style.cssText;
      el.style.cssText = `${orig}; outline: 4px solid #ff0000 !important; outline-offset: 4px !important; box-shadow: 0 0 20px rgba(255,0,0,0.7) !important; z-index: 99999; position: relative;`;
      setTimeout(() => { el.style.cssText = orig; }, dur);
    }, selector, duration);
    await delay(duration + 200);
  } catch { /* element not found — skip */ }
}

async function scrollDown(page, fraction = 0.5) {
  await page.evaluate((f) => {
    window.scrollTo({ top: document.body.scrollHeight * f, behavior: 'smooth' });
  }, fraction);
  await delay(800);
}

async function scrollTop(page) {
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'smooth' }));
  await delay(500);
}

/**
 * Scroll suave por toda la página, parando en cada "viewport" para que se vea bien.
 * Simula a un humano revisando la página de arriba a abajo.
 */
async function smoothScrollEntirePage(page, pauseMs = 1200) {
  await page.evaluate(() => window.scrollTo({ top: 0 }));
  await delay(300);

  const totalHeight = await page.evaluate(() => document.body.scrollHeight);
  const viewportHeight = await page.evaluate(() => window.innerHeight);
  const scrollStep = Math.floor(viewportHeight * 0.7); // 70% del viewport por paso
  let currentPos = 0;

  while (currentPos < totalHeight) {
    currentPos += scrollStep;
    await page.evaluate((pos) => {
      window.scrollTo({ top: pos, behavior: 'smooth' });
    }, currentPos);
    await delay(pauseMs);
  }

  // Volver arriba suavemente
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'smooth' }));
  await delay(500);
}

// ─────────────────────────────────────────────
// VIDEO RECORDING via macOS screen capture (ffmpeg avfoundation)
// ─────────────────────────────────────────────
let ffmpegProcess = null;

async function startVideoRecording() {
  await fs.mkdir(CONFIG.videoDir, { recursive: true });
  const videoPath = path.join(CONFIG.videoDir, 'dobacksoft-demo-full.mp4');

  // Captura de pantalla del escritorio completo via avfoundation
  ffmpegProcess = spawn('ffmpeg', [
    '-y',
    '-f', 'avfoundation',
    '-framerate', '10',
    '-capture_cursor', '1',
    '-i', '1:none',              // screen index 1 (main display), no audio
    '-c:v', 'libx264',
    '-preset', 'ultrafast',
    '-crf', '28',
    '-pix_fmt', 'yuv420p',
    '-vf', 'scale=1920:1080',
    videoPath,
  ], { stdio: ['pipe', 'ignore', 'ignore'] });

  ffmpegProcess.on('error', (e) => log(`ffmpeg error: ${e.message}`, 'warn'));

  log(`🎥 Grabando pantalla → ${videoPath}`);
  return videoPath;
}

async function stopVideoRecording() {
  if (ffmpegProcess) {
    return new Promise((resolve) => {
      ffmpegProcess.stdin.write('q'); // ffmpeg quit gracefully
      ffmpegProcess.on('close', (code) => {
        log(`🎥 Video finalizado (code ${code})`);
        resolve();
      });
      setTimeout(() => { try { ffmpegProcess.kill('SIGINT'); } catch {} resolve(); }, 5000);
    });
  }
}

async function navigateTo(page, urlPath, waitMs = 2500) {
  const url = `${CONFIG.baseUrl}${urlPath}`;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      await delay(500);
      await page.goto(url, { waitUntil: 'domcontentloaded', timeout: CONFIG.waitTimeout * 2 });
      await delay(waitMs);
      return; // success
    } catch (e) {
      const isFatal = e.message.includes('main frame') || e.message.includes('Session closed') || e.message.includes('Target closed');
      if (isFatal && attempt < 2) {
        log(`Nav error ${urlPath} (intento ${attempt + 1}) — esperando...`, 'warn');
        await delay(3000);
        continue;
      }
      if (!isFatal) {
        // Timeout — page probably loaded partially, continue
        log(`Nav timeout ${urlPath} — continuando`, 'warn');
        await delay(waitMs);
        return;
      }
      log(`Nav falló ${urlPath} tras ${attempt + 1} intentos`, 'warn');
    }
  }
}

async function typeInto(page, selector, text) {
  try {
    await page.waitForSelector(selector, { visible: true, timeout: 5000 });
    await page.focus(selector);
    await delay(200);
    await page.keyboard.type(text, { delay: 40 });
    await delay(300);
  } catch (e) {
    log(`Type failed on ${selector}: ${e.message}`, 'warn');
  }
}

async function clickSafe(page, selector) {
  try {
    await page.waitForSelector(selector, { visible: true, timeout: 5000 });
    await page.click(selector);
    await delay(500);
  } catch (e) {
    log(`Click failed on ${selector}: ${e.message}`, 'warn');
  }
}

async function clickByText(page, text) {
  try {
    await page.evaluate((t) => {
      const els = [...document.querySelectorAll('button, a, [role="tab"], [role="button"]')];
      const el = els.find(e => e.textContent.trim().includes(t));
      if (el) el.click();
    }, text);
    await delay(1000);
  } catch { /* not found */ }
}

/**
 * Explorar una página de verdad: scroll suave por todo el contenido,
 * highlight de elementos importantes, screenshot al inicio y al final.
 * Simula un humano revisando la pantalla completa.
 */
async function capturePage(page, id, label, options = {}) {
  const { highlightSelectors = [], extraWait = 0 } = options;

  try {
    log(`→ ${label}`);
    if (extraWait) await delay(extraWait);

    // Screenshot inicial (top de la página)
    await page.evaluate(() => window.scrollTo({ top: 0 }));
    await delay(500);
    await screenshot(page, `${id}-top`, `${label} (top)`);

    // Highlight elementos clave si los hay
    for (const sel of highlightSelectors) {
      await highlight(page, sel, 1200);
    }

    // Intentar clicar tabs visibles para mostrar contenido
    await page.evaluate(() => {
      const tabs = document.querySelectorAll('[role="tab"]:not([aria-selected="true"])');
      if (tabs.length > 0 && tabs.length <= 8) {
        // Clicar el primer tab no seleccionado para mostrar variedad
        tabs[0].click();
      }
    });
    await delay(800);

    // Scroll suave por TODA la página — como un humano revisando
    await smoothScrollEntirePage(page, 1000);

    // Screenshot final (volvió arriba)
    await screenshot(page, `${id}-full`, `${label} (revisado)`);

  } catch (e) {
    log(`capturePage error en ${label}: ${e.message}`, 'warn');
  }
}


// ═══════════════════════════════════════════════
//  SECTION 1: CORE — DobackSoft Principal
// ═══════════════════════════════════════════════

async function demoCore(page) {
  sectionHeader('SECCIÓN 1: DOBACKSOFT CORE');

  // ── 1.1 Login ──────────────────────────
  log('Paso 1.1: Login', 'info');
  await navigateTo(page, '/login');
  await screenshot(page, 'login-screen', 'Pantalla de login');

  const submitSel = 'button[type="submit"]';

  // Escribir credenciales via evaluate (evita nodos invalidados por CDP screencast)
  await delay(1500);
  await page.evaluate((email, pass) => {
    const inputs = document.querySelectorAll('input[type="text"], input[type="password"]');
    if (inputs.length >= 2) {
      const nativeInputValueSetter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
      nativeInputValueSetter.call(inputs[0], email);
      inputs[0].dispatchEvent(new Event('input', { bubbles: true }));
      nativeInputValueSetter.call(inputs[1], pass);
      inputs[1].dispatchEvent(new Event('input', { bubbles: true }));
    }
  }, CONFIG.loginEmail, CONFIG.loginPassword);
  await delay(500);
  await screenshot(page, 'login-credentials', 'Credenciales escritas');
  await clickSafe(page, submitSel);
  await delay(4000);
  await screenshot(page, 'login-done', 'Login completado — Dashboard cargando');
  log('Login completado', 'success');

  // ── 1.2 Dashboard tabs ─────────────────
  const dashboardTabs = [
    { path: '/dashboard/panel',            id: 'dash-panel',     label: 'Dashboard — KPIs Ejecutivos' },
    { path: '/dashboard/estados-tiempos',  id: 'dash-estados',   label: 'Dashboard — Estados y Tiempos' },
    { path: '/dashboard/puntos-negros',    id: 'dash-pnegros',   label: 'Dashboard — Puntos Negros' },
    { path: '/dashboard/velocidad',        id: 'dash-velocidad', label: 'Dashboard — Velocidad' },
    { path: '/dashboard/sesiones',         id: 'dash-sesiones',  label: 'Dashboard — Sesiones' },
    { path: '/dashboard/visor-operativo',  id: 'dash-visor',     label: 'Dashboard — Visor Operativo' },
    { path: '/dashboard/tendencias',       id: 'dash-tendencias', label: 'Dashboard — Tendencias' },
  ];

  sectionHeader('1.2 Dashboard — Todas las pestañas');
  for (const tab of dashboardTabs) {
    try {
      await navigateTo(page, tab.path);
      await capturePage(page, tab.id, tab.label, {
        highlightSelectors: ['[class*="filter"]', '[class*="Filter"]', '[class*="card"]'],
      });
    } catch (e) { log(`Skip ${tab.id}: ${e.message}`, 'warn'); }
  }
  log('Dashboard completo', 'success');

  // ── 1.3 Stability ─────────────────────
  const stabilityTabs = [
    { path: '/stability',             id: 'stab-main',    label: 'Estabilidad — Principal' },
    { path: '/stability/analisis',    id: 'stab-analisis', label: 'Estabilidad — Análisis' },
    { path: '/stability/comparacion', id: 'stab-comp',    label: 'Estabilidad — Comparación' },
    { path: '/stability/mapa',        id: 'stab-mapa',    label: 'Estabilidad — Mapa GPS' },
    { path: '/stability/metricas',    id: 'stab-metrics', label: 'Estabilidad — Métricas' },
    { path: '/stability/graficas',    id: 'stab-charts',  label: 'Estabilidad — Gráficas' },
  ];

  sectionHeader('1.3 Estabilidad — Todas las pestañas');
  for (const tab of stabilityTabs) {
    try {
      await navigateTo(page, tab.path);
      await capturePage(page, tab.id, tab.label, {
        highlightSelectors: ['.leaflet-container', 'canvas', '[class*="chart"]'],
      });
    } catch (e) { log(`Skip ${tab.id}: ${e.message}`, 'warn'); }
  }
  log('Estabilidad completo', 'success');

  // ── 1.4 Telemetry ─────────────────────
  const telemetryTabs = [
    { path: '/telemetry',              id: 'tele-main',    label: 'Telemetría — Principal' },
    { path: '/telemetry/tiempo-real',  id: 'tele-realtime', label: 'Telemetría — Tiempo Real' },
    { path: '/telemetry/mapa',         id: 'tele-mapa',    label: 'Telemetría — Mapa' },
    { path: '/telemetry/comparador',   id: 'tele-comp',    label: 'Telemetría — Comparador' },
    { path: '/telemetry/replay',       id: 'tele-replay',  label: 'Telemetría — Replay' },
    { path: '/telemetry/metricas',     id: 'tele-metrics', label: 'Telemetría — Métricas' },
  ];

  sectionHeader('1.4 Telemetría — Todas las pestañas');
  for (const tab of telemetryTabs) {
    try {
      await navigateTo(page, tab.path);
      await capturePage(page, tab.id, tab.label, {
        highlightSelectors: ['.leaflet-container', 'canvas', '[class*="gauge"]'],
      });
    } catch (e) { log(`Skip ${tab.id}: ${e.message}`, 'warn'); }
  }
  log('Telemetría completo', 'success');

  // ── 1.5 AI ─────────────────────────────
  const aiTabs = [
    { path: '/ai',               id: 'ai-main',       label: 'IA — Principal' },
    { path: '/ai/explicaciones', id: 'ai-explain',    label: 'IA — Explicaciones' },
    { path: '/ai/chat',          id: 'ai-chat',       label: 'IA — Chat' },
    { path: '/ai/sugerencias',   id: 'ai-suggest',    label: 'IA — Sugerencias' },
    { path: '/ai/analisis',      id: 'ai-analysis',   label: 'IA — Análisis Avanzado' },
    { path: '/ai/diagnostico',   id: 'ai-diag',       label: 'IA — Diagnóstico' },
  ];

  sectionHeader('1.5 Inteligencia Artificial — Todas las pestañas');
  for (const tab of aiTabs) {
    try {
      await navigateTo(page, tab.path);
      await capturePage(page, tab.id, tab.label, {
      });
    } catch (e) { log(`Skip ${tab.id}: ${e.message}`, 'warn'); }
  }
  log('IA completo', 'success');

  // ── 1.6 Operations ────────────────────
  const opsTabs = [
    { path: '/operations',                id: 'ops-main',   label: 'Operaciones — Principal' },
    { path: '/operations/eventos',        id: 'ops-events', label: 'Operaciones — Eventos' },
    { path: '/operations/alertas',        id: 'ops-alerts', label: 'Operaciones — Alertas' },
    { path: '/operations/mantenimiento',  id: 'ops-maint',  label: 'Operaciones — Mantenimiento' },
    { path: '/operations/ingestion',      id: 'ops-ingest', label: 'Operaciones — Ingestion' },
  ];

  sectionHeader('1.6 Operaciones — Todas las pestañas');
  for (const tab of opsTabs) {
    try {
      await navigateTo(page, tab.path);
      await capturePage(page, tab.id, tab.label, {
        highlightSelectors: ['table', '[class*="Table"]', '[class*="alert"]'],
      });
    } catch (e) { log(`Skip ${tab.id}: ${e.message}`, 'warn'); }
  }
  log('Operaciones completo', 'success');

  // ── 1.7 Reports ───────────────────────
  const reportTabs = [
    { path: '/reports',            id: 'rep-main',      label: 'Reportes — Principal' },
    { path: '/reports/generar',    id: 'rep-generate',  label: 'Reportes — Generar' },
    { path: '/reports/automatico', id: 'rep-auto',      label: 'Reportes — Automático' },
    { path: '/reports/plantillas', id: 'rep-templates', label: 'Reportes — Plantillas' },
    { path: '/reports/historial',  id: 'rep-history',   label: 'Reportes — Historial' },
  ];

  sectionHeader('1.7 Reportes — Todas las pestañas');
  for (const tab of reportTabs) {
    try {
      await navigateTo(page, tab.path);
      await capturePage(page, tab.id, tab.label, {
      });
    } catch (e) { log(`Skip ${tab.id}: ${e.message}`, 'warn'); }
  }
  log('Reportes completo', 'success');

  // ── 1.8 Standalone pages ──────────────
  const standalonePages = [
    { path: '/vehicles',          id: 'vehicles',      label: 'Gestión de Vehículos' },
    { path: '/geofences',         id: 'geofences',     label: 'Geocercas' },
    { path: '/alerts',            id: 'alerts-mgr',    label: 'Gestor de Alertas' },
    { path: '/command-center',    id: 'command-center', label: 'Centro de Mando' },
    { path: '/route-analysis',    id: 'route-analysis', label: 'Análisis de Rutas' },
    { path: '/events',            id: 'events',        label: 'Log de Eventos' },
    { path: '/analytics',         id: 'analytics',     label: 'Analytics' },
    { path: '/knowledge-base',    id: 'knowledge',     label: 'Base de Conocimiento' },
    { path: '/maintenance',       id: 'maintenance',   label: 'Mantenimiento' },
    { path: '/upload',            id: 'upload',        label: 'Subir Archivos' },
    { path: '/upload-session',    id: 'upload-session', label: 'Subir Sesión' },
    { path: '/ingestion',         id: 'ingestion',     label: 'Dashboard de Ingesta' },
    { path: '/notificaciones',    id: 'notif',         label: 'Notificaciones' },
    { path: '/profile',           id: 'profile',       label: 'Mi Perfil' },
    { path: '/settings',          id: 'settings',      label: 'Configuración' },
  ];

  sectionHeader('1.8 Páginas Independientes');
  for (const pg of standalonePages) {
    try {
      await navigateTo(page, pg.path);
      await capturePage(page, pg.id, pg.label, {
        highlightSelectors: ['.leaflet-container', 'table', '[class*="card"]'],
      });
    } catch (e) { log(`Skip ${pg.id}: ${e.message}`, 'warn'); }
  }
  log('Páginas independientes completo', 'success');

  // ── 1.9 Admin ─────────────────────────
  const adminPages = [
    { path: '/inicio',            id: 'admin-inicio',  label: 'Admin — Directorio de Módulos' },
    { path: '/gestion-flota',     id: 'admin-flota',   label: 'Admin — Gestión de Flota' },
    { path: '/admin',             id: 'admin-config',  label: 'Admin — Configuración del Sistema' },
    { path: '/admin/ingestion',   id: 'admin-ingest',  label: 'Admin — Ingesta Automática' },
    { path: '/admin/operations',  id: 'admin-ops',     label: 'Admin — Panel de Operaciones' },
    { path: '/admin/test',        id: 'admin-test',    label: 'Admin — Página de Test' },
    { path: '/admin/ideas',       id: 'admin-ideas',   label: 'Admin — Ideas / Backlog' },
    { path: '/administration',    id: 'admin-users',   label: 'Admin — Usuarios y Organizaciones' },
    { path: '/observability',     id: 'admin-obs',     label: 'Admin — Observabilidad' },
    { path: '/diagnostics',       id: 'admin-diag',    label: 'Admin — Diagnósticos del Sistema' },
    { path: '/system-status',     id: 'admin-status',  label: 'Admin — Estado del Sistema' },
    { path: '/data-consistency',  id: 'admin-consist', label: 'Admin — Consistencia de Datos' },
    { path: '/debug/daily',       id: 'admin-debug',   label: 'Admin — Debug Análisis Diario' },
  ];

  sectionHeader('1.9 Administración');
  for (const pg of adminPages) {
    try {
      await navigateTo(page, pg.path);
      await capturePage(page, pg.id, pg.label, {
      });
    } catch (e) { log(`Skip ${pg.id}: ${e.message}`, 'warn'); }
  }
  log('Administración completo', 'success');
}


// ═══════════════════════════════════════════════
//  SECTION 2: FORMACIÓN LEGACY
// ═══════════════════════════════════════════════

async function demoFormacion(page) {
  sectionHeader('SECCIÓN 2: FORMACIÓN (Legacy)');

  // Asumimos que ya estamos logueados como admin (tiene acceso a formación)
  const formPages = [
    { path: '/formacion/visor',          id: 'form-visor',    label: 'Formación — Visor de Sesiones' },
    { path: '/formacion/casos',          id: 'form-casos',    label: 'Formación — Casos de Estudio' },
    { path: '/formacion/evaluacion',     id: 'form-eval',     label: 'Formación — Evaluación' },
    { path: '/formacion/conductores',    id: 'form-conduct',  label: 'Formación — Conductores' },
    { path: '/formacion/comparador',     id: 'form-comp',     label: 'Formación — Comparador' },
    { path: '/formacion/subida-manual',  id: 'form-upload',   label: 'Formación — Subida Manual' },
  ];

  for (const pg of formPages) {
    try {
      await navigateTo(page, pg.path);
      await capturePage(page, pg.id, pg.label, {
        highlightSelectors: ['.leaflet-container', 'table', '[class*="card"]', 'canvas'],
      });
    } catch (e) { log(`Skip ${pg.id}: ${e.message}`, 'warn'); }
  }
  log('Formación Legacy completo', 'success');
}


// ═══════════════════════════════════════════════
//  SECTION 3: TRAINING MODULE (auth separada)
// ═══════════════════════════════════════════════

async function demoTraining(page) {
  sectionHeader('SECCIÓN 3: TRAINING MODULE');

  // ── 3.1 Kiosk screen ──────────────────
  log('Paso 3.1: Kiosk — pantalla pública');
  await navigateTo(page, '/training/kiosk');
  await screenshot(page, 'train-kiosk', 'Training — Pantalla de Kiosk');

  // Intentar login dev (necesita VITE_TRAINING_DEV_LOGIN=true en el frontend)
  log('Intentando dev login para Training...');

  // Check if dev login panel is visible
  const hasDevLogin = await page.evaluate(() => {
    const el = document.querySelector('[class*="dev"], [data-testid*="dev"], input[placeholder*="dentif"]');
    return !!el;
  });

  if (hasDevLogin) {
    log('Dev login disponible — autenticando...');
    // Try to find and fill the dev login
    await page.evaluate(() => {
      const inputs = [...document.querySelectorAll('input')];
      const devInput = inputs.find(i =>
        i.placeholder?.toLowerCase().includes('identif') ||
        i.placeholder?.toLowerCase().includes('uid') ||
        i.name?.includes('identifier')
      );
      if (devInput) {
        devInput.focus();
        devInput.value = '';
      }
    });
    await delay(300);

    // Type identifier
    const identifierInput = await page.$('input[placeholder*="dentif"], input[placeholder*="UID"], input[name*="identifier"], input[name*="uid"]');
    if (identifierInput) {
      await identifierInput.type(CONFIG.trainingDevIdentifier, { delay: 40 });
      await delay(300);
    }

    // Submit
    await page.evaluate(() => {
      const btns = [...document.querySelectorAll('button')];
      const loginBtn = btns.find(b =>
        b.textContent.includes('Entrar') ||
        b.textContent.includes('Login') ||
        b.textContent.includes('Acceder') ||
        b.type === 'submit'
      );
      if (loginBtn) loginBtn.click();
    });
    await delay(3000);
    await screenshot(page, 'train-login-done', 'Training — Login completado');
    log('Training login completado', 'success');
  } else {
    log('Dev login NO disponible — capturando pantallas sin auth interactivo', 'warn');
    log('Para habilitar: VITE_TRAINING_DEV_LOGIN=true en frontend/.env', 'warn');
  }

  // ── 3.2 Student page ──────────────────
  log('Paso 3.2: Student Page');
  await navigateTo(page, '/training/student');
  await capturePage(page, 'train-student', 'Training — Vista de Alumno', {
  });

  // ── 3.3 Instructor pages ──────────────
  const instructorPages = [
    { path: '/training/instructor/students', id: 'train-inst-students', label: 'Training Instructor — Lista de Alumnos' },
  ];

  sectionHeader('3.3 Training — Instructor');
  for (const pg of instructorPages) {
    await navigateTo(page, pg.path);
    await capturePage(page, pg.id, pg.label, {
      highlightSelectors: ['table', '[class*="card"]'],
    });
  }

  // Try to click first student to see detail
  log('Intentando abrir detalle de alumno...');
  const firstStudentClicked = await page.evaluate(() => {
    const rows = document.querySelectorAll('tr[class*="cursor"], tbody tr, [class*="student"]');
    if (rows.length > 1) { rows[1].click(); return true; }
    const cards = document.querySelectorAll('[class*="card"][class*="student"], [class*="Card"]');
    if (cards.length > 0) { cards[0].click(); return true; }
    return false;
  });
  if (firstStudentClicked) {
    await delay(2000);
    await capturePage(page, 'train-inst-student-detail', 'Training Instructor — Detalle de Alumno', {
    });

    // Try to click first session
    log('Intentando abrir detalle de sesión...');
    const sessionClicked = await page.evaluate(() => {
      const rows = document.querySelectorAll('tr[class*="cursor"], tbody tr');
      if (rows.length > 1) { rows[1].click(); return true; }
      return false;
    });
    if (sessionClicked) {
      await delay(2000);
      await capturePage(page, 'train-inst-session-detail', 'Training Instructor — Detalle de Sesión', {
      });
    }
  }
  log('Instructor completo', 'success');

  // ── 3.4 Admin pages ───────────────────
  const adminPages = [
    { path: '/training/admin/routes',              id: 'train-adm-routes',     label: 'Training Admin — Rutas' },
    { path: '/training/admin/rfid',                id: 'train-adm-rfid',       label: 'Training Admin — RFID' },
    { path: '/training/admin/kiosks',              id: 'train-adm-kiosks',     label: 'Training Admin — Kiosks' },
    { path: '/training/admin/sessions/unassigned',  id: 'train-adm-unassign',  label: 'Training Admin — Sesiones Sin Asignar' },
    { path: '/training/admin/subida-manual',       id: 'train-adm-upload',     label: 'Training Admin — Subida Manual' },
    { path: '/training/admin/audit-log',           id: 'train-adm-audit',      label: 'Training Admin — Audit Log' },
    { path: '/training/admin/exam-config',         id: 'train-adm-exam',       label: 'Training Admin — Config de Exámenes' },
    { path: '/training/admin/users',               id: 'train-adm-users',      label: 'Training Admin — Usuarios' },
    { path: '/training/admin/comparar',            id: 'train-adm-compare',    label: 'Training Admin — Comparador' },
  ];

  sectionHeader('3.4 Training — Administración');
  for (const pg of adminPages) {
    try {
      await navigateTo(page, pg.path);
      await capturePage(page, pg.id, pg.label, {
        highlightSelectors: ['table', '[class*="card"]', 'form'],
      });
    } catch (e) { log(`Skip ${pg.id}: ${e.message}`, 'warn'); }
  }
  log('Training Admin completo', 'success');
}


// ═══════════════════════════════════════════════
//  MAIN
// ═══════════════════════════════════════════════

async function main() {
  console.log('\n');
  console.log('╔══════════════════════════════════════════════════════════════════╗');
  console.log('║          🎬 DobackSoft — Demo Completo de Plataforma           ║');
  console.log('║                  Core + Formación + Training                    ║');
  console.log('╚══════════════════════════════════════════════════════════════════╝');
  console.log('');
  log(`Modo: ${CONFIG.headless ? 'headless' : 'ventana visible'}`);
  log(`Sección: ${CONFIG.section}`);
  log(`Screenshots: ${CONFIG.screenshotsDir}`);
  console.log('');

  // Create screenshots dir
  await fs.mkdir(CONFIG.screenshotsDir, { recursive: true });

  // Launch browser
  const launchOpts = {
    headless: CONFIG.headless ? 'new' : false,
    slowMo: CONFIG.slowMo,
    defaultViewport: null, // Chrome controla el viewport — pantalla completa real
    args: ['--start-maximized', '--disable-blink-features=AutomationControlled', '--no-sandbox', '--force-device-scale-factor=1', '--window-size=1920,1080'],
  };
  if (CONFIG.executablePath) {
    launchOpts.executablePath = CONFIG.executablePath;
    log(`Usando Chrome: ${CONFIG.executablePath}`);
  }
  const browser = await puppeteer.launch(launchOpts);

  const page = await browser.newPage();
  page.setDefaultTimeout(CONFIG.waitTimeout);
  page.setDefaultNavigationTimeout(CONFIG.waitTimeout * 2);

  const startTime = Date.now();
  const results = { core: null, formacion: null, training: null };

  // Iniciar grabación de video (captura de pantalla del escritorio)
  let videoPath = null;
  try {
    videoPath = await startVideoRecording();
  } catch (e) {
    log(`No se pudo iniciar grabación: ${e.message}`, 'warn');
  }

  try {
    // ── CORE ──
    if (CONFIG.section === 'all' || CONFIG.section === 'core') {
      try {
        await demoCore(page);
        results.core = 'success';
      } catch (e) {
        log(`Error en Core: ${e.message}`, 'error');
        results.core = 'error';
      }
    }

    // ── FORMACIÓN ──
    if (CONFIG.section === 'all' || CONFIG.section === 'formacion') {
      try {
        // Si no hicimos core, necesitamos login
        if (CONFIG.section === 'formacion') {
          await navigateTo(page, '/login');
          await delay(1500);
          await page.evaluate((email, pass) => {
            const inputs = document.querySelectorAll('input[type="text"], input[type="password"]');
            if (inputs.length >= 2) {
              const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
              setter.call(inputs[0], email);
              inputs[0].dispatchEvent(new Event('input', { bubbles: true }));
              setter.call(inputs[1], pass);
              inputs[1].dispatchEvent(new Event('input', { bubbles: true }));
            }
          }, CONFIG.loginEmail, CONFIG.loginPassword);
          await clickSafe(page, 'button[type="submit"]');
          await delay(4000);
        }
        await demoFormacion(page);
        results.formacion = 'success';
      } catch (e) {
        log(`Error en Formación: ${e.message}`, 'error');
        results.formacion = 'error';
      }
    }

    // ── TRAINING ──
    if (CONFIG.section === 'all' || CONFIG.section === 'training') {
      try {
        await demoTraining(page);
        results.training = 'success';
      } catch (e) {
        log(`Error en Training: ${e.message}`, 'error');
        results.training = 'error';
      }
    }

  } catch (e) {
    log(`Error fatal: ${e.message}`, 'error');
    console.error(e.stack);
  }

  // ── Summary ──
  const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);

  console.log('\n');
  console.log('╔══════════════════════════════════════════════════════════════════╗');
  console.log('║                     📊 RESUMEN DE DEMO                         ║');
  console.log('╠══════════════════════════════════════════════════════════════════╣');

  const icon = (r) => r === 'success' ? '✅' : r === 'error' ? '❌' : '⏭️ ';
  console.log(`║  Core:       ${icon(results.core)} ${(results.core || 'skipped').padEnd(48)}║`);
  console.log(`║  Formación:  ${icon(results.formacion)} ${(results.formacion || 'skipped').padEnd(48)}║`);
  console.log(`║  Training:   ${icon(results.training)} ${(results.training || 'skipped').padEnd(48)}║`);
  console.log('╠══════════════════════════════════════════════════════════════════╣');
  console.log(`║  Screenshots: ${String(screenshotCounter).padEnd(49)}║`);
  console.log(`║  Tiempo:      ${(elapsed + ' segundos').padEnd(49)}║`);
  console.log(`║  Directorio:  ${CONFIG.screenshotsDir.slice(-49).padEnd(49)}║`);
  console.log('╚══════════════════════════════════════════════════════════════════╝');

  // Parar grabación de video
  await stopVideoRecording();

  // Keep browser open briefly if not headless
  if (!CONFIG.headless) {
    log('Navegador abierto 3s para revisión...');
    await delay(3000);
  }

  await browser.close();

  if (videoPath) {
    log(`🎬 Video guardado en: ${videoPath}`);
  }
  log('Navegador cerrado. Demo finalizado.');
}

main().catch(console.error);
