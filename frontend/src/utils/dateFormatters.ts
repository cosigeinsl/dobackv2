/**
 * Utilidades para formateo de fechas
 * Estandariza el formato de fechas para uso en API y componentes
 */

/**
 * Formatea una fecha para uso en API (YYYY-MM-DD)
 * Acepta múltiples formatos de entrada y los convierte al formato estándar
 */
export const formatDateForAPI = (date: string | Date | null | undefined): string | null => {
    if (!date) return null;
    
    // Si es un objeto Date
    if (date instanceof Date) {
        if (isNaN(date.getTime())) return null;
        return date.toISOString().split('T')[0];
    }
    
    // Si es string, detectar formato y convertir
    const dateStr = String(date).trim();
    
    if (!dateStr) return null;
    
    // Ya está en formato YYYY-MM-DD
    if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
        return dateStr;
    }
    
    // Formato DD/MM/YYYY
    if (/^\d{1,2}\/\d{1,2}\/\d{4}$/.test(dateStr)) {
        const [day, month, year] = dateStr.split('/');
        return `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
    }
    
    // Formato DD-MM-YYYY
    if (/^\d{1,2}-\d{1,2}-\d{4}$/.test(dateStr)) {
        const [day, month, year] = dateStr.split('-');
        return `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
    }
    
    // Intentar parsear como ISO
    try {
        const parsed = new Date(dateStr);
        if (!isNaN(parsed.getTime())) {
            return parsed.toISOString().split('T')[0];
        }
    } catch {
        // Ignorar errores de parsing
    }
    
    // Si no se puede parsear, retornar null
    return null;
};

/**
 * Formatea una fecha para mostrar en UI (DD/MM/YYYY)
 */
export const formatDateForDisplay = (date: string | Date | null | undefined): string => {
    if (!date) return '';
    
    let dateObj: Date;
    
    if (date instanceof Date) {
        dateObj = date;
    } else {
        // Intentar parsear string
        const apiDate = formatDateForAPI(date);
        if (!apiDate) return '';
        dateObj = new Date(apiDate + 'T00:00:00');
    }
    
    if (isNaN(dateObj.getTime())) return '';
    
    const day = dateObj.getDate().toString().padStart(2, '0');
    const month = (dateObj.getMonth() + 1).toString().padStart(2, '0');
    const year = dateObj.getFullYear();
    
    return `${day}/${month}/${year}`;
};

/**
 * Valida si una fecha está en formato válido para API
 */
export const isValidAPIDateFormat = (date: string): boolean => {
    if (!date) return false;
    return /^\d{4}-\d{2}-\d{2}$/.test(date);
};

/**
 * Normaliza un rango de fechas para uso en API
 */
export const normalizeDateRange = (
    start: string | Date | null | undefined,
    end: string | Date | null | undefined
): { start: string | null; end: string | null } => {
    return {
        start: formatDateForAPI(start),
        end: formatDateForAPI(end)
    };
};
