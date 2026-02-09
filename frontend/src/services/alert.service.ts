import { ApiResponse } from '../types/api';
import { get, post } from './api';

export interface Alert {
    id: string;
    type: string;
    message: string;
    severity: 'critical' | 'high' | 'medium' | 'low';
    timestamp: string;
    status: 'active' | 'pending' | 'acknowledged' | 'resolved';
}

const unwrap = <T>(r: ApiResponse<T>): T => r.data;

export const alertService = {
    getAll: async (): Promise<Alert[]> => {
        const res = await get<ApiResponse<Alert[]>>('/alerts');
        return unwrap(res);
    },

    getById: async (id: string): Promise<Alert> => {
        const res = await get<ApiResponse<Alert>>(`/alerts/${id}`);
        return unwrap(res);
    },

    acknowledge: async (id: string): Promise<void> => {
        await post<ApiResponse<void>>(`/alerts/${id}/acknowledge`, {});
    },

    resolve: async (id: string): Promise<void> => {
        await post<ApiResponse<void>>(`/alerts/${id}/resolve`, {});
    }
}; 