import { useEffect, useState } from 'react';
import { getEventClusters } from '../services/clustering';

export function useEventClusters(params: Record<string, string | number | boolean>, token: string) {
    const [clusters, setClusters] = useState<unknown[]>([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const refetch = async () => {
        setLoading(true);
        setError(null);
        try {
            const data = await getEventClusters(params, token);
            setClusters(data);
        } catch (err: unknown) {
            setError((err as { message?: string })?.message || 'Error al obtener clusters');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        if (token) {
            refetch();
        }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- refetch stable; params/token sufficient
    }, [params, token]);

    return { clusters, loading, error, refetch };
} 