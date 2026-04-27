/**
 * Hook para detalle de alumno Training con React Query.
 */
import { useCallback } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { TRAINING_ENDPOINTS, createTrainingAuthHeaders, trainingFetch } from '../config/api';
import { trainingKeys } from '../constants/queryKeys';

export type TrainingStatus = 'RUNNING' | 'FINISHED' | 'PROCESSED' | 'ERROR' | 'INVALIDATED' | 'UNASSIGNED';

export interface SessionItem {
    id: string;
    trainingRouteId: string | null;
    trainingRouteCode?: string;
    trainingRouteName?: string;
    trainingStatus: TrainingStatus | null;
    startTime: string;
    endTime: string | null;
    hasMetrics: boolean;
    matcheddistance?: number;
}

export interface StudentDetail {
    id: string;
    identifier: string;
    displayName: string;
    sessions: SessionItem[];
}

async function fetchStudentDetail(studentId: string, token: string): Promise<StudentDetail | null> {
    const res = await trainingFetch(TRAINING_ENDPOINTS.INSTRUCTOR_STUDENT_DETAIL(studentId), {
        headers: createTrainingAuthHeaders(token),
    });
    if (!res.ok) return null;
    return res.json() as Promise<StudentDetail>;
}

export function useTrainingStudentDetail(studentId: string | undefined, token: string | null) {
    const queryClient = useQueryClient();

    const query = useQuery({
        queryKey: trainingKeys.student(studentId ?? ''),
        queryFn: () => fetchStudentDetail(studentId ?? '', token ?? ''),
        enabled: !!studentId && !!token,
        staleTime: 30 * 1000,
    });

    const invalidateQueries = useCallback(() => {
        queryClient.invalidateQueries({ queryKey: trainingKeys.student(studentId ?? '') });
        queryClient.invalidateQueries({ queryKey: trainingKeys.students() });
    }, [queryClient, studentId]);

    return {
        student: query.data ?? null,
        isLoading: query.isLoading,
        error: query.error,
        refetch: query.refetch,
        invalidateQueries,
    };
}
