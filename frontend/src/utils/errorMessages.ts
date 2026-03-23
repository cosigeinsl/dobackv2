/**
 * Mensaje de error mejorado para problemas de conexión
 * DobackSoft - Sistema de Monitoreo de Estabilidad
 */

export const CONNECTION_ERROR_MESSAGES = {
    TIMEOUT: {
        title: '⏱️ Timeout de Conexión',
        message: 'El servidor está tardando demasiado en responder.',
        solutions: [
            'Verificar que el backend esté ejecutándose en el puerto 9998',
            'Comprobar la conexión a internet',
            'Reintentar la operación en unos segundos'
        ]
    },
    NETWORK_ERROR: {
        title: '🌐 Error de Red',
        message: 'No se puede conectar con el servidor.',
        solutions: [
            'Verificar que el backend esté iniciado: cd backend && npm run dev',
            'Comprobar que el puerto 9998 esté disponible',
            'Revisar la configuración de firewall'
        ]
    },
    SERVER_ERROR: {
        title: '🔧 Error del Servidor',
        message: 'El servidor ha devuelto un error.',
        solutions: [
            'Revisar los logs del backend',
            'Verificar la configuración de la base de datos',
            'Contactar al administrador del sistema'
        ]
    },
    AUTH_ERROR: {
        title: '🔐 Error de Autenticación',
        message: 'Credenciales incorrectas o sesión expirada.',
        solutions: [
            'Verificar usuario y contraseña',
            'Intentar iniciar sesión nuevamente',
            'Contactar al administrador si el problema persiste'
        ]
    }
};

export interface ParsedConnectionError {
    code?: string;
    message: string;
    responseStatus?: number;
    configUrl?: string;
}

/** Normaliza errores de red (Axios, fetch, Error nativo) para mensajes y diagnóstico */
export function parseConnectionLikeError(error: unknown): ParsedConnectionError {
    if (error === null || error === undefined) {
        return { message: 'Ha ocurrido un error inesperado.' };
    }
    if (error instanceof Error) {
        return { message: error.message };
    }
    if (typeof error !== 'object') {
        return { message: String(error) };
    }
    const o = error as Record<string, unknown>;
    const message =
        typeof o.message === 'string' && o.message.length > 0
            ? o.message
            : 'Ha ocurrido un error inesperado.';
    const code = typeof o.code === 'string' ? o.code : undefined;
    let responseStatus: number | undefined;
    if (o.response && typeof o.response === 'object' && o.response !== null) {
        const r = o.response as Record<string, unknown>;
        if (typeof r.status === 'number') {
            responseStatus = r.status;
        }
    }
    let configUrl: string | undefined;
    if (o.config && typeof o.config === 'object' && o.config !== null) {
        const c = o.config as Record<string, unknown>;
        if (typeof c.url === 'string') {
            configUrl = c.url;
        }
    }
    return { code, message, responseStatus, configUrl };
}

export function getConnectionErrorMessage(error: unknown) {
    const { code, message, responseStatus } = parseConnectionLikeError(error);

    if (code === 'ECONNABORTED' || message.includes('timeout')) {
        return CONNECTION_ERROR_MESSAGES.TIMEOUT;
    }

    if (code === 'ECONNREFUSED' || message.includes('Network Error')) {
        return CONNECTION_ERROR_MESSAGES.NETWORK_ERROR;
    }

    if (responseStatus !== undefined && responseStatus >= 500) {
        return CONNECTION_ERROR_MESSAGES.SERVER_ERROR;
    }

    if (responseStatus === 401 || responseStatus === 403) {
        return CONNECTION_ERROR_MESSAGES.AUTH_ERROR;
    }

    return {
        title: '❌ Error Desconocido',
        message: message || 'Ha ocurrido un error inesperado.',
        solutions: [
            'Recargar la página',
            'Verificar la conexión a internet',
            'Contactar al soporte técnico'
        ]
    };
}

export function formatErrorMessage(error: unknown): string {
    const errorInfo = getConnectionErrorMessage(error);

    let message = `${errorInfo.title}\n\n${errorInfo.message}\n\nSoluciones:\n`;

    errorInfo.solutions.forEach((solution, index) => {
        message += `${index + 1}. ${solution}\n`;
    });

    return message;
}
