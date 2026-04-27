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
 * Parsea from/to para filtrado de sesiones/eventos.
 * - Fechas sin hora (YYYY-MM-DD): siempre Europe/Madrid (inicio día from → fin día to exclusivo).
 * - Fechas con hora: timestamps exactos.
 * Usar en todos los endpoints que filtran por fecha para consistencia Panel/Visor.
 */
export function parseDateRangeForFilter(from?: string, to?: string): { dateFrom?: Date; dateToExclusive?: Date } {
    let dateFrom: Date | undefined;
    let dateToExclusive: Date | undefined;

    if (from && to) {
        if (from === to && !from.includes('T')) {
            const { start, end } = getMadridDayBounds(from);
            dateFrom = start;
            dateToExclusive = new Date(end.getTime() + 1);
            return { dateFrom, dateToExclusive };
        }

        if (!from.includes('T') && !to.includes('T')) {
            const { start: fromStart } = getMadridDayBounds(from);
            const { end: toEnd } = getMadridDayBounds(to);
            dateFrom = fromStart;
            dateToExclusive = new Date(toEnd.getTime() + 1);
            return { dateFrom, dateToExclusive };
        }

        let fromDate: Date;
        let toDate: Date;

        if (from.includes('T')) {
            fromDate = new Date(from);
        } else {
            const [year, month, day] = from.split('-').map(Number);
            fromDate = new Date(Date.UTC(year, month - 1, day, 0, 0, 0, 0));
        }

        if (to.includes('T')) {
            toDate = new Date(to);
        } else {
            const [year, month, day] = to.split('-').map(Number);
            toDate = new Date(Date.UTC(year, month - 1, day, 0, 0, 0, 0));
        }

        if (fromDate.getTime() > toDate.getTime()) {
            const temp = fromDate;
            fromDate = toDate;
            toDate = temp;
        }

        dateFrom = fromDate;
        dateToExclusive = new Date(toDate.getTime());
        dateToExclusive.setUTCDate(dateToExclusive.getUTCDate() + 1);
    }

    return { dateFrom, dateToExclusive };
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
 * Convierte segundos a formato HH:mm:ss (00:00:00 si no hay datos o 0)
 */
export function secondsToHhMmSs(seconds: number | null | undefined): string {
    const s = Math.max(0, Math.floor(Number(seconds) || 0));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const sec = s % 60;
    return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}:${sec.toString().padStart(2, '0')}`;
}

/**
 * Convierte segundos a formato "00h:00m:00s" (para reportes corporativos)
 */
export function secondsToHmsDisplay(seconds: number | null | undefined): string {
    const s = Math.max(0, Math.floor(Number(seconds) || 0));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const sec = s % 60;
    return `${h.toString().padStart(2, '0')}h:${m.toString().padStart(2, '0')}m:${sec.toString().padStart(2, '0')}s`;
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

