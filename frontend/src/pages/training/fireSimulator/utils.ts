import type { SimulationState, MissionEvaluation, VehicleKey, UpgradeKey } from './constants';
import { MAX_DAMAGE, MAX_STABILITY_SCORE, STORAGE_KEY } from './constants';

export const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);

export const formatCurrency = (value: number) =>
    new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(value);

export const createInitialState = (): SimulationState => ({
    x: 80,
    y: 432,
    angle: -Math.PI / 2,
    speed: 0,
    steer: 0,
    yawRate: 0,
    distanceTravelled: 0,
    elapsedSeconds: 0,
    damage: 0,
    missionComplete: false,
    crashed: false,
    rolledOver: false,
    missionScore: 0,
});

export const rectanglesOverlap = (
    a: { x: number; y: number; width: number; height: number },
    b: { x: number; y: number; width: number; height: number },
) =>
    a.x < b.x + b.width &&
    a.x + a.width > b.x &&
    a.y < b.y + b.height &&
    a.y + a.height > b.y;

export const getVehicleRect = (state: SimulationState) => ({
    x: state.x - 12,
    y: state.y - 20,
    width: 24,
    height: 40,
});

export const evaluateMission = (state: SimulationState, rolloverPeak: number): MissionEvaluation => {
    const responseScore = clamp(100 - state.elapsedSeconds * 1.15, 20, 100);
    const stabilityScore = clamp(MAX_STABILITY_SCORE - rolloverPeak * 52 - state.missionScore * 18, 0, 100);
    const mechanicalScore = clamp(MAX_DAMAGE - state.damage, 0, 100);
    const totalScore = Math.round(responseScore * 0.35 + stabilityScore * 0.45 + mechanicalScore * 0.2);
    const reward = Math.round(14000 + totalScore * 420 - state.damage * 65);

    return {
        responseScore: Math.round(responseScore),
        stabilityScore: Math.round(stabilityScore),
        mechanicalScore: Math.round(mechanicalScore),
        totalScore,
        reward: Math.max(reward, 5000),
    };
};

export interface SavedProgress {
    budget: number;
    ownedVehicles: VehicleKey[];
    installedUpgrades: Record<VehicleKey, UpgradeKey[]>;
    activeVehicleId?: VehicleKey;
}

export const loadProgress = (): SavedProgress | null => {
    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw) as unknown;
        if (!parsed || typeof parsed !== 'object') return null;
        const p = parsed as Record<string, unknown>;
        if (typeof p.budget !== 'number' || !Array.isArray(p.ownedVehicles) || typeof p.installedUpgrades !== 'object') return null;
        const validVehicles: VehicleKey[] = ['rapid-response', 'heavy-pumper', 'rescue-command'];
        const ownedVehicles = (p.ownedVehicles as unknown[]).filter((v): v is VehicleKey => validVehicles.includes(v as VehicleKey));
        if (ownedVehicles.length === 0) ownedVehicles.push('rapid-response');
        const av = p.activeVehicleId as VehicleKey | undefined;
        const activeVehicleId = av && validVehicles.includes(av) && ownedVehicles.includes(av) ? av : ownedVehicles[0];
        return { budget: p.budget, ownedVehicles, installedUpgrades: (p.installedUpgrades as Record<string, unknown>) as Record<VehicleKey, UpgradeKey[]>, activeVehicleId };
    } catch {
        return null;
    }
};

export const saveProgress = (data: SavedProgress) => {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch {
        // Ignorar errores de localStorage (privado, cuota, etc.)
    }
};
