import axios from 'axios';

const LOG_LEVELS = {
    DEBUG: 0,
    INFO: 1,
    WARN: 2,
    ERROR: 3
};

type LogLevelKey = keyof typeof LOG_LEVELS;

// Soporta VITE_LOG_LEVEL env var: debug, info, warn, error (default: info en prod, debug en dev)
const getLogLevel = (): LogLevelKey => {
    const envLogLevel = typeof import.meta !== 'undefined' && import.meta.env?.VITE_LOG_LEVEL;
    if (envLogLevel && envLogLevel in LOG_LEVELS) {
        return envLogLevel as LogLevelKey;
    }
    return import.meta.env?.DEV ? 'DEBUG' : 'WARN';
};

const CURRENT_LOG_LEVEL = LOG_LEVELS[getLogLevel()];

const CONSOLE_METHODS: Record<keyof typeof LOG_LEVELS, (message?: unknown, ...optional: unknown[]) => void> = {
    DEBUG: console.debug.bind(console),
    INFO: console.info.bind(console),
    WARN: console.warn.bind(console),
    ERROR: console.error.bind(console)
};

const IGNORED_PATHS = [
    '/api/auth/verify',
    '/api/health',
    '/api/metrics'
];

const IGNORED_MESSAGES = [
    'Token agregado a la petición',
    'Respuesta recibida',
    'Resultado de verificación de token',
    'Token configurado en API Service',
    'Token configurado',
    'Sesión configurada',
    'Obteniendo token',
    'Verificando token',
    'Evaluando redirección',
    'Ya hay una redirección en curso'
];

const logToConsole = (level: keyof typeof LOG_LEVELS, message: string, data?: unknown) => {
    const formattedMessage = `[${level}] ${message}`;
    const consoleMethod = CONSOLE_METHODS[level];

    if (data !== undefined) {
        consoleMethod(formattedMessage, data);
    } else {
        consoleMethod(formattedMessage);
    }
};

export const logger = {
    debug: (message: string, data?: unknown) => {
        if (CURRENT_LOG_LEVEL <= LOG_LEVELS.DEBUG && !IGNORED_MESSAGES.includes(message)) {
            logToConsole('DEBUG', message, data);
        }
    },
    info: (message: string, data?: unknown) => {
        if (CURRENT_LOG_LEVEL <= LOG_LEVELS.INFO && !IGNORED_MESSAGES.includes(message)) {
            logToConsole('INFO', message, data);
        }
    },
    warn: (message: string, data?: unknown) => {
        if (CURRENT_LOG_LEVEL <= LOG_LEVELS.WARN && !IGNORED_MESSAGES.includes(message)) {
            logToConsole('WARN', message, data);
        }
    },
    error: (message: string, data?: unknown) => {
        if (CURRENT_LOG_LEVEL <= LOG_LEVELS.ERROR && !IGNORED_MESSAGES.includes(message)) {
            logToConsole('ERROR', message, data);
        }
    }
};

// Middleware de logging para Axios
export const setupAxiosLogging = () => {
    const requestLogging = axios.interceptors.request.use(
        config => {
            if (!config.url || IGNORED_PATHS.some(path => config.url?.includes(path))) {
                return config;
            }

            logger.debug('API Request', {
                method: config.method,
                url: config.url
            });
            return config;
        },
        error => {
            logger.error('API Request Error', error);
            return Promise.reject(error);
        }
    );

    const responseLogging = axios.interceptors.response.use(
        response => {
            if (!response.config.url || IGNORED_PATHS.some(path => response.config.url?.includes(path))) {
                return response;
            }

            logger.debug('API Response', {
                status: response.status,
                url: response.config.url
            });
            return response;
        },
        error => {
            if (!error.config?.url || IGNORED_PATHS.some(path => error.config.url?.includes(path))) {
                return Promise.reject(error);
            }

            logger.error('API Response Error', {
                status: error.response?.status,
                url: error.config.url,
                message: error.message
            });
            return Promise.reject(error);
        }
    );

    return () => {
        axios.interceptors.request.eject(requestLogging);
        axios.interceptors.response.eject(responseLogging);
    };
};

