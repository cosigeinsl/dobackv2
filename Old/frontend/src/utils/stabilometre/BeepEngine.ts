/**
 * 🔊 BeepEngine - Motor acústico para StabilometreHUD
 * 
 * Genera beeps según patrones DOBACK V2:
 * - NONE: silencio
 * - 1Hz: 1 beep por segundo
 * - 4Hz: 4 beeps por segundo
 * - CONTINUOUS: pitido continuo
 * 
 * Características:
 * - Audio arming: requiere interacción del usuario
 * - Mute por defecto
 * - Instancia única (no recrear en cada render)
 * - Stop inmediato en todas las condiciones de parada
 * 
 * @version 1.0
 * @date 2025-12-15
 */

import { BeepMode } from './domain';
import { logger } from '@/utils/logger';

export class BeepEngine {
    private audioContext: AudioContext | null = null;
    private beepInterval: number | null = null;
    private oscillator: OscillatorNode | null = null;
    private gainNode: GainNode | null = null;
    private isArmed = false;
    private isMuted = true; // Mute por defecto
    private currentBeepMode: BeepMode = 'NONE';
    private currentIsPlaying = false;

    /**
     * Armar audio (requiere interacción del usuario)
     * Debe llamarse cuando el usuario interactúa (play/pause)
     */
    arm(): void {
        if (this.isArmed) return;

        try {
            // Crear AudioContext solo cuando se arma (requiere interacción del usuario)
            const AudioCtx = window.AudioContext || (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
            this.audioContext = new AudioCtx!();
            this.isArmed = true;
        } catch (error) {
            logger.error('Error arming BeepEngine:', error);
        }
    }

    /**
     * Iniciar beep según modo
     */
    start(beepMode: BeepMode, isPlaying: boolean): void {
        this.currentBeepMode = beepMode;
        this.currentIsPlaying = isPlaying;

        // Si no está armado, no hacer nada
        if (!this.isArmed) return;

        // Si está muteado, no hacer nada
        if (this.isMuted) return;

        // Si no está reproduciendo, no hacer nada
        if (!isPlaying) {
            this.stop();
            return;
        }

        // Si no hay beep, no hacer nada
        if (beepMode === 'NONE') {
            this.stop();
            return;
        }

        // Iniciar patrón de beep
        this.startBeepPattern(beepMode);
    }

    /**
     * Actualizar beep (cambiar modo sin reiniciar completamente)
     */
    update(beepMode: BeepMode, isPlaying: boolean): void {
        // Si cambió el modo o el estado de reproducción, reiniciar
        if (beepMode !== this.currentBeepMode || isPlaying !== this.currentIsPlaying) {
            this.stop();
            this.start(beepMode, isPlaying);
        }
    }

    /**
     * Detener beep inmediatamente
     */
    stop(): void {
        // Limpiar intervalo
        if (this.beepInterval !== null) {
            clearInterval(this.beepInterval);
            this.beepInterval = null;
        }

        // Detener oscilador
        if (this.oscillator) {
            try {
                this.oscillator.stop();
            } catch (error) {
                // Ignorar errores si ya está detenido
            }
            this.oscillator = null;
        }

        this.currentBeepMode = 'NONE';
        this.currentIsPlaying = false;
    }

    /**
     * Configurar mute
     */
    setMuted(muted: boolean): void {
        this.isMuted = muted;
        if (muted) {
            this.stop();
        } else if (this.isArmed && this.currentIsPlaying && this.currentBeepMode !== 'NONE') {
            // Si se desmutea y hay condiciones para sonar, reiniciar
            this.start(this.currentBeepMode, this.currentIsPlaying);
        }
    }

    /**
     * Generar beep único
     */
    private generateBeep(): void {
        if (!this.audioContext || this.isMuted || !this.currentIsPlaying) return;

        try {
            // Crear oscilador
            const oscillator = this.audioContext.createOscillator();
            const gainNode = this.audioContext.createGain();

            oscillator.connect(gainNode);
            gainNode.connect(this.audioContext.destination);

            // Configurar frecuencia (440Hz = La)
            oscillator.frequency.value = 440;
            oscillator.type = 'sine';

            // Configurar volumen (fade in/out para evitar clicks)
            gainNode.gain.setValueAtTime(0, this.audioContext.currentTime);
            gainNode.gain.linearRampToValueAtTime(0.1, this.audioContext.currentTime + 0.01);
            gainNode.gain.linearRampToValueAtTime(0, this.audioContext.currentTime + 0.1);

            // Duración del beep (100ms)
            oscillator.start(this.audioContext.currentTime);
            oscillator.stop(this.audioContext.currentTime + 0.1);
        } catch (error) {
            logger.error('Error generando beep:', error);
        }
    }

    /**
     * Iniciar patrón de beep según modo
     */
    private startBeepPattern(beepMode: BeepMode): void {
        if (!this.audioContext || this.isMuted || !this.currentIsPlaying) return;

        this.stop(); // Limpiar cualquier patrón anterior

        if (beepMode === 'NONE') {
            return;
        }

        if (beepMode === 'CONTINUOUS') {
            // Pitido continuo
            try {
                const oscillator = this.audioContext.createOscillator();
                const gainNode = this.audioContext.createGain();

                oscillator.connect(gainNode);
                gainNode.connect(this.audioContext.destination);

                oscillator.frequency.value = 440;
                oscillator.type = 'sine';

                gainNode.gain.setValueAtTime(0, this.audioContext.currentTime);
                gainNode.gain.linearRampToValueAtTime(0.1, this.audioContext.currentTime + 0.01);

                oscillator.start(this.audioContext.currentTime);
                this.oscillator = oscillator;
                this.gainNode = gainNode;
            } catch (error) {
                logger.error('Error iniciando beep continuo:', error);
            }
        } else if (beepMode === '1Hz') {
            // 1 beep por segundo
            this.generateBeep(); // Primer beep inmediato
            this.beepInterval = window.setInterval(() => {
                if (this.currentIsPlaying && !this.isMuted) {
                    this.generateBeep();
                } else {
                    this.stop();
                }
            }, 1000);
        } else if (beepMode === '4Hz') {
            // 4 beeps por segundo (cada 250ms)
            this.generateBeep(); // Primer beep inmediato
            this.beepInterval = window.setInterval(() => {
                if (this.currentIsPlaying && !this.isMuted) {
                    this.generateBeep();
                } else {
                    this.stop();
                }
            }, 250);
        }
    }

    /**
     * Limpiar recursos (llamar en unmount)
     */
    cleanup(): void {
        this.stop();
        if (this.audioContext) {
            this.audioContext.close().catch(() => {
                // Ignorar errores al cerrar
            });
            this.audioContext = null;
        }
        this.isArmed = false;
    }
}

