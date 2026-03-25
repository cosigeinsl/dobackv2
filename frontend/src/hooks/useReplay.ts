import { useCallback, useEffect, useRef, useState } from 'react';
import { EventDTO, TelemetryPointDTO } from '../types/telemetry';
import { logger } from '../utils/logger';

// Hook para replay de telemetría
export const useReplay = (points: TelemetryPointDTO[]) => {
    const [replayState, setReplayState] = useState({
        isPlaying: false,
        currentIndex: 0,
        speed: 1 as 1 | 5 | 10,
        totalPoints: points.length
    });

    const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
    const speedRef = useRef<1 | 5 | 10>(replayState.speed);

    speedRef.current = replayState.speed;

    useEffect(() => {
        setReplayState((prev) => ({ ...prev, totalPoints: points.length }));
    }, [points.length]);

    const clearTickInterval = useCallback(() => {
        if (intervalRef.current !== null) {
            clearInterval(intervalRef.current);
            intervalRef.current = null;
        }
    }, []);

    useEffect(() => () => {
        clearTickInterval();
    }, [clearTickInterval]);

    const play = useCallback(() => {
        if (points.length < 2) {
            return;
        }
        clearTickInterval();

        setReplayState((prev) => {
            const nextIndex = prev.currentIndex >= points.length - 1 ? 0 : prev.currentIndex;
            return { ...prev, isPlaying: true, currentIndex: nextIndex };
        });

        const tickMs = () => Math.max(50, 1000 / speedRef.current);

        const interval = setInterval(() => {
            setReplayState((prev) => {
                if (prev.currentIndex >= points.length - 1) {
                    clearTickInterval();
                    return { ...prev, isPlaying: false, currentIndex: 0 };
                }
                return { ...prev, currentIndex: prev.currentIndex + 1 };
            });
        }, tickMs());

        intervalRef.current = interval;
    }, [clearTickInterval, points.length]);

    const pause = useCallback(() => {
        clearTickInterval();
        setReplayState((prev) => ({ ...prev, isPlaying: false }));
    }, [clearTickInterval]);

    const stop = useCallback(() => {
        clearTickInterval();
        setReplayState((prev) => ({ ...prev, isPlaying: false, currentIndex: 0 }));
    }, [clearTickInterval]);

    const setSpeed = useCallback((speed: 1 | 5 | 10) => {
        speedRef.current = speed;
        setReplayState((prev) => ({ ...prev, speed }));
    }, []);

    const setCurrentIndex = useCallback((index: number) => {
        const clampedIndex = Math.max(0, Math.min(index, Math.max(0, points.length - 1)));
        setReplayState((prev) => ({ ...prev, currentIndex: clampedIndex }));
    }, [points.length]);

    const currentPoint = points[replayState.currentIndex] || null;

    // Auto-pausa en eventos críticos
    const checkForCriticalEvents = useCallback((events: EventDTO[]) => {
        if (!currentPoint || !replayState.isPlaying) return;

        const criticalEvents = events.filter(event =>
            event.severity === 'HIGH' || event.severity === 'CRITICAL'
        );

        const nearbyCriticalEvent = criticalEvents.find(event => {
            const timeDiff = Math.abs(
                new Date(event.ts).getTime() - new Date(currentPoint.ts).getTime()
            );
            return timeDiff < 30000; // 30 segundos
        });

        if (nearbyCriticalEvent) {
            pause();
            logger.info('Replay pausado por evento crítico', {
                event: nearbyCriticalEvent,
                point: currentPoint
            });
        }
    }, [currentPoint, replayState.isPlaying, pause]);

    return {
        replayState,
        currentPoint,
        play,
        pause,
        stop,
        setSpeed,
        setCurrentIndex,
        checkForCriticalEvents
    };
};
