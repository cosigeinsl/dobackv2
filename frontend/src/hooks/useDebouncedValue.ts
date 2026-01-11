import { useEffect, useState } from 'react';

/**
 * Hook para debouncear un valor
 * Útil para evitar llamadas excesivas a la API cuando el usuario escribe o cambia filtros
 * 
 * @param value - Valor a debouncear
 * @param delay - Delay en milisegundos (default: 300ms)
 * @returns Valor debounceado
 */
export function useDebouncedValue<T>(value: T, delay: number = 300): T {
    const [debouncedValue, setDebouncedValue] = useState<T>(value);

    useEffect(() => {
        // Set timeout para actualizar el valor debounceado
        const handler = setTimeout(() => {
            setDebouncedValue(value);
        }, delay);

        // Limpiar timeout si el valor cambia antes de que expire el delay
        return () => {
            clearTimeout(handler);
        };
    }, [value, delay]);

    return debouncedValue;
}
