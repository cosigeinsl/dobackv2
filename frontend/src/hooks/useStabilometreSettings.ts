/**
 * 🎛️ useStabilometreSettings - Hook para gestionar preferencias del StabilometreHUD
 * 
 * Persiste preferencias en localStorage:
 * - enabled: mostrar/ocultar HUD
 * - muted: silenciar audio
 * 
 * @version 1.0
 * @date 2025-12-15
 */

import { useState, useEffect, useCallback } from 'react';
import { logger } from '@/utils/logger';

interface StabilometreSettings {
    enabled: boolean;
    muted: boolean;
}

const STORAGE_KEY = 'stabilometre_settings';
const DEFAULT_SETTINGS: StabilometreSettings = {
    enabled: true,
    muted: true  // Mute por defecto
};

export function useStabilometreSettings() {
    const [settings, setSettings] = useState<StabilometreSettings>(DEFAULT_SETTINGS);

    // Cargar preferencias al montar
    useEffect(() => {
        try {
            const stored = localStorage.getItem(STORAGE_KEY);
            if (stored) {
                const parsed = JSON.parse(stored);
                setSettings({
                    enabled: parsed.enabled !== false, // Default true
                    muted: parsed.muted !== false ? parsed.muted : true // Default true
                });
            }
        } catch (error) {
            logger.error('Error cargando preferencias Stabilometre:', error);
        }
    }, []);

    // Guardar preferencias cuando cambian
    useEffect(() => {
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
        } catch (error) {
            logger.error('Error guardando preferencias Stabilometre:', error);
        }
    }, [settings]);

    const toggleEnabled = useCallback(() => {
        setSettings(prev => ({ ...prev, enabled: !prev.enabled }));
    }, []);

    const toggleMuted = useCallback(() => {
        setSettings(prev => ({ ...prev, muted: !prev.muted }));
    }, []);

    return {
        settings,
        toggleEnabled,
        toggleMuted
    };
}

