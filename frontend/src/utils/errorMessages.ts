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

interface AxiosLikeError {
    code?: string;
    message?: string;
    response?: {
        status?: number;
    };
}

export function getConnectionErrorMessage(error: unknown) {
    const err = error as AxiosLikeError;
    const message = err.message || '';
    const status = err.response?.status;
    const code = err.code || '';

    if (code === 'ECONNABORTED' || message.includes('timeout')) {
        return CONNECTION_ERROR_MESSAGES.TIMEOUT;
    }

    if (code === 'ECONNREFUSED' || message.includes('Network Error')) {
        return CONNECTION_ERROR_MESSAGES.NETWORK_ERROR;
    }

    if (status !== undefined && status >= 500) {
        return CONNECTION_ERROR_MESSAGES.SERVER_ERROR;
    }

    if (status === 401 || status === 403) {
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
