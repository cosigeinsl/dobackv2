import compression from 'compression';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { randomUUID } from 'crypto';
import express from 'express';
import { runWithAuditContext } from '../harness/audit/AuditContext';
import passport from 'passport';
import swaggerUi from 'swagger-ui-express';
import { prisma } from '../lib/prisma';
import { AppError } from '../middleware/error';
import { ApiError } from '../utils/ApiError';
import { apiLimiter, attackDetector, requestSizeLimiter, securityHeaders } from '../middleware/security';
import { sendError } from '../utils/apiResponse';
import { logger } from '../utils/logger';
import pool from './database';
import { config } from './env';
import { configurePassport } from './passport';
// ⚠️ IMPORT DINÁMICO: geofenceServices se importa dinámicamente para evitar dependencia circular
// No importar aquí, se importará dinámicamente en el IIFE

const app = express();

// ✅ Configurar pool de base de datos en app.locals para acceso en rutas
app.locals.pool = pool;

// ✅ FIX: Configurar trust proxy para Apache2 reverse proxy
// Esto permite que express-rate-limit funcione correctamente con X-Forwarded-For
app.set('trust proxy', 1);

// 🆕 CONFIGURAR PASSPORT ANTES DE IMPORTAR RUTAS
configurePassport();
app.use(passport.initialize());

// ⚡ IMPORTANTE: Inicializar servicios de geocercas ANTES de importar rutas
// Usar IIFE async para manejar la inicialización asíncrona con import dinámico
// No esperar para no bloquear el inicio del servidor
(async () => {
    try {
        logger.info('[SERVER] Iniciando inicialización de geocercas...');

        // Importar dinámicamente para evitar dependencia circular
        const { initializeGeofenceServices } = await import('./geofenceServices');

        const result = await initializeGeofenceServices(prisma);
        if (result) {
            logger.info('✅ Servicios de geocercas inicializados');
        } else {
            logger.warn('⚠️ Servicios de geocercas no disponibles');
        }
    } catch (error: unknown) {
        logger.error('❌ Error inicializando servicios de geocercas:', (error as Error)?.message || String(error));
        logger.warn('⚠️ Continuando sin servicios de geocercas');
    }
})().catch((error: unknown) => {
    logger.error('❌ Error no capturado en inicialización de geocercas:', (error as Error)?.message || String(error));
});

// Importar rutas y middleware CSRF DESPUÉS de inicializar servicios
import routes from '../routes';
import { csrfMiddleware, csrfTokenRoute } from '../middleware/csrf';

// M6-1: Swagger UI en /api-docs/ — spec por import estático (el resolver del módulo siempre encuentra ../openapi.json)
import openapiJson from '../openapi.json';

const openapiSpec: Record<string, unknown> = openapiJson as Record<string, unknown>;
const swaggerExposed =
    config.development.swagger &&
    (config.app.env !== 'production' || config.development.swaggerInProduction);

const apiDocsNotFound = (_req: express.Request, res: express.Response) => {
    res.status(404).json({ error: 'Not found' });
};

if (swaggerExposed) {
    if (openapiSpec?.paths && Object.keys(openapiSpec.paths as object).length > 0) {
        logger.info('Swagger UI en /api-docs/', { pathsCount: Object.keys(openapiSpec.paths as object).length });
    }
} else if (config.app.env === 'production') {
    logger.info('Swagger /api-docs deshabilitado en producción (definir ENABLE_SWAGGER_IN_PROD=true para exponer)');
}

if (swaggerExposed) {
// Orden: spec.json; script expand-all; assets estáticos; HTML en /api-docs/; redirects
app.get('/api-docs/spec.json', (_req, res) => res.json(openapiSpec));
// Script "Expandir todo" + "Probar todos" para Swagger UI 5.x
const expandAllJs = `
(function(){
  function clickEl(el){
    if (!el) return;
    try { el.click(); } catch (_) {
      try { el.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, view: window })); } catch (_) {}
    }
  }
  function runExpand(){
    var root = document.querySelector(".swagger-ui");
    if (!root) return;
    var clicked = 0;
    root.querySelectorAll('[aria-expanded="false"]').forEach(function(el){ clickEl(el); clicked++; });
    root.querySelectorAll(".opblock:not(.is-open) .opblock-summary").forEach(function(el){ clickEl(el); clicked++; });
    root.querySelectorAll(".opblock-tag:not(.is-open)").forEach(function(el){ clickEl(el); clicked++; });
    if (clicked === 0) root.querySelectorAll(".opblock").forEach(function(el){ el.classList.add("is-open"); });
    setTimeout(function(){
      root.querySelectorAll('[aria-expanded="false"]').forEach(clickEl);
      root.querySelectorAll(".opblock:not(.is-open) .opblock-summary").forEach(clickEl);
    }, 200);
    setTimeout(function(){
      root.querySelectorAll(".opblock").forEach(function(el){ el.classList.add("is-open"); });
    }, 500);
  }
  function runTryAll(){
    var root = document.querySelector(".swagger-ui");
    if (!root) return;
    runExpand();
    function findInOp(op, tryOut, exec){
      var nodes = op.querySelectorAll("button, a[role=button], .btn");
      var tryBtn = null, execBtn = null;
      nodes.forEach(function(btn){
        var t = (btn.innerText || btn.textContent || "").trim().toLowerCase();
        if (t.indexOf("try") !== -1 && (t.indexOf("out") !== -1 || t.indexOf("it") !== -1)) tryBtn = btn;
        if (t.indexOf("execute") !== -1 || t === "execute") execBtn = btn;
      });
      return { tryBtn: tryBtn, execBtn: execBtn };
    }
    function doOne(op, delay){
      setTimeout(function(){
        op.scrollIntoView({ behavior: "instant", block: "center" });
        var r = findInOp(op);
        if (r.tryBtn) {
          r.tryBtn.focus();
          clickEl(r.tryBtn);
        }
        setTimeout(function(){
          var r2 = findInOp(op);
          if (r2.execBtn) {
            r2.execBtn.focus();
            clickEl(r2.execBtn);
          }
        }, 400);
      }, delay);
    }
    setTimeout(function(){
      var opblocks = root.querySelectorAll(".opblock");
      var step = 30000;
      var delay = 0;
      if (opblocks.length === 0) {
        var allExec = root.querySelectorAll("button, a[role=button], .btn");
        var execBtns = [];
        allExec.forEach(function(btn){
          var t = (btn.innerText || btn.textContent || "").trim().toLowerCase();
          if (t.indexOf("execute") !== -1) execBtns.push(btn);
        });
        execBtns.forEach(function(btn, i){
          setTimeout(function(){ btn.scrollIntoView({ block: "center" }); clickEl(btn); }, i * step);
        });
      } else {
        for (var i = 0; i < opblocks.length; i++) {
          doOne(opblocks[i], delay);
          delay += step;
        }
      }
    }, 1500);
  }
  function addButtons(){
    var sel = document.querySelector(".swagger-ui .topbar, .swagger-ui .information-container, .swagger-ui > div");
    var t = sel || document.querySelector(".swagger-ui");
    if (!t) return false;
    if (document.querySelector(".swagger-ui .expand-all-btn")) return true;
    var b = document.createElement("button");
    b.type = "button";
    b.textContent = "Expandir todo";
    b.className = "btn expand-all-btn";
    b.style.cssText = "margin:8px 10px;padding:8px 14px;background:#4990e2;color:#fff;border:none;border-radius:4px;cursor:pointer;font-size:14px;";
    b.onclick = runExpand;
    t.insertBefore(b, t.firstChild);
    var b2 = document.createElement("button");
    b2.type = "button";
    b2.textContent = "Probar todos (1 cada 30 s)";
    b2.className = "btn try-all-btn";
    b2.style.cssText = "margin:8px 10px;padding:8px 14px;background:#49a34b;color:#fff;border:none;border-radius:4px;cursor:pointer;font-size:14px;";
    b2.onclick = runTryAll;
    t.insertBefore(b2, t.firstChild);
    return true;
  }
  function tryAdd(attempt){
    attempt = attempt || 0;
    if (addButtons()) return;
    if (attempt < 30) setTimeout(function(){ tryAdd(attempt + 1); }, 500);
  }
  if (document.readyState === "complete") setTimeout(tryAdd, 1000);
  else window.addEventListener("load", function(){ setTimeout(tryAdd, 1000); });
})();
`;
app.get('/api-docs/expand-all.js', (_req, res) => {
    res.setHeader('Content-Type', 'application/javascript');
    res.send(expandAllJs);
});
app.use('/api-docs', swaggerUi.serve);
// Sin spec embebido: la UI carga solo desde swaggerUrl
app.get('/api-docs/', swaggerUi.setup(null, {
    customSiteTitle: 'DobackSoft API',
    swaggerUrl: '/api-docs/spec.json',
    swaggerOptions: { docExpansion: 'full', tryItOutEnabled: true },
    customCss: '.swagger-ui .expand-all-btn:hover { background: #357abd !important; } .swagger-ui .try-all-btn:hover { background: #3d8b3d !important; }',
    customJs: '/api-docs/expand-all.js'
}));
app.get('/api-docs', (_req, res) => res.redirect(302, '/api-docs/'));
app.get('/api/docs', (_req, res) => res.redirect(302, '/api-docs/'));
} else {
    app.use('/api-docs', apiDocsNotFound);
    app.get('/api/docs', apiDocsNotFound);
}

// Middleware de seguridad (Helmet, detección de ataques, rate limiting)
app.use(securityHeaders);
app.use(attackDetector);
// v15 T3-03: authLimiter granular aplicado en auth.routes.ts (rateLimit.ts). Eliminada la
// aplicación global de security.ts::authLimiter para evitar duplicación y doble límite inconsistente.
app.use('/api', apiLimiter);
app.use(requestSizeLimiter('200MB'));

// Configuración de CORS
app.use(cors(config.cors));

// ✅ OPTIMIZACIÓN: Compresión gzip para responses >1KB (60-80% reducción payload)
app.use(compression({
    filter: (req, res) => {
        // No comprimir si el cliente lo solicita explícitamente
        if (req.headers['x-no-compression']) {
            return false;
        }
        // Usar filtro por defecto de compression
        return compression.filter(req, res);
    },
    threshold: 1024, // Solo comprimir responses >1KB
    level: 6 // Balance entre velocidad y ratio de compresión
}));

// Configuración de body-parser
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Cookie parser (requerido para CSRF)
app.use(cookieParser());

// Configuración de timeouts
app.use((req, res, next) => {
    req.setTimeout(config.server.timeout);
    res.setTimeout(config.server.timeout);
    next();
});

// M3-3: Logs estructurados por request — requestId, organizationId, userId, durationMs; salida JSON (LOG_FILE o LOG_JSON=true)
// También crea el AuditContext (AsyncLocalStorage) para correlacionar audit entries.
app.use((req: express.Request & { requestId?: string; startTime?: number }, res, next) => {
    req.requestId = (req.headers['x-request-id'] as string) || randomUUID();
    req.headers['x-request-id'] = req.requestId;
    res.setHeader('X-Request-Id', req.requestId);
    req.startTime = Date.now();

    res.on('finish', () => {
        const durationMs = Date.now() - (req.startTime ?? 0);
        logger.info('request', {
            requestId: req.requestId,
            organizationId: req.orgId ?? undefined,
            userId: req.user?.id ?? undefined,
            durationMs,
            method: req.method,
            url: req.url,
            statusCode: res.statusCode,
        });
    });

    // Toda la cadena downstream corre dentro del AuditContext.
    // Actor y orgId se enriquecen después por authenticate y requireOrg.
    runWithAuditContext({ requestId: req.requestId }, () => next());
});

// Rutas de la API (CSRF aplicado a /api salvo auth y health)
app.get('/api/csrf-token', csrfTokenRoute);
app.use('/api', csrfMiddleware, routes);

// ---------------------------------------------------------------------------
// Health helpers (T5-03)
// ---------------------------------------------------------------------------

const checkDb = async (): Promise<boolean> => {
    try {
        await prisma.$queryRaw`SELECT 1`;
        return true;
    } catch {
        return false;
    }
};

const checkRedis = async (): Promise<boolean> => {
    if (!process.env.REDIS_URL) return true; // Redis not configured — not a critical dep
    try {
        const { redisService } = await import('../services/redisService');
        return await redisService.ping();
    } catch {
        return false;
    }
};

// PR-M3-2: Health. Contrato: mismo JSON en GET /health y GET /api/health (alias). 503 solo si status === 'unhealthy' (DB down).
// Redis solo si REDIS_URL. Disk: process.cwd() + R_OK (Windows/Linux); fallo → checks.disk.error, no throw.
const healthCheck = async (req: express.Request, res: express.Response) => {
    const checks: Record<string, { status: string; message?: string; responseTimeMs?: number }> = {};
    let overallStatus: 'healthy' | 'degraded' | 'unhealthy' = 'healthy';

    const dbStart = Date.now();
    try {
        await prisma.$queryRaw`SELECT 1`;
        checks.database = { status: 'ok', responseTimeMs: Date.now() - dbStart };
    } catch (e) {
        checks.database = { status: 'error', message: e instanceof Error ? e.message : 'Database check failed', responseTimeMs: Date.now() - dbStart };
        overallStatus = 'unhealthy';
    }

    if (process.env.REDIS_URL) {
        const redisStart = Date.now();
        try {
            const { redisService } = await import('../services/redisService');
            const ok = await redisService.ping();
            checks.redis = { status: ok ? 'ok' : 'error', responseTimeMs: Date.now() - redisStart };
            if (!ok) overallStatus = overallStatus === 'healthy' ? 'degraded' : overallStatus;
        } catch (e) {
            checks.redis = { status: 'error', message: e instanceof Error ? e.message : 'Redis check failed', responseTimeMs: Date.now() - redisStart };
            if (overallStatus === 'healthy') overallStatus = 'degraded';
        }
    }
    // Note: overallStatus logic above intentionally matches pre-existing behavior.

    const diskStart = Date.now();
    try {
        const fs = await import('fs/promises');
        await fs.access(process.cwd(), 4); // R_OK
        checks.disk = { status: 'ok', responseTimeMs: Date.now() - diskStart };
    } catch (e) {
        checks.disk = { status: 'error', message: e instanceof Error ? e.message : 'Disk check failed', responseTimeMs: Date.now() - diskStart };
        if (overallStatus === 'healthy') overallStatus = 'degraded';
    }

    checks.uptime = { status: 'ok', message: `${Math.round(process.uptime())}s` };

    const statusCode = overallStatus === 'unhealthy' ? 503 : 200;
    res.status(statusCode).json({
        status: overallStatus,
        checks,
        version: config.app.version,
        timestamp: new Date().toISOString()
    });
};

app.get('/health', healthCheck);
app.get('/api/health', healthCheck);

// T5-03: Readiness probe — 200 only when ALL critical deps are up (DB + Redis).
// Use this in Docker healthcheck instead of /api/health.
// /api/health (liveness) still returns 200 on Redis failure to avoid restart loops.
app.get('/api/health/ready', async (_req: express.Request, res: express.Response) => {
    const [dbOk, redisOk] = await Promise.all([checkDb(), checkRedis()]);
    if (dbOk && redisOk) {
        res.json({ status: 'ready', db: true, redis: true });
    } else {
        res.status(503).json({ status: 'not-ready', db: dbOk, redis: redisOk });
    }
});

// Error handling unificado (formato api-error-handling: requestId, path, method, code; sin exponer stack al cliente)
app.use((err: Error, req: express.Request, res: express.Response, _next: express.NextFunction) => {
    if (res.headersSent) return;
    const requestId = String(req.requestId || req.headers['x-request-id'] || '');
    const context = { requestId: requestId || undefined, path: req.path, method: req.method };

    // Parsing JSON inválido
    if (err instanceof SyntaxError && 'body' in err) {
        return sendError(res, 'El cuerpo de la solicitud debe ser un objeto JSON válido', 400, 'VALIDATION_ERROR', context);
    }

    // AppError (middleware/error)
    if (err instanceof AppError) {
        const code = err.statusCode === 400 ? 'BAD_REQUEST' : err.statusCode === 401 ? 'UNAUTHORIZED' : err.statusCode === 403 ? 'FORBIDDEN' : err.statusCode === 404 ? 'NOT_FOUND' : `ERR_${err.statusCode}`;
        return sendError(res, err.message, err.statusCode, code, { ...context, details: err.details as import('../utils/apiResponse').ErrorDetail[] | undefined });
    }

    // Validación (p. ej. Mongoose/Zod)
    if (err.name === 'ValidationError') {
        return sendError(res, err.message || 'Error de validación', 400, 'VALIDATION_ERROR', context);
    }

    // JWT
    if (err.name === 'JsonWebTokenError' || err.name === 'TokenExpiredError') {
        return sendError(res, 'Token inválido o expirado', 401, 'UNAUTHORIZED', context);
    }

    // ApiError (utils/ApiError — typed HTTP errors from services)
    if (err instanceof ApiError) {
        return sendError(res, err.message, err.statusCode, err.code, { ...context, details: err.details as import('../utils/apiResponse').ErrorDetail[] | undefined });
    }

    // Prisma
    if (err.name === 'PrismaClientKnownRequestError') {
        return sendError(res, 'Error en la base de datos', 400, 'BAD_REQUEST', context);
    }

    // Error interno — loguear stack SIEMPRE para diagnóstico, nunca exponer al cliente
    logger.error(`[INTERNAL_ERROR] ${req.method} ${req.path}`, {
        message: err.message,
        stack: err.stack,
        path: req.path,
        method: req.method,
    });
    const message = config.app.env === 'production' ? 'Error interno del servidor' : err.message;
    sendError(res, message, 500, 'INTERNAL_ERROR', context);
});

export { app };

