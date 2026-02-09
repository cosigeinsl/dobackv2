/**
 * Hook para cargar narrativas bajo demanda (lazy loading)
 * Solo carga cuando el usuario las necesita
 */

import { useQuery } from '@tanstack/react-query';
import { useAuth } from '../contexts/AuthContext';
import { apiService } from '../services/api';
import { logger } from '../utils/logger';

interface NarrativasResult {
    salidas: Array<{
        numero: number;
        titulo: string;
        horaInicio: string;
        horaFin: string;
        duracionMinutos: number;
        distanciaKm: number;
        rotativoInicio: boolean;
        rotativoFin: boolean;
        intervenciones?: Array<{
            hora: string;
            ubicacion: string;
            duracionMinutos: number;
        }>;
        segmentos?: Array<{
            horaInicio: string;
            tipoNombre: string;
            duracionSegundos: number;
            anchorIdx?: number;
        }>;
        timeline?: string[];
    }>;
    resumenDia: string[];
    totalSalidas: number;
    totalIntervenciones: number;
}

export function useNarratives(options?: {
    sessionIds?: string[];
    enabled?: boolean;
}) {
    const { user } = useAuth();
    const sessionIds = options?.sessionIds || [];
    const isEnabled = (options?.enabled !== false) && !!user?.organizationId && sessionIds.length > 0;

    const queryKey = ['narratives', sessionIds.sort().join(',')];

    const query = useQuery({
        queryKey,
        queryFn: async (): Promise<NarrativasResult | null> => {
            if (!sessionIds || sessionIds.length === 0) {
                return null;
            }

            if (process.env.NODE_ENV === 'development') {
                logger.info('📝 Cargando narrativas bajo demanda', {
                    sessionIdsCount: sessionIds.length
                });
            }

            const sessionIdsParam = sessionIds.join(',');
            const raw = await apiService.get<NarrativasResult>(`/api/sessions/timeline/narratives?sessionIds=${sessionIdsParam}`, {
                timeout: 120000 // 2 minutos para narrativas (proceso puede ser lento)
            });
            type NarrativesBody = { success: boolean; narrativas?: NarrativasResult; cached?: boolean };
            const response = raw as unknown as NarrativesBody;

            if (response.success && response.narrativas) {
                if (process.env.NODE_ENV === 'development') {
                    logger.info('✅ Narrativas cargadas', {
                        salidas: response.narrativas.totalSalidas,
                        intervenciones: response.narrativas.totalIntervenciones,
                        cached: response.cached
                    });
                }
                return response.narrativas;
            }

            return null;
        },
        enabled: isEnabled,
        staleTime: 60 * 60 * 1000, // 1 hora (datos históricos no cambian)
        gcTime: 120 * 60 * 1000, // 2 horas
        retry: 2,
        retryDelay: 1000
    });

    return {
        ...query,
        narrativas: query.data || null
    };
}
