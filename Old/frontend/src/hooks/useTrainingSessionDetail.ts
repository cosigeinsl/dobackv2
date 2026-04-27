/**
 * Hook para detalle de sesión Training con React Query.
 * Deduplicación automática, caché y refetch según best practices Vercel.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { TRAINING_ENDPOINTS, createTrainingAuthHeaders, API_CONFIG, trainingFetch } from '../config/api';
import { trainingKeys } from '../constants/queryKeys';

export type TrainingStatus = 'RUNNING' | 'FINISHED' | 'PROCESSED' | 'ERROR' | 'INVALIDATED' | 'UNASSIGNED';

export interface SessionSummary {
    sessionId: string;
    trainingRouteCode?: string;
    trainingRouteName?: string;
    trainingStatus: TrainingStatus | null;
    studentIdentifier?: string;
    studentDisplayName?: string;
    startTime: string;
    endTime: string | null;
    durationSeconds?: number | null;
    stabilityBySeverity?: Record<string, number>;
    stabilityEventsCount?: number;
    speedViolationCount?: number;
    speedOverLimitSecondsApprox?: number;
    matcheddistance?: number;
    hasMetrics: boolean;
}

export interface AuditItem {
    id: string;
    action: string;
    actorIdentifier?: string;
    actorDisplayName?: string;
    metadata?: Record<string, unknown>;
    createdAt: string;
}

export interface StabilityEventItem {
    id: string;
    lat: number;
    lng: number;
    timestamp: string;
    severity: string;
    type: string;
    details?: unknown;
    speed?: number;
}

export interface SpeedEventItem {
    id: string;
    lat: number;
    lng: number;
    timestamp: string;
    speed: number;
    speedLimit: number;
    excess: number;
}

export interface SessionEvents {
    stability: StabilityEventItem[];
    speed: SpeedEventItem[];
}

async function fetchSessionSummary(sessionId: string, token: string): Promise<SessionSummary | null> {
    const res = await trainingFetch(TRAINING_ENDPOINTS.INSTRUCTOR_SESSION_SUMMARY(sessionId), {
        headers: createTrainingAuthHeaders(token),
        timeout: API_CONFIG.TIMEOUTS.REQUEST,
    });
    if (!res.ok) return null;
    return res.json() as Promise<SessionSummary>;
}

async function fetchAuditLog(sessionId: string, token: string): Promise<AuditItem[]> {
    const res = await trainingFetch(`${TRAINING_ENDPOINTS.ADMIN_AUDIT_LOG}?sessionId=${sessionId}&limit=20`, {
        headers: createTrainingAuthHeaders(token),
        timeout: API_CONFIG.TIMEOUTS.REQUEST,
    });
    if (!res.ok) return [];
    const data = await res.json();
    return (data.items || []) as AuditItem[];
}

async function fetchSessionEvents(sessionId: string, token: string): Promise<SessionEvents> {
    const res = await trainingFetch(TRAINING_ENDPOINTS.SESSION_EVENTS(sessionId), {
        headers: createTrainingAuthHeaders(token),
        timeout: API_CONFIG.TIMEOUTS.REQUEST,
    });
    if (!res.ok) return { stability: [], speed: [] };
    const data = await res.json();
    return {
        stability: (data.stability || []) as StabilityEventItem[],
        speed: (data.speed || []) as SpeedEventItem[],
    };
}

export function useTrainingSessionDetail(sessionId: string | undefined, token: string | null, fetchAudit: boolean) {
    const queryClient = useQueryClient();

    const summaryQuery = useQuery({
        queryKey: trainingKeys.session(sessionId ?? ''),
        queryFn: () => fetchSessionSummary(sessionId ?? '', token ?? ''),
        enabled: !!sessionId && !!token,
        staleTime: 30 * 1000,
    });

    const auditQuery = useQuery({
        queryKey: trainingKeys.sessionAudit(sessionId ?? ''),
        queryFn: () => fetchAuditLog(sessionId ?? '', token ?? ''),
        enabled: !!sessionId && !!token && fetchAudit,
        staleTime: 30 * 1000,
    });

    const eventsQuery = useQuery({
        queryKey: trainingKeys.sessionEvents(sessionId ?? ''),
        queryFn: () => fetchSessionEvents(sessionId ?? '', token ?? ''),
        enabled: !!sessionId && !!token,
        staleTime: 30 * 1000,
    });

    const invalidateMutation = useMutation({
        mutationFn: async ({ reason, confirm }: { reason: string; confirm: string }) => {
            const res = await trainingFetch(TRAINING_ENDPOINTS.INSTRUCTOR_SESSION_INVALIDATE(sessionId ?? ''), {
                method: 'POST',
                headers: { ...createTrainingAuthHeaders(token ?? ''), 'Content-Type': 'application/json' },
                timeout: API_CONFIG.TIMEOUTS.REQUEST,
                body: JSON.stringify({ reason, confirm }),
            });
            if (!res.ok) {
                const data = await res.json();
                throw new Error(data.error || 'Error al invalidar');
            }
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: trainingKeys.session(sessionId ?? '') });
            queryClient.invalidateQueries({ queryKey: trainingKeys.sessionEvents(sessionId ?? '') });
        },
    });

    const reprocessMutation = useMutation({
        mutationFn: async () => {
            const res = await trainingFetch(TRAINING_ENDPOINTS.ADMIN_SESSION_REPROCESS(sessionId ?? ''), {
                method: 'POST',
                headers: createTrainingAuthHeaders(token ?? ''),
                timeout: API_CONFIG.TIMEOUTS.REQUEST,
            });
            if (!res.ok) throw new Error('Error al reprocesar');
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: trainingKeys.session(sessionId ?? '') });
        },
    });

    const validateMutation = useMutation({
        mutationFn: async () => {
            const res = await trainingFetch(TRAINING_ENDPOINTS.ADMIN_SESSION_VALIDATE(sessionId ?? ''), {
                method: 'POST',
                headers: createTrainingAuthHeaders(token ?? ''),
                timeout: API_CONFIG.TIMEOUTS.REQUEST,
            });
            if (!res.ok) {
                const data = await res.json();
                throw new Error(data.error || 'Error al validar');
            }
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: trainingKeys.session(sessionId ?? '') });
        },
    });

    return {
        summary: summaryQuery.data ?? null,
        auditItems: auditQuery.data ?? [],
        events: eventsQuery.data ?? { stability: [], speed: [] },
        isLoading: summaryQuery.isLoading,
        refetch: summaryQuery.refetch,
        invalidateMutation,
        reprocessMutation,
        validateMutation,
    };
}
