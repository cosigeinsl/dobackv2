// Servidor Express minimalista enfocado en autenticación y CORS
// SOLO para uso en desarrollo local — NO ejecutar en producción
require('dotenv').config({ path: require('path').join(__dirname, '../.env') });

const { logger } = require('./scripts/utils/logger');

if (process.env.NODE_ENV === 'production') {
    logger.error('FATAL: minimal-server.js no debe ejecutarse en producción.');
    process.exit(1);
}
const express = require('express');
const cors = require('cors');

// Rate limiting básico para endpoints de autenticación (dev)
const loginAttempts = new Map();
const RATE_LIMIT_MAX = 10;
const RATE_LIMIT_WINDOW_MS = 60_000;

function authRateLimit(req, res, next) {
    const ip = req.ip || req.socket.remoteAddress;
    const now = Date.now();
    const entry = loginAttempts.get(ip) || { count: 0, windowStart: now };
    if (now - entry.windowStart > RATE_LIMIT_WINDOW_MS) {
        entry.count = 0;
        entry.windowStart = now;
    }
    entry.count += 1;
    loginAttempts.set(ip, entry);
    if (entry.count > RATE_LIMIT_MAX) {
        return res.status(429).json({ success: false, message: 'Demasiados intentos. Esperá un minuto.' });
    }
    return next();
}

const app = express();
const PORT = process.env.PORT || 9998;
const DEV_ADMIN_EMAIL = process.env.DEV_ADMIN_EMAIL || '';
const DEV_ADMIN_PASSWORD = process.env.DEV_ADMIN_PASSWORD || '';

// Configuración CORS para desarrollo - acepta cualquier origen
app.use(cors({
    origin: '*', // En desarrollo aceptamos cualquier origen
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'Origin', 'Accept'],
    // No utilizamos credentials para evitar problemas con CORS
    credentials: false
}));

// Middleware para manejar CORS manualmente en caso de problemas
app.use((req, res, next) => {
    // Configuración manual para asegurar compatibilidad con todos los navegadores
    res.header('Access-Control-Allow-Origin', '*');
    res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
    res.header('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With, Origin, Accept');
    
    // Responder directamente a solicitudes preflight OPTIONS
    if (req.method === 'OPTIONS') {
        logger.info('Recibida solicitud preflight OPTIONS, respondiendo OK');
        return res.status(200).end();
    }
    
    // Log de solicitudes
    logger.info(`[${new Date().toISOString()}] ${req.method} ${req.url} - Origin: ${req.headers.origin || 'N/A'}`);
    next();
});

// Middleware para procesar JSON
app.use(express.json());

// Ruta de salud básica
app.get('/health', (req, res) => {
    res.json({
        status: 'healthy',
        timestamp: new Date().toISOString(),
        message: 'Servidor minimalista funcionando correctamente'
    });
});

const jwt = require('jsonwebtoken');
const JWT_SECRET = process.env.JWT_SECRET || '';

// Ruta de endpoint directo de login
app.post('/direct-login', authRateLimit, (req, res) => {
    const { email, password } = req.body;

    logger.info(`Intento de login directo con: ${email}`);

    // Verificar credenciales configuradas en .env
    if (DEV_ADMIN_PASSWORD && email === DEV_ADMIN_EMAIL && password === DEV_ADMIN_PASSWORD) {
        const token = JWT_SECRET
            ? jwt.sign({ id: 'dev-admin', email: DEV_ADMIN_EMAIL, role: 'ADMIN' }, JWT_SECRET, { expiresIn: '1h' })
            : 'dev-token-no-secret-configured';

        logger.info(`Login exitoso para: ${email}`);

        return res.json({
            success: true,
            data: {
                token,
                user: {
                    id: 1,
                    email: DEV_ADMIN_EMAIL,
                    name: 'Administrador',
                    role: 'ADMIN'
                }
            }
        });
    } else {
        logger.info(`Credenciales inválidas para: ${email}`);
        return res.status(401).json({
            success: false,
            message: 'Credenciales inválidas'
        });
    }
});

// Ruta API de login tradicional
app.post('/api/auth/login', authRateLimit, (req, res) => {
    const { email, password } = req.body;

    logger.info(`Intento de login API tradicional con: ${email}`);

    // Verificar credenciales configuradas en .env
    if (DEV_ADMIN_PASSWORD && email === DEV_ADMIN_EMAIL && password === DEV_ADMIN_PASSWORD) {
        const token = JWT_SECRET
            ? jwt.sign({ id: 'dev-admin', email: DEV_ADMIN_EMAIL, role: 'ADMIN' }, JWT_SECRET, { expiresIn: '1h' })
            : 'dev-token-no-secret-configured';

        logger.info(`Login exitoso para: ${email}`);

        return res.json({
            success: true,
            data: {
                token,
                user: {
                    id: 1,
                    email: DEV_ADMIN_EMAIL,
                    name: 'Administrador',
                    role: 'ADMIN'
                }
            }
        });
    } else {
        logger.info(`Credenciales inválidas para: ${email}`);
        return res.status(401).json({
            success: false,
            message: 'Credenciales inválidas'
        });
    }
});

// Ruta principal
app.get('/', (req, res) => {
    res.send(`
        <html>
            <head>
                <title>DobackSoft Backend Minimalista</title>
                <style>
                    body { font-family: Arial, sans-serif; max-width: 800px; margin: 0 auto; padding: 20px; }
                    h1 { color: #333; }
                    ul { line-height: 1.6; }
                </style>
            </head>
            <body>
                <h1>DobackSoft Backend Minimalista</h1>
                <p>Servidor de autenticación simplificado funcionando correctamente</p>
                <p>Endpoints disponibles:</p>
                <ul>
                    <li><b>/health</b> - Comprobación de salud del servidor</li>
                    <li><b>/direct-login</b> - Endpoint directo para login (POST)</li>
                    <li><b>/api/auth/login</b> - Endpoint de API tradicional para login (POST)</li>
                </ul>
                <p>Credenciales de prueba: configurar DEV_ADMIN_EMAIL y DEV_ADMIN_PASSWORD en .env</p>
            </body>
        </html>
    `);
});

// Iniciar el servidor
app.listen(PORT, () => {
    logger.info(`======================================================`);
    logger.info(`  Servidor minimalista iniciado en puerto ${PORT}`);
    logger.info(`  http://localhost:${PORT}`);
    logger.info(`======================================================`);
    logger.info("Configuración CORS:");
    logger.info("- Origen permitido: * (todos los orígenes)");
    logger.info("- Credenciales permitidas: false");
    logger.info("\nCredenciales de prueba: DEV_ADMIN_EMAIL / DEV_ADMIN_PASSWORD (desde .env)");
}); 