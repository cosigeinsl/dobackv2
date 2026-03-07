/**
 * M5-2: Hook para centro de notificaciones — lista y marcar leído.
 */

import { useCallback, useEffect, useState } from 'react';
import { apiService } from '../services/api';
import { logger } from '../utils/logger';

export interface AppNotification {
    id: string;
    userId: string;
    type: string;
    channel: string;
    message: string;
    status: string;
    sentAt: string | null;
    receivedAt: string | null;
    createdAt: string;
    updatedAt: string;
}

export function useNotifications(enabled = true) {
    const [list, setList] = useState<AppNotification[]>([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const fetchList = useCallback(async () => {
        if (!enabled) return;
        setLoading(true);
        setError(null);
        try {
            const res = await apiService.get<AppNotification[] | { data?: AppNotification[] }>('/api/notifications');
            const data = Array.isArray(res) ? res : (res as { data?: AppNotification[] })?.data;
            setList(Array.isArray(data) ? data : []);
        } catch (e) {
            const msg = e && typeof e === 'object' && 'message' in e ? String((e as { message?: unknown }).message) : 'Error cargando notificaciones';
            logger.warn('useNotifications fetch', { error: msg });
            setError(msg);
            setList([]);
        } finally {
            setLoading(false);
        }
    }, [enabled]);

    useEffect(() => {
        fetchList();
    }, [fetchList]);

    const markAsRead = useCallback(async (id: string) => {
        try {
            await apiService.patch(`/api/notifications/${id}/read`, {});
            setList(prev => prev.map(n => n.id === id ? { ...n, status: 'READ', receivedAt: new Date().toISOString() } : n));
        } catch (e) {
            logger.warn('useNotifications markAsRead', { id, error: e });
        }
    }, []);

    const markAllAsRead = useCallback(async () => {
        try {
            await apiService.patch('/api/notifications/read-all', {});
            setList(prev => prev.map(n => ({ ...n, status: 'READ' as const, receivedAt: new Date().toISOString() })));
        } catch (e) {
            logger.warn('useNotifications markAllAsRead', { error: e });
        }
    }, []);

    const unreadCount = list.filter(n => n.status !== 'READ').length;

    return { list, loading, error, unreadCount, markAsRead, markAllAsRead, refetch: fetchList };
}
