import { createMockPrisma } from './src/test/utils';

// ✅ FASE -1: Configurar variables de entorno para tests con credenciales correctas
// Usar TEST_DATABASE_URL si existe (p. ej. CI usa dobacksoft_test con migraciones aplicadas)
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL || process.env.DATABASE_URL;
process.env.JWT_SECRET = 'test-secret-key';
process.env.JWT_EXPIRES_IN = '1h';
process.env.PORT = '3001';
process.env.NODE_ENV = 'test';
process.env.USE_ADVANCED_DETECTOR = 'false';
process.env.EMAIL_HOST = 'smtp.test.com';
process.env.EMAIL_PORT = '587';
process.env.EMAIL_USER = 'test@test.com';
process.env.EMAIL_PASS = 'test-password';
process.env.EMAIL_FROM = 'noreply@test.com';
process.env.BCRYPT_SALT_ROUNDS = '10';
process.env.PASSWORD_MIN_LENGTH = '8';
process.env.PASSWORD_MAX_LENGTH = '100';
process.env.TELEMETRY_INTERVAL_MS = '1000';
process.env.TELEMETRY_BATCH_SIZE = '100';
process.env.ALERT_CHECK_INTERVAL_MS = '5000';
process.env.ALERT_THRESHOLD = '0.8';
process.env.MAINTENANCE_CHECK_INTERVAL_MS = '3600000';
process.env.MAINTENANCE_NOTIFICATION_DAYS = '7';
process.env.LOG_LEVEL = 'error';
process.env.LOG_FILE = 'logs/test.log';
process.env.WS_PORT = '3002';
process.env.CORS_ORIGIN = 'http://localhost:3000';
process.env.RATE_LIMIT_WINDOW_MS = '900000';
process.env.RATE_LIMIT_MAX_REQUESTS = '100';
process.env.TRAINING_DEV_LOGIN = 'true';  // Para tests de integración que usan dev-login

// T5-02 — mockear puppeteer/puppeteer-core globalmente. El browser singleton
// deja handles abiertos que causan Jest force-exit con "intermediate value is
// not a function" desde puppeteer-core/Debug.ts. Tests no renderizan PDFs
// reales — si algún test necesita HTML→PDF real, debe desmockear localmente.
// NOTA: jest.mock es hoisted; la factory debe ser inline.
jest.mock('puppeteer', () => {
    const page = {
        goto: jest.fn(async () => undefined),
        setContent: jest.fn(async () => undefined),
        pdf: jest.fn(async () => Buffer.from('')),
        screenshot: jest.fn(async () => Buffer.from('')),
        close: jest.fn(async () => undefined),
        setViewport: jest.fn(async () => undefined),
        waitForSelector: jest.fn(async () => undefined),
        evaluate: jest.fn(async () => undefined),
    };
    const browser = {
        newPage: jest.fn(async () => page),
        close: jest.fn(async () => undefined),
    };
    return {
        __esModule: true,
        default: { launch: jest.fn(async () => browser) },
        launch: jest.fn(async () => browser),
    };
});
jest.mock('puppeteer-core', () => {
    const page = {
        goto: jest.fn(async () => undefined),
        setContent: jest.fn(async () => undefined),
        pdf: jest.fn(async () => Buffer.from('')),
        screenshot: jest.fn(async () => Buffer.from('')),
        close: jest.fn(async () => undefined),
        setViewport: jest.fn(async () => undefined),
        waitForSelector: jest.fn(async () => undefined),
        evaluate: jest.fn(async () => undefined),
    };
    const browser = {
        newPage: jest.fn(async () => page),
        close: jest.fn(async () => undefined),
    };
    return {
        __esModule: true,
        default: { launch: jest.fn(async () => browser) },
        launch: jest.fn(async () => browser),
    };
});

// ✅ Mock del logger para evitar problemas en tests
jest.mock('./src/utils/logger', () => {
    const mockLogger = {
        info: jest.fn(),
        error: jest.fn(),
        warn: jest.fn(),
        debug: jest.fn(),
        http: jest.fn()
    };

    return {
        createLogger: jest.fn(() => mockLogger),
        logger: mockLogger,
        loggerMiddleware: jest.fn((req, res, next) => next()),
        loggerApp: mockLogger
    };
});

// Configurar cliente de Prisma mock global para tests
const mockPrisma = createMockPrisma();

// Hacer el mock global
global.prisma = mockPrisma;

beforeAll(() => {
    // No necesitamos limpiar la base de datos porque estamos usando un mock
});

afterAll(async () => {
    // T5-02 — cerrar TODAS las conexiones Redis/BullMQ globales si fueron
    // cargadas por el test. Estas se instancian al import del módulo y quedan
    // colgadas; sin close() Jest hace force-exit con "import after environment
    // teardown" y "worker failed to exit gracefully".
    // Usamos require.cache para no forzar el load — si el test no tocó el módulo,
    // nada que cerrar.
    const closables: Array<() => Promise<unknown>> = [];

    const tryInvoke = (modulePath: string, exportKey: string) => {
        try {
            const resolved = require.resolve(modulePath);
            const cached = require.cache[resolved];
            const fn = cached?.exports?.[exportKey];
            if (typeof fn === 'function') {
                closables.push(() => fn());
            }
        } catch {
            // módulo nunca cargado — nada que cerrar
        }
    };

    const tryMethod = (modulePath: string, exportKey: string, method: string) => {
        try {
            const resolved = require.resolve(modulePath);
            const cached = require.cache[resolved];
            const target = cached?.exports?.[exportKey];
            if (target && typeof target[method] === 'function') {
                closables.push(() => target[method]());
            }
        } catch {
            // módulo nunca cargado — nada que cerrar
        }
    };

    // BullMQ queues — use exported closeX() which cierra queue + connection.
    tryInvoke('./src/services/ReportQueueService', 'closeReportQueue');
    tryInvoke('./src/services/fleetmind/FleetMindQueueService', 'closeFleetMindQueue');

    // RedisService singleton
    tryMethod('./src/services/redisService', 'redisService', 'disconnect');

    await Promise.allSettled(closables.map((c) => c()));
}, 10000);

// Configurar matchers personalizados de Jest
expect.extend({
    toBeValidDate(received) {
        const pass = received instanceof Date && !isNaN(received.getTime());
        if (pass) {
            return {
                message: () => `expected ${received} not to be a valid date`,
                pass: true
            };
        } else {
            return {
                message: () => `expected ${received} to be a valid date`,
                pass: false
            };
        }
    },
    toBeValidUUID(received) {
        const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
        const pass = uuidRegex.test(received);
        if (pass) {
            return {
                message: () => `expected ${received} not to be a valid UUID`,
                pass: true
            };
        } else {
            return {
                message: () => `expected ${received} to be a valid UUID`,
                pass: false
            };
        }
    },
    toBeValidEmail(received) {
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        const pass = emailRegex.test(received);
        if (pass) {
            return {
                message: () => `expected ${received} not to be a valid email`,
                pass: true
            };
        } else {
            return {
                message: () => `expected ${received} to be a valid email`,
                pass: false
            };
        }
    }
});
