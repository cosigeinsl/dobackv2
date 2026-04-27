/**
 * Hook para resultado de examen de sesión Training.
 */
import { useQuery } from '@tanstack/react-query';
import { TRAINING_ENDPOINTS, createTrainingAuthHeaders, API_CONFIG, trainingFetch } from '../config/api';
import { trainingKeys } from '../constants/queryKeys';

export interface ExamResult {
    result: 'APTO' | 'SUSPENSO';
    stabilityFaltas: { leve: number; moderada: number; grave: number };
    speedFaltas: { leveSeconds: number; moderadaSeconds: number; graveSeconds: number };
    thresholds: {
        maxStabilityLeve: number;
        maxStabilityModerada: number;
        maxStabilityGrave: number;
        maxSpeedLeveSeconds: number;
        maxSpeedModeradaSeconds: number;
        maxSpeedGraveSeconds: number;
    };
}

async function fetchExamResult(sessionId: string, token: string): Promise<ExamResult | null> {
    const res = await trainingFetch(TRAINING_ENDPOINTS.INSTRUCTOR_SESSION_EXAM_RESULT(sessionId), {
        headers: createTrainingAuthHeaders(token),
        timeout: API_CONFIG.TIMEOUTS.REQUEST,
    });
    if (!res.ok) return null;
    return res.json() as Promise<ExamResult>;
}

export function useTrainingSessionExam(sessionId: string | undefined, token: string | null) {
    return useQuery({
        queryKey: trainingKeys.sessionExam(sessionId ?? ''),
        queryFn: () => fetchExamResult(sessionId ?? '', token ?? ''),
        enabled: !!sessionId && !!token,
        staleTime: 30 * 1000,
    });
}
