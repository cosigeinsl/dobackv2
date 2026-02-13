/**
 * Utilidades de formateo de fechas para PDFs y reportes
 * ✅ Estandariza formato de fechas en todo el backend
 */

/**
 * Devuelve [inicio, fin] del día en Europe/Madrid como Date (alineado con getLocalDateKey del Visor).
 * Usar para filtrar sesiones por día local y garantizar consistencia Panel/Visor.
 */
export function getMadridDayBounds(dateStr: string): { start: Date; end: Date } {
    if (dateStr.includes('T')) {
        const d = new Date(dateStr);
        return { start: d, end: new Date(d.getTime() + 86400000 - 1) };
    }
    const [y, m, d] = dateStr.split('-').map(Number);
    const noonUtc = new Date(Date.UTC(y, m - 1, d, 12, 0, 0, 0));
    const madridHour = parseInt(
        new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid', hour: '2-digit', hour12: false }).format(noonUtc),
        10
    );
    const madridMinute = parseInt(
        new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid', minute: '2-digit' }).format(noonUtc),
        10
    );
    const startMs = noonUtc.getTime() - (madridHour * 3600 + madridMinute * 60) * 1000;
    const start = new Date(startMs);
    const end = new Date(startMs + 86400000 - 1);
    return { start, end };
}

/**
 * Formatea fecha y hora completa en español
 * @param date - Fecha a formatear (Date, string o timestamp)
 * @returns String formateado: "20/12/2025, 14:30:45"
 */
export function formatDateTime(date: Date | string | number): string {
    try {
        const dateObj = typeof date === 'string' || typeof date === 'number' 
            ? new Date(date) 
            : date;
        
        if (isNaN(dateObj.getTime())) {
            return 'Fecha inválida';
        }

        return dateObj.toLocaleString('es-ES', {
            day: '2-digit',
            month: '2-digit',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit'
        });
    } catch (error) {
        return 'Fecha inválida';
    }
}

/**
 * Formatea solo la fecha en español
 * @param date - Fecha a formatear (Date, string o timestamp)
 * @returns String formateado: "20/12/2025"
 */
export function formatDate(date: Date | string | number): string {
    try {
        const dateObj = typeof date === 'string' || typeof date === 'number' 
            ? new Date(date) 
            : date;
        
        if (isNaN(dateObj.getTime())) {
            return 'Fecha inválida';
        }

        return dateObj.toLocaleDateString('es-ES', {
            day: '2-digit',
            month: '2-digit',
            year: 'numeric'
        });
    } catch (error) {
        return 'Fecha inválida';
    }
}

/**
 * Formatea solo la hora en español
 * @param date - Fecha a formatear (Date, string o timestamp)
 * @returns String formateado: "14:30"
 */
export function formatTime(date: Date | string | number): string {
    try {
        const dateObj = typeof date === 'string' || typeof date === 'number' 
            ? new Date(date) 
            : date;
        
        if (isNaN(dateObj.getTime())) {
            return 'Hora inválida';
        }

        return dateObj.toLocaleTimeString('es-ES', {
            hour: '2-digit',
            minute: '2-digit'
        });
    } catch (error) {
        return 'Hora inválida';
    }
}

/**
 * Formatea fecha larga en español (para portadas)
 * @param date - Fecha a formatear (Date, string o timestamp)
 * @returns String formateado: "20 de diciembre de 2025"
 */
export function formatLongDate(date: Date | string | number): string {
    try {
        const dateObj = typeof date === 'string' || typeof date === 'number' 
            ? new Date(date) 
            : date;
        
        if (isNaN(dateObj.getTime())) {
            return 'Fecha inválida';
        }

        return dateObj.toLocaleDateString('es-ES', {
            day: '2-digit',
            month: 'long',
            year: 'numeric'
        });
    } catch (error) {
        return 'Fecha inválida';
    }
}

/**
 * Formatea fecha y hora para portadas de PDF
 * @param date - Fecha a formatear (Date, string o timestamp)
 * @returns String formateado: "20 de diciembre de 2025 - 14:30"
 */
export function formatDateTimeForCover(date: Date | string | number): string {
    try {
        const dateObj = typeof date === 'string' || typeof date === 'number' 
            ? new Date(date) 
            : date;
        
        if (isNaN(dateObj.getTime())) {
            return 'Fecha inválida';
        }

        const dateStr = dateObj.toLocaleDateString('es-ES', {
            day: '2-digit',
            month: 'long',
            year: 'numeric'
        });
        
        const timeStr = dateObj.toLocaleTimeString('es-ES', {
            hour: '2-digit',
            minute: '2-digit'
        });

        return `${dateStr} - ${timeStr}`;
    } catch (error) {
        return 'Fecha inválida';
    }
}

