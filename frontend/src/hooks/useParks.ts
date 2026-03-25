import { useCallback, useEffect, useState } from 'react';
import { getAllParks } from '../services/parks';

export interface Park {
    id: string;
    name: string;
    identifier?: string;
}

export function useParks(token: string) {
    const [parks, setParks] = useState<Park[]>([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const fetchParks = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            const data = await getAllParks(token);
            setParks(data as Park[]);
        } catch (err: unknown) {
            setError(err instanceof Error ? err.message : 'Error al obtener parques');
        } finally {
            setLoading(false);
        }
    }, [token]);

    useEffect(() => {
        if (token) fetchParks();
    }, [token, fetchParks]);

    return { parks, loading, error, refetch: fetchParks };
} 