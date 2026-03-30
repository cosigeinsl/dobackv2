import { useCallback, useEffect, useRef } from 'react';
import { COMMAND_CENTER_ENDPOINTS } from '../config/api';
import { useCommandCenterStore } from '../store/commandCenterStore';
import type { CCWebSocketMessage, VehiclePosition } from '../types/commandCenter';
import { logger } from '../utils/logger';

const AUTH_TOKEN_KEY = 'auth_token';
const MAX_RETRIES = 3;
const HEARTBEAT_INTERVAL_MS = 25_000;

/**
 * Manages the WebSocket connection to the Command Center backend.
 * Auto-reconnects with exponential backoff (max 3 retries).
 * Sends PING every 25 s to keep the connection alive.
 */
export function useCommandCenterWS(): void {
    const wsRef = useRef<WebSocket | null>(null);
    const retriesRef = useRef(0);
    const heartbeatRef = useRef<ReturnType<typeof setInterval> | null>(null);
    const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const mountedRef = useRef(true);

    const { setConnected, updatePosition, updatePositionBatch } = useCommandCenterStore.getState();

    const clearTimers = useCallback(() => {
        if (heartbeatRef.current) {
            clearInterval(heartbeatRef.current);
            heartbeatRef.current = null;
        }
        if (reconnectTimerRef.current) {
            clearTimeout(reconnectTimerRef.current);
            reconnectTimerRef.current = null;
        }
    }, []);

    const send = useCallback((msg: CCWebSocketMessage) => {
        if (wsRef.current?.readyState === WebSocket.OPEN) {
            wsRef.current.send(JSON.stringify(msg));
        }
    }, []);

    const startHeartbeat = useCallback(() => {
        if (heartbeatRef.current) clearInterval(heartbeatRef.current);
        heartbeatRef.current = setInterval(() => {
            send({ type: 'PING', timestamp: Date.now() });
        }, HEARTBEAT_INTERVAL_MS);
    }, [send]);

    const connect = useCallback(() => {
        if (!mountedRef.current) return;

        const token = localStorage.getItem(AUTH_TOKEN_KEY);
        if (!token) {
            logger.warn('[CommandCenterWS] No auth token — skipping connection');
            return;
        }

        // Close any existing connection
        if (wsRef.current) {
            wsRef.current.onclose = null;
            wsRef.current.close();
        }

        const url = `${COMMAND_CENTER_ENDPOINTS.WS}?token=${encodeURIComponent(token)}`;
        const ws = new WebSocket(url);
        wsRef.current = ws;

        ws.onopen = () => {
            if (!mountedRef.current) return;
            logger.info('[CommandCenterWS] Connected');
            retriesRef.current = 0;
            useCommandCenterStore.getState().setConnected(true);

            // Subscribe to fleet positions
            send({ type: 'SUBSCRIBE', channel: 'fleet:positions', timestamp: Date.now() });
            send({ type: 'SUBSCRIBE', channel: 'fleet:alerts', timestamp: Date.now() });

            startHeartbeat();
        };

        ws.onmessage = (event: MessageEvent) => {
            if (!mountedRef.current) return;
            try {
                const msg = JSON.parse(event.data as string) as CCWebSocketMessage;
                const store = useCommandCenterStore.getState();

                switch (msg.type) {
                    case 'POSITION_UPDATE':
                        store.updatePosition(msg.data as VehiclePosition);
                        break;
                    case 'POSITION_BATCH':
                        store.updatePositionBatch(msg.data as VehiclePosition[]);
                        break;
                    case 'PONG':
                        // heartbeat ack — no action needed
                        break;
                    case 'CONNECTION_ESTABLISHED':
                        logger.info('[CommandCenterWS] Server acknowledged connection');
                        break;
                    case 'ERROR':
                        logger.error('[CommandCenterWS] Server error', msg.data);
                        break;
                    default:
                        break;
                }
            } catch (err) {
                logger.error('[CommandCenterWS] Failed to parse message', { error: err });
            }
        };

        ws.onclose = () => {
            if (!mountedRef.current) return;
            logger.warn('[CommandCenterWS] Disconnected');
            useCommandCenterStore.getState().setConnected(false);
            clearTimers();

            if (retriesRef.current < MAX_RETRIES) {
                const delay = Math.min(1000 * 2 ** retriesRef.current, 16_000);
                retriesRef.current += 1;
                logger.info(`[CommandCenterWS] Reconnecting in ${delay}ms (attempt ${retriesRef.current}/${MAX_RETRIES})`);
                reconnectTimerRef.current = setTimeout(connect, delay);
            } else {
                logger.error('[CommandCenterWS] Max retries reached — giving up');
            }
        };

        ws.onerror = (err) => {
            logger.error('[CommandCenterWS] Error', { error: err });
        };
    }, [clearTimers, send, startHeartbeat, setConnected, updatePosition, updatePositionBatch]);

    useEffect(() => {
        mountedRef.current = true;
        connect();

        return () => {
            mountedRef.current = false;
            clearTimers();
            if (wsRef.current) {
                wsRef.current.onclose = null;
                wsRef.current.close();
                wsRef.current = null;
            }
            useCommandCenterStore.getState().setConnected(false);
            useCommandCenterStore.getState().clearPositions();
        };
    }, [connect, clearTimers]);
}
