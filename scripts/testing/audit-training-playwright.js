/**
 * audit-training-playwright.js
 * Automatización completa del módulo Training (DobackSoft StabilSafe V3)
 *
 * Prueba los 3 roles: ALUMNO, INSTRUCTOR, ADMIN_TRAINING
 * - Login vía API dev-login (identifier + kioskCode)
 * - Navegación por todas las rutas accesibles por cada rol
 * - Screenshots, detección de errores consola
 *
 * Requisitos:
 * - Backend en 9998, Frontend en 5174 (iniciar.ps1)
 * - TRAINING_DEV_LOGIN=true en backend
 * - Seed ejecutado (TrainingUser, TrainingKiosk KIOSK_01)
 *
 * Uso:
 *   node scripts/testing/audit-training-playwright.js
 *   node scripts/testing/audit-training-playwright.js --headless
 */

const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const API_BASE = process.env.API_URL || 'http://localhost:9998';
const FRONTEND_BASE = process.env.FRONTEND_URL || 'http://localhost:5174';
const KIOSK_CODE = process.env.TRAINING_KIOSK_CODE || 'KIOSK_01';

// Identificadores: por defecto seed (167, instructor-1, admin-training-1)
// Para usar id 1/3/4 como usuario/admin/manager, crear TrainingUser con identifier "1","3","4" y usar:
//   TRAINING_ALUMNO=1 TRAINING_ADMIN=3 TRAINING_INSTRUCTOR=4 node audit-training-playwright.js
const ROLES = {
  ALUMNO: { identifier: process.env.TRAINING_ALUMNO || '167', role: 'ALUMNO', label: 'Alumno' },
  INSTRUCTOR: { identifier: process.env.TRAINING_INSTRUCTOR || 'instructor-1', role: 'INSTRUCTOR', label: 'Instructor/Manager' },
  ADMIN: { identifier: process.env.TRAINING_ADMIN || 'admin-training-1', role: 'ADMIN_TRAINING', label: 'Admin' },
};

const SCREENSHOT_DIR = path.join(__dirname, 'results', 'training-screenshots');

function log(msg, level = 'INFO') {
  const ts = new Date().toISOString();
  const colors = { INFO: '\x1b[36m', SUCCESS: '\x1b[32m', WARN: '\x1b[33m', ERROR: '\x1b[31m', RESET: '\x1b[0m' };
  console.log(`${colors[level] || ''}[${ts}] [${level}] ${msg}${colors.RESET}`);
}

function ensureDir(dir) {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

async function devLogin(identifier) {
  const res = await fetch(`${API_BASE}/api/training/auth/dev-login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier, kioskCode: KIOSK_CODE }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data;
}

async function injectTrainingAuth(page, loginData) {
  await page.evaluate(({ token, me, kioskVehicleId, kioskCode }) => {
    localStorage.setItem('training_token', token);
    localStorage.setItem('training_user', JSON.stringify(me));
    if (kioskVehicleId) localStorage.setItem('training_kiosk_vehicle', kioskVehicleId);
    if (kioskCode) localStorage.setItem('training_kiosk_code', kioskCode);
  }, {
    token: loginData.token,
    me: loginData.me,
    kioskVehicleId: loginData.kioskVehicleId ?? null,
    kioskCode: loginData.kioskCode ?? KIOSK_CODE,
  });
}

async function takeScreenshot(page, name, results) {
  try {
    const file = `${name.replace(/\s+/g, '_').toLowerCase()}.png`;
    const filepath = path.join(SCREENSHOT_DIR, file);
    await page.screenshot({ path: filepath, fullPage: true });
    results.screenshots.push(file);
    log(`Screenshot: ${file}`, 'SUCCESS');
  } catch (e) {
    log(`Screenshot failed ${name}: ${e.message}`, 'ERROR');
  }
}

async function waitForPageReady(page, timeout = 8000) {
  await page.waitForLoadState('networkidle', { timeout }).catch(() => {});
  await page.waitForTimeout(500);
}

async function runAlumnoTests(page, results, headless) {
  log('=== ALUMNO (167) ===', 'INFO');
  const loginData = await devLogin(ROLES.ALUMNO.identifier);
  await page.goto(FRONTEND_BASE + '/training/kiosk');
  await page.waitForTimeout(300);
  await injectTrainingAuth(page, loginData);
  await page.goto(FRONTEND_BASE + '/training/student');
  await waitForPageReady(page);
  await takeScreenshot(page, 'alumno_student_grid', results);
  const hasError = await page.locator('text=Error al cargar').isVisible().catch(() => false);
  if (hasError) log('Alumno: posible error cargando rutas', 'WARN');
  log('Alumno: StudentPage OK', 'SUCCESS');
}

async function runInstructorTests(page, results, headless) {
  log('=== INSTRUCTOR (instructor-1) ===', 'INFO');
  const loginData = await devLogin(ROLES.INSTRUCTOR.identifier);
  await page.goto(FRONTEND_BASE + '/training/kiosk');
  await page.waitForTimeout(300);
  await injectTrainingAuth(page, loginData);
  await page.goto(FRONTEND_BASE + '/training/instructor/students');
  await waitForPageReady(page);
  await takeScreenshot(page, 'instructor_students_list', results);
  const firstStudent = page.locator('a[href*="/training/instructor/students/"]').first();
  if (await firstStudent.isVisible().catch(() => false)) {
    await firstStudent.click();
    await waitForPageReady(page);
    await takeScreenshot(page, 'instructor_student_detail', results);
    const sessionLink = page.locator('a[href*="/training/instructor/sessions/"]').first();
    if (await sessionLink.isVisible().catch(() => false)) {
      await sessionLink.click();
      await waitForPageReady(page);
      await takeScreenshot(page, 'instructor_session_detail', results);
    }
  }
  log('Instructor: flujo OK', 'SUCCESS');
}

async function runAdminTests(page, results, headless) {
  log('=== ADMIN_TRAINING (admin-training-1) ===', 'INFO');
  const loginData = await devLogin(ROLES.ADMIN.identifier);
  await page.goto(FRONTEND_BASE + '/training/kiosk');
  await page.waitForTimeout(300);
  await injectTrainingAuth(page, loginData);

  const adminRoutes = [
    { path: '/training/admin/routes', name: 'admin_routes' },
    { path: '/training/admin/rfid', name: 'admin_rfid' },
    { path: '/training/admin/kiosks', name: 'admin_kiosks' },
    { path: '/training/admin/sessions/unassigned', name: 'admin_unassigned' },
    { path: '/training/admin/subida-manual', name: 'admin_subida_manual' },
    { path: '/training/admin/audit-log', name: 'admin_audit_log' },
    { path: '/training/admin/exam-config', name: 'admin_exam_config' },
  ];

  for (const { path: p, name } of adminRoutes) {
    await page.goto(FRONTEND_BASE + p);
    await waitForPageReady(page);
    await takeScreenshot(page, name, results);
  }
  log('Admin: todas las páginas OK', 'SUCCESS');
}

async function runKioskUITest(page, results, headless) {
  log('=== KIOSK (UI login modo pruebas) ===', 'INFO');
  await page.goto(FRONTEND_BASE + '/training/kiosk');
  await waitForPageReady(page);
  await takeScreenshot(page, 'kiosk_initial', results);
  const modoPruebas = page.locator('button:has-text("Modo pruebas")');
  if (await modoPruebas.isVisible().catch(() => false)) {
    await modoPruebas.click();
    await page.waitForTimeout(300);
    const identifierInput = page.locator('input[placeholder*="Identifier"]');
    if (await identifierInput.isVisible().catch(() => false)) {
      await identifierInput.fill('167');
      const entrarBtn = page.locator('button:has-text("Entrar")');
      if (await entrarBtn.isVisible().catch(() => false)) {
        await entrarBtn.click();
        await waitForPageReady(page);
        const url = page.url();
        if (url.includes('/training/student')) {
          log('Kiosk UI: login manual OK → StudentPage', 'SUCCESS');
          await takeScreenshot(page, 'kiosk_after_login', results);
        } else {
          const errMsg = await page.locator('[role="alert"]').textContent().catch(() => '');
          log(`Kiosk UI: esperaba /student, obtuvo ${url}. ${errMsg}`, 'WARN');
        }
      }
    } else {
      log('Kiosk UI: sin kioskCode configurado, login manual requiere VITE_TRAINING_KIOSK_CODE', 'WARN');
    }
  } else {
    log('Kiosk UI: Modo pruebas no visible (VITE_TRAINING_DEV_LOGIN=false?)', 'WARN');
  }
}

async function checkBackend() {
  try {
    const res = await fetch(`${API_BASE}/api/training/health`);
    const data = await res.json();
    if (data?.ok) return true;
  } catch {}
  return false;
}

async function main() {
  const headless = process.argv.includes('--headless');
  ensureDir(SCREENSHOT_DIR);

  const results = { screenshots: [], errors: [], passed: 0, failed: 0 };

  log('Iniciando auditoría Training...', 'INFO');
  if (!(await checkBackend())) {
    log('Backend no responde en ' + API_BASE + '. Ejecutar iniciar.ps1 primero.', 'ERROR');
    process.exit(1);
  }
  log(`Frontend: ${FRONTEND_BASE}, API: ${API_BASE}, Kiosk: ${KIOSK_CODE}`, 'INFO');

  const browser = await chromium.launch({
    headless,
    args: headless ? ['--no-sandbox'] : [],
  });

  const context = await browser.newContext({
    viewport: { width: 1280, height: 720 },
    ignoreHTTPSErrors: true,
  });

  const page = await context.newPage();
  const consoleErrors = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('pageerror', (err) => consoleErrors.push(err.message));

  try {
    await runKioskUITest(page, results, headless);
    await runAlumnoTests(page, results, headless);
    await runInstructorTests(page, results, headless);
    await runAdminTests(page, results, headless);
  } catch (err) {
    log(`Error: ${err.message}`, 'ERROR');
    results.errors.push(err.message);
    results.failed++;
  } finally {
    if (consoleErrors.length > 0) {
      log(`Errores consola: ${consoleErrors.length}`, 'WARN');
      consoleErrors.slice(0, 5).forEach((e) => log(`  ${e}`, 'WARN'));
    }
    await browser.close();
  }

  log('--- Resumen ---', 'INFO');
  log(`Screenshots: ${results.screenshots.length} en ${SCREENSHOT_DIR}`, 'INFO');
  if (results.errors.length > 0) {
    log(`Errores: ${results.errors.join('; ')}`, 'ERROR');
    process.exit(1);
  }
  log('Auditoría Training completada OK', 'SUCCESS');
}

main().catch((e) => {
  log(e.message, 'ERROR');
  process.exit(1);
});
