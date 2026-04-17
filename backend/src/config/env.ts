import dotenv from 'dotenv';
import path from 'path';
import { z } from 'zod';
import { shouldAbortStartupForWeakCsrfInProduction } from './csrfProductionCheck';
import { logger } from '../utils/logger';

// Cargar variables de entorno (orden: más genérico primero; el último gana)
// 1) config.env en backend (opcional)
dotenv.config({ path: path.join(__dirname, '../../config.env') });
// 2) .env en la raíz del proyecto (DATABASE_URL, JWT_SECRET, POSTGRES_*, etc.)
dotenv.config({ path: path.join(__dirname, '../../../.env') });
// 3) .env en backend (overrides y variables solo de backend)
dotenv.config({ path: path.join(__dirname, '../../.env') });
// 4) Producción Linux
dotenv.config({ path: '/root/dobacksoft/.env' });

const envSchema = z.object({
    // Environment
    NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
    PORT: z.string().transform(Number).default('9998'),

    // Database
    DATABASE_URL: z.string(),

    // JWT
    JWT_SECRET: z.string(),
    JWT_REFRESH_SECRET: z.string(),
    JWT_EXPIRES_IN: z.string().default('1h'),
    JWT_REFRESH_EXPIRES_IN: z.string().default('7d'),

    // CORS
    CORS_ORIGIN: z.string().default('http://localhost:5174'),

    // Application
    APP_NAME: z.string().default('DobackSoft'),
    APP_VERSION: z.string().default('2.0.0'),
    APP_URL: z.string().default('http://localhost:9998'),

    // Server
    SERVER_TIMEOUT: z.string().default('180000').transform(val => parseInt(val, 10)), // 3 minutos para KPIs

    // Logging
    LOG_LEVEL: z.enum(['error', 'warn', 'info', 'debug']).default('info'),

    // Security
    RATE_LIMIT_WINDOW: z.string().transform(Number).default('3600000'),
    RATE_LIMIT_MAX: z.string().transform(Number).default('100'),

    // Redis
    REDIS_URL: z.string().optional(),

    // Data paths
    DATA_DIR: z.string().optional(), // Ruta base de datos (Windows: C:\Users\...\backend\data\datosDoback\CMadrid, Ubuntu: /home/doback/datosDoback/CMadrid)
    INGESTION_DATA_FOLDER: z.string().optional(), // Carpeta de ingesta automática (por defecto: DATA_DIR o datosDoback)
    REPORTS_DIR: z.string().optional(), // Carpeta de informes PDF/Word generados (por defecto: ./reports)

    // Email
    SMTP_HOST: z.string().optional(),
    SMTP_PORT: z.string().transform(Number).optional(),
    SMTP_USER: z.string().optional(),
    SMTP_PASS: z.string().optional(),
    SMTP_FROM: z.string().optional(),

    // Storage
    STORAGE_TYPE: z.enum(['local', 's3']).default('local'),
    S3_BUCKET: z.string().optional(),
    S3_REGION: z.string().optional(),
    S3_ACCESS_KEY: z.string().optional(),
    S3_SECRET_KEY: z.string().optional(),

    // Features
    ENABLE_REGISTRATION: z
        .string()
        .transform((val) => val === 'true')
        .default('true'),
    /** En producción: POST /api/auth/register solo si true (por defecto false). En dev no aplica este flag. */
    ALLOW_PUBLIC_REGISTER: z
        .string()
        .transform((val) => val === 'true')
        .default('false'),
    ENABLE_EMAIL_VERIFICATION: z
        .string()
        .transform((val) => val === 'true')
        .default('true'),
    ENABLE_2FA: z
        .string()
        .transform((val) => val === 'true')
        .default('false'),
    ENABLE_SOCIAL_LOGIN: z
        .string()
        .transform((val) => val === 'true')
        .default('false'),

    // Development
    ENABLE_SWAGGER: z
        .string()
        .transform((val) => val === 'true')
        .default('true'),
    ENABLE_GRAPHIQL: z
        .string()
        .transform((val) => val === 'true')
        .default('true'),

    // Testing
    TEST_DATABASE_URL: z.string().optional(),
    TEST_REDIS_URL: z.string().optional(),

    // Performance
    ENABLE_CACHE: z
        .string()
        .transform((val) => val === 'true')
        .default('true'),
    CACHE_TTL: z.string().transform(Number).default('3600'),

    // Session
    SESSION_SECRET: z.string().min(16),
    SESSION_TTL: z.string().transform(Number).default('86400'),

    // API Documentation
    API_PREFIX: z.string().default('/api'),

    // Error Reporting
    ENABLE_ERROR_REPORTING: z
        .string()
        .transform((val) => val === 'true')
        .default('false'),
    ERROR_REPORTING_SERVICE: z.string().optional(),

    // Feature Flags
    ENABLE_FEATURE_X: z
        .string()
        .transform((val) => val === 'true')
        .default('false'),
    ENABLE_FEATURE_Y: z
        .string()
        .transform((val) => val === 'true')
        .default('false'),

    // TomTom
    TOMTOM_API_KEY: z.string().optional(),

    // FleetMind (RAG copilot)
    ENABLE_FLEETMIND: z
        .string()
        .transform((val) => val === 'true')
        .default('false'),
    OPENAI_API_KEY: z.string().optional(),

    // Development Security
    /** En prod activo por defecto salvo ENABLE_CSRF=false. En dev/test desactivado salvo ENABLE_CSRF=true. */
    ENABLE_CSRF: z
        .string()
        .optional()
        .transform((val) => {
            if (val === 'true') return true;
            if (val === 'false') return false;
            return process.env.NODE_ENV === 'production';
        }),
    ENABLE_XSS_PROTECTION: z
        .string()
        .transform((val) => val === 'true')
        .default('true'),
    ENABLE_CONTENT_SECURITY_POLICY: z
        .string()
        .transform((val) => val === 'true')
        .default('true'),

    // Database Migrations
    ENABLE_AUTO_MIGRATIONS: z
        .string()
        .transform((val) => val === 'true')
        .default('true'),
    MIGRATIONS_PATH: z.string().default('./prisma/migrations'),

    // Frontend Development
    REACT_APP_API_URL: z.string().default('http://localhost:9998/api'),
    REACT_APP_ENV: z.string().default('development'),

    // Backend Development
    /** GET /api/auth/test, /test-simple en producción solo si true (fingerprinting). */
    ENABLE_AUTH_SMOKE_ENDPOINTS: z
        .string()
        .transform((val) => val === 'true')
        .default('false'),
    /** Swagger /api-docs en producción solo si true (por defecto oculto en prod). */
    ENABLE_SWAGGER_IN_PROD: z
        .string()
        .transform((val) => val === 'true')
        .default('false'),
    /** Monta /api/debug (pesado). Por defecto false: no exponer en prod salvo necesidad explícita. */
    ENABLE_DEBUG_API: z
        .string()
        .transform((val) => val === 'true')
        .default('false'),
    ENABLE_DEBUG_MODE: z
        .string()
        .transform((val) => val === 'true')
        .default('false'),
    ENABLE_QUERY_LOGGING: z
        .string()
        .transform((val) => val === 'true')
        .default('false'),

    // Training module (login por identifier sin RFID, solo dev/staging)
    TRAINING_DEV_LOGIN: z
        .string()
        .default('false')
        .transform((val) => val === 'true'),

    // Training correlación y validación
    TRAINING_TIME_TOLERANCE_MINUTES: z.string().default('5').transform(Number),
    TRAINING_ENGINE_ACTIVE_MINUTES: z.string().default('10').transform(Number),
    TRAINING_MIN_DISTANCE_METERS: z.string().default('500').transform(Number),
    /** Segundos aproximados por violación de velocidad (duración estimada cuando no hay timestamps consecutivos) */
    TRAINING_SPEED_VIOLATION_AVG_SECONDS: z.string().default('5').transform(Number),

    // Training admin re-pair kiosk (PIN obligatorio para repair)
    TRAINING_ADMIN_PIN: z.string().optional(),

    // Training JWT: secret separado para tokens de training (recomendado en producción)
    TRAINING_JWT_SECRET: z.string().optional(),

    // Valhalla map-matching (docs/valhalla-setup.md)
    VALHALLA_URL: z.string().optional().default('http://localhost:8002'),
    ENABLE_VALHALLA_MAP_MATCHING: z
        .string()
        .optional()
        .default('false')
        .transform((val) => val === 'true'),
    DEBUG_VALHALLA: z.string().optional().default('false').transform((val) => val === 'true'),

    // OSM/Valhalla graph version - cambiar para invalidar cache al reimportar tiles
    OSM_GRAPH_VERSION: z.string().optional().default('2026-02'),

    /**
     * Solo desarrollo/staging: permite process-all-cmadrid sin org explícita (org/usuario seed).
     * En NODE_ENV=production siempre se ignora (nunca fallback SYSTEM).
     */
    PIPELINE_ALLOW_SYSTEM_ORG_FALLBACK: z
        .string()
        .transform((val) => val === 'true')
        .default('false'),

    // Command Center
    ENABLE_REALTIME_GPS: z
        .string()
        .transform((val) => val === 'true')
        .default('true'),
    GPS_UPDATE_INTERVAL_MS: z.string().transform(Number).default('10000'),
    CC_API_RATE_LIMIT: z.string().transform(Number).default('1000')
});

const parseEnv = () => {
    try {
        return envSchema.parse(process.env);
    } catch (error) {
        logger.error('Error al validar variables de entorno', { error });
        process.exit(1);
    }
};

const env = parseEnv();

if (
    shouldAbortStartupForWeakCsrfInProduction(
        env.NODE_ENV,
        env.ENABLE_CSRF,
        process.env.CSRF_SECRET,
        process.env.JWT_SECRET
    )
) {
    logger.error(
        'ENABLE_CSRF=true en producción requiere CSRF_SECRET o JWT_SECRET válidos (no usar valor por defecto csrf-secret-fallback).'
    );
    process.exit(1);
}

const WEAK_JWT_SECRETS = new Set(['your-secret-key', 'secret', 'changeme', 'jwt-secret', 'test', 'dev-only-session-secret-change-in-production']);
if (env.NODE_ENV === 'production' && WEAK_JWT_SECRETS.has(env.JWT_SECRET.trim().toLowerCase())) {
    logger.error(
        'Producción: JWT_SECRET no puede ser un valor por defecto débil. Definir un secreto aleatorio fuerte.'
    );
    process.exit(1);
}
if (env.NODE_ENV === 'production' && WEAK_JWT_SECRETS.has(env.JWT_REFRESH_SECRET.trim().toLowerCase())) {
    logger.error(
        'Producción: JWT_REFRESH_SECRET no puede ser un valor por defecto débil. Definir un secreto aleatorio fuerte.'
    );
    process.exit(1);
}
if (env.NODE_ENV === 'production' && env.TRAINING_JWT_SECRET && WEAK_JWT_SECRETS.has(env.TRAINING_JWT_SECRET.trim().toLowerCase())) {
    logger.error(
        'Producción: TRAINING_JWT_SECRET no puede ser un valor por defecto débil. Definir un secreto aleatorio fuerte.'
    );
    process.exit(1);
}
if (env.NODE_ENV === 'production' && WEAK_JWT_SECRETS.has(env.SESSION_SECRET.trim().toLowerCase())) {
    logger.error(
        'Producción: SESSION_SECRET no puede ser un valor por defecto débil. Definir un secreto aleatorio fuerte.'
    );
    process.exit(1);
}

// Exportar env para uso en otros módulos
export { env };

// Configuración de la aplicación
const appConfig = {
    name: env.APP_NAME,
    version: env.APP_VERSION,
    url: env.APP_URL,
    env: env.NODE_ENV,
    debugApi: env.ENABLE_DEBUG_API
};

// Configuración de la base de datos
const dbConfig = {
    url: env.DATABASE_URL
};

// Configuración de JWT
const jwtConfig = {
    secret: env.JWT_SECRET,
    refreshSecret: env.JWT_REFRESH_SECRET,
    expiresIn: env.JWT_EXPIRES_IN,
    refreshExpiresIn: env.JWT_REFRESH_EXPIRES_IN
};

// Configuración de CORS (CORS_ORIGIN: lista separada por comas)
// En producción, solo usar orígenes explícitos de CORS_ORIGIN (no localhost)
const defaultCorsOrigins = env.NODE_ENV === 'production' ? [] : [
    'http://localhost:5174',
    'http://127.0.0.1:5174',
    'http://localhost:3000',
    'http://127.0.0.1:3000'
];
const extraOrigins = env.CORS_ORIGIN.split(',')
    .map((s) => s.trim())
    .filter(Boolean);
const corsOrigins = [...new Set([...defaultCorsOrigins, ...extraOrigins])];

if (env.NODE_ENV === 'production' && corsOrigins.some(o => o.includes('localhost') || o.includes('127.0.0.1'))) {
    logger.warn('⚠️ CORS_ORIGIN contains localhost in production mode — this is a security risk');
}

const corsConfig = {
    origin: corsOrigins,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS', 'PATCH'],
    allowedHeaders: [
        'Content-Type',
        'Authorization',
        'X-Requested-With',
        'Accept',
        'Origin',
        'Cache-Control',
        'Pragma',
        'X-Organization-Id',
        'X-CSRF-Token',
        'X-API-Key'
    ],
    credentials: true,
    exposedHeaders: ['Content-Length', 'X-Request-Id']
};

// Configuración de logging
const loggingConfig = {
    level: env.LOG_LEVEL
};

// Configuración de rate limiting
const rateLimitConfig = {
    windowMs: env.RATE_LIMIT_WINDOW,
    max: env.RATE_LIMIT_MAX
};

// Configuración de seguridad
const securityConfig = {
    bcryptRounds: 10,
    jwtSecret: env.JWT_SECRET,
    rateLimit: rateLimitConfig
};

// Configuración de telemetría
const telemetryConfig = {
    enabled: process.env.TELEMETRY_ENABLED === 'true',
    endpoint: process.env.TELEMETRY_ENDPOINT
};

// Configuración de alertas
const alertsConfig = {
    email: {
        enabled: process.env.EMAIL_ALERTS_ENABLED === 'true',
        from: process.env.EMAIL_FROM || 'alerts@DobackSoft.com',
        to: process.env.EMAIL_TO || 'admin@DobackSoft.com'
    },
    slack: {
        enabled: process.env.SLACK_ALERTS_ENABLED === 'true',
        webhookUrl: process.env.SLACK_WEBHOOK_URL
    }
};

// Configuración de mantenimiento
const maintenanceConfig = {
    enabled: process.env.MAINTENANCE_MODE === 'true',
    message: process.env.MAINTENANCE_MESSAGE || 'El sistema está en mantenimiento'
};

// Validar configuración crítica
if (jwtConfig.secret === 'your-secret-key') {
    logger.warn(
        'Se está utilizando la clave JWT por defecto. Por favor, configure JWT_SECRET en las variables de entorno.'
    );
}

// Configuración del servidor
const serverConfig = {
    port: env.PORT,
    nodeEnv: env.NODE_ENV,
    host: process.env.HOST || 'localhost',
    timeout: env.SERVER_TIMEOUT
};

// Configuración de logging
const logConfig = {
    level: env.LOG_LEVEL,
    file: process.env.LOG_FILE || 'logs/app.log'
};

// Configuración de WebSocket
const wsConfig = {
    port: parseInt(process.env.WS_PORT || '3001', 10)
};

// Configuración de Redis
const redisConfig = {
    url: env.REDIS_URL
};

// Configuración de email
const emailConfig = {
    smtp: {
        host: env.SMTP_HOST,
        port: env.SMTP_PORT,
        user: env.SMTP_USER,
        pass: env.SMTP_PASS
    }
};

// Configuración de storage
const storageConfig = {
    type: env.STORAGE_TYPE,
    s3: {
        bucket: env.S3_BUCKET,
        region: env.S3_REGION,
        accessKey: env.S3_ACCESS_KEY,
        secretKey: env.S3_SECRET_KEY
    }
};

// Configuración de features
const featuresConfig = {
    registration: env.ENABLE_REGISTRATION,
    allowPublicRegisterInProduction: env.ALLOW_PUBLIC_REGISTER,
    emailVerification: env.ENABLE_EMAIL_VERIFICATION,
    twoFactorAuth: env.ENABLE_2FA,
    socialLogin: env.ENABLE_SOCIAL_LOGIN,
    allowAuthSmokeEndpoints: env.ENABLE_AUTH_SMOKE_ENDPOINTS
};

// Configuración de desarrollo
const developmentConfig = {
    swagger: env.ENABLE_SWAGGER,
    swaggerInProduction: env.ENABLE_SWAGGER_IN_PROD,
    graphiql: env.ENABLE_GRAPHIQL
};

// Configuración de testing
const testingConfig = {
    databaseUrl: env.TEST_DATABASE_URL,
    redisUrl: env.TEST_REDIS_URL
};

// Configuración de performance
const performanceConfig = {
    cache: {
        enabled: env.ENABLE_CACHE,
        ttl: env.CACHE_TTL
    }
};

// Configuración de sesión
const sessionConfig = {
    secret: env.SESSION_SECRET,
    ttl: env.SESSION_TTL
};

// Configuración de API
const apiConfig = {
    version: env.APP_VERSION,
    prefix: env.API_PREFIX
};

// Configuración de error reporting
const errorReportingConfig = {
    enabled: env.ENABLE_ERROR_REPORTING,
    service: env.ERROR_REPORTING_SERVICE
};

// Configuración de feature flags
const featureFlagsConfig = {
    featureX: env.ENABLE_FEATURE_X,
    featureY: env.ENABLE_FEATURE_Y,
    fleetMind: env.ENABLE_FLEETMIND
};

// Configuración de seguridad de desarrollo
const developmentSecurityConfig = {
    csrf: env.ENABLE_CSRF,
    xssProtection: env.ENABLE_XSS_PROTECTION,
    contentSecurityPolicy: env.ENABLE_CONTENT_SECURITY_POLICY
};

// Configuración de migraciones
const migrationsConfig = {
    auto: env.ENABLE_AUTO_MIGRATIONS,
    path: env.MIGRATIONS_PATH
};

// Configuración de frontend
const frontendConfig = {
    apiUrl: env.REACT_APP_API_URL,
    env: env.REACT_APP_ENV
};

// Configuración de backend
const backendConfig = {
    debug: env.ENABLE_DEBUG_MODE,
    debugApi: env.ENABLE_DEBUG_API,
    queryLogging: env.ENABLE_QUERY_LOGGING
};

// Configuración de reportes
const reportsConfig = {
    dir: env.REPORTS_DIR ?? path.resolve(process.cwd(), 'reports'),
};

// Configuración de Training
if (env.NODE_ENV === 'production' && env.TRAINING_DEV_LOGIN) {
    logger.warn(
        'TRAINING_DEV_LOGIN=true en producción: el endpoint /api/training/auth/dev-login no se monta en prod (solo dev/staging).'
    );
}

// SECURITY: En producción, TRAINING_JWT_SECRET debe ser distinto de JWT_SECRET para
// evitar que tokens del sistema principal puedan ser usados como tokens de training.
if (env.NODE_ENV === 'production' && !env.TRAINING_JWT_SECRET) {
    logger.error(
        'Producción: TRAINING_JWT_SECRET no está configurado. ' +
        'El módulo training usará JWT_SECRET como fallback, lo que permite reutilización de tokens entre sistemas. ' +
        'Definir TRAINING_JWT_SECRET con un valor aleatorio distinto de JWT_SECRET.'
    );
    process.exit(1);
}

const trainingConfig = {
    /** Secret para tokens JWT de training. Obligatorio en producción (distinto de JWT_SECRET). */
    jwtSecret: env.TRAINING_JWT_SECRET ?? env.JWT_SECRET,
    devLoginEnabled: env.TRAINING_DEV_LOGIN,
    timeToleranceMinutes: env.TRAINING_TIME_TOLERANCE_MINUTES,
    engineActiveMinutes: env.TRAINING_ENGINE_ACTIVE_MINUTES,
    minDistanceMeters: env.TRAINING_MIN_DISTANCE_METERS,
    /** Segundos aproximados por violación de velocidad (duración estimada; ver docs/training) */
    speedViolationAvgSeconds: env.TRAINING_SPEED_VIOLATION_AVG_SECONDS,
    adminPin: env.TRAINING_ADMIN_PIN ?? ''
};

const trainingAdminPin = env.TRAINING_ADMIN_PIN;
if (trainingAdminPin && !trainingAdminPin.startsWith('$2b$')) {
    // v15 T8-02: en dev seguimos avisando; en prod bloqueamos el arranque. Antes solo warn,
    // el backend arrancaba igual y el PIN quedaba vulnerable en logs, procesos y backups.
    if (env.NODE_ENV === 'production') {
        logger.error('[TRAINING] TRAINING_ADMIN_PIN must be bcrypt-hashed in production. Hashear con: node -e "require(\'bcryptjs\').hash(\'tu-pin\',10).then(h => process.stdout.write(h+\'\\n\'))"');
        process.exit(1);
    }
    logger.warn('[TRAINING] TRAINING_ADMIN_PIN está en plaintext. Hashear con: node -e "require(\'bcryptjs\').hash(\'tu-pin\',10).then(h => process.stdout.write(h+\'\\n\'))"');
}

// Exportar configuración
export const config = {
    app: appConfig,
    database: dbConfig,
    jwt: jwtConfig,
    server: serverConfig,
    log: logConfig,
    ws: wsConfig,
    cors: corsConfig,
    rateLimit: rateLimitConfig,
    security: {
        ...securityConfig,
        ...developmentSecurityConfig
    },
    telemetry: telemetryConfig,
    alerts: alertsConfig,
    maintenance: maintenanceConfig,
    email: emailConfig,
    redis: redisConfig,
    storage: storageConfig,
    features: featuresConfig,
    development: developmentConfig,
    testing: testingConfig,
    performance: performanceConfig,
    session: sessionConfig,
    api: apiConfig,
    errorReporting: errorReportingConfig,
    featureFlags: featureFlagsConfig,
    migrations: migrationsConfig,
    frontend: frontendConfig,
    backend: backendConfig,
    reports: reportsConfig,
    training: trainingConfig,
    valhalla: {
        url: env.VALHALLA_URL ?? 'http://localhost:8002',
        enabled: env.ENABLE_VALHALLA_MAP_MATCHING,
        debug: env.DEBUG_VALHALLA,
        osmGraphVersion: env.OSM_GRAPH_VERSION ?? '2026-02'
    },
    // v15 T7-03: TOMTOM_API_KEY ya estaba en el schema Zod pero no se exportaba al objeto
    // config. Los 3 consumidores la leían vía process.env directo saltándose la validación.
    tomtom: {
        apiKey: env.TOMTOM_API_KEY ?? ''
    },
    pipeline: {
        allowSystemOrgFallback:
            env.NODE_ENV !== 'production' && env.PIPELINE_ALLOW_SYSTEM_ORG_FALLBACK
    },
    commandCenter: {
        enableRealtimeGps: env.ENABLE_REALTIME_GPS,
        gpsUpdateIntervalMs: env.GPS_UPDATE_INTERVAL_MS,
        apiRateLimit: env.CC_API_RATE_LIMIT
    },
    fleetMind: {
        enabled: env.ENABLE_FLEETMIND,
        openaiApiKey: env.OPENAI_API_KEY
    }
} as const;

/** Guard for FleetMind routes and services. */
export function isFleetMindEnabled(): boolean {
    return env.ENABLE_FLEETMIND;
}

export default config;
