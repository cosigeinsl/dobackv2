/**
 * Performance monitoring utilities
 * Measures Core Web Vitals using native Performance API
 */

import { apiService } from '../services/api';
import { logger } from './logger';

/**
 * Medir Core Web Vitals y enviar a backend
 */
export function measureWebVitals() {
    if (typeof window === 'undefined' || !window.performance) {
        logger.warn('Performance API no disponible');
        return;
    }

    // LCP - Largest Contentful Paint
    try {
        const lcpObserver = new PerformanceObserver((list) => {
            const entries = list.getEntries();
            const lastEntry = entries[entries.length - 1] as any;
            if (lastEntry && lastEntry.startTime) {
                sendMetric('lcp', lastEntry.startTime, window.location.pathname);
            }
        });
        lcpObserver.observe({ entryTypes: ['largest-contentful-paint'] });
    } catch (error) {
        logger.warn('Error observando LCP', { error });
    }

    // FID - First Input Delay
    try {
        const fidObserver = new PerformanceObserver((list) => {
            list.getEntries().forEach((entry: any) => {
                if (entry.processingStart && entry.startTime) {
                    const fid = entry.processingStart - entry.startTime;
                    sendMetric('fid', fid, window.location.pathname);
                }
            });
        });
        fidObserver.observe({ entryTypes: ['first-input'] });
    } catch (error) {
        logger.warn('Error observando FID', { error });
    }

    // CLS - Cumulative Layout Shift
    try {
        let clsValue = 0;
        const clsObserver = new PerformanceObserver((list) => {
            list.getEntries().forEach((entry: any) => {
                if (!entry.hadRecentInput && entry.value) {
                    clsValue += entry.value;
                    sendMetric('cls', clsValue, window.location.pathname);
                }
            });
        });
        clsObserver.observe({ entryTypes: ['layout-shift'] });
    } catch (error) {
        logger.warn('Error observando CLS', { error });
    }

    // FCP - First Contentful Paint
    try {
        const fcpObserver = new PerformanceObserver((list) => {
            list.getEntries().forEach((entry: any) => {
                if (entry.name === 'first-contentful-paint' && entry.startTime) {
                    sendMetric('fcp', entry.startTime, window.location.pathname);
                }
            });
        });
        fcpObserver.observe({ entryTypes: ['paint'] });
    } catch (error) {
        logger.warn('Error observando FCP', { error });
    }

    // TTFB - Time to First Byte
    try {
        const navigationEntry = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming;
        if (navigationEntry) {
            const ttfb = navigationEntry.responseStart - navigationEntry.requestStart;
            sendMetric('ttfb', ttfb, window.location.pathname);
        }
    } catch (error) {
        logger.warn('Error midiendo TTFB', { error });
    }
}

/**
 * Envía métrica a backend
 */
async function sendMetric(name: string, value: number, route: string) {
    try {
        await apiService.post('/api/observability/web-vitals', {
            name,
            value,
            route,
            timestamp: new Date().toISOString()
        });
    } catch (error) {
        // No bloquear si falla el envío
        logger.debug('Error enviando Web Vital', { name, value, error });
    }
}

/**
 * Inicializa el monitoreo de performance
 * Debe llamarse al inicio de la aplicación
 */
export function initPerformanceMonitoring() {
    if (typeof window === 'undefined') return;

    // Esperar a que la página esté cargada
    if (document.readyState === 'complete') {
        measureWebVitals();
    } else {
        window.addEventListener('load', () => {
            measureWebVitals();
        });
    }
}
