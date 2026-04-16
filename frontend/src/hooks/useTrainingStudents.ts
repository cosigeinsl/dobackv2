/**
 * Hook para listado de alumnos Training con React Query.
 */
import { useQuery } from '@tanstack/react-query';
import { TRAINING_ENDPOINTS, createTrainingAuthHeaders, trainingFetch } from '../config/api';
import { trainingKeys } from '../constants/queryKeys';

export interface StudentItem {
    id: string;
    identifier: string;
    displayName: string;
    sessionCount: number;
    runningCount?: number;
    completedCount?: number;
    errorCount?: number;
    aptoCount?: number;
    suspensoCount?: number;
    lastActivityAt?: string | null;
}

async function fetchStudents(token: string): Promise<StudentItem[]> {
    const res = await trainingFetch(TRAINING_ENDPOINTS.INSTRUCTOR_STUDENTS, {
        headers: createTrainingAuthHeaders(token),
    });
    if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error((err.error as string) || `Error ${res.status} al cargar alumnos`);
    }
    const data = await res.json();
    return (data.students || []) as StudentItem[];
}

export function useTrainingStudents(token: string | null) {
    return useQuery({
        queryKey: trainingKeys.students(),
        queryFn: () => fetchStudents(token ?? ''),
        enabled: !!token,
        staleTime: 30 * 1000,
    });
}
