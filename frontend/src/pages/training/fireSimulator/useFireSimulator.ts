import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
    VEHICLES,
    UPGRADES,
    OBSTACLES,
    HAZARDS,
    TARGET_ZONE,
    GRAVITY,
    SPEED_SCALE,
    INITIAL_BUDGET,
    MAX_DAMAGE,
} from './constants';
import type { VehicleKey, UpgradeKey, SimulationState, MissionEvaluation } from './constants';
import {
    clamp,
    createInitialState,
    evaluateMission,
    getVehicleRect,
    loadProgress,
    rectanglesOverlap,
    saveProgress,
} from './utils';

export function useFireSimulator() {
    const [ownedVehicles, setOwnedVehicles] = useState<VehicleKey[]>(() => loadProgress()?.ownedVehicles ?? ['rapid-response']);
    const [activeVehicleId, setActiveVehicleId] = useState<VehicleKey>(() => loadProgress()?.activeVehicleId ?? 'rapid-response');
    const [installedUpgrades, setInstalledUpgrades] = useState<Record<VehicleKey, UpgradeKey[]>>(() =>
        loadProgress()?.installedUpgrades ?? {
            'rapid-response': [],
            'heavy-pumper': [],
            'rescue-command': [],
        },
    );
    const [budget, setBudget] = useState(() => loadProgress()?.budget ?? INITIAL_BUDGET);
    const [simulation, setSimulation] = useState<SimulationState>(createInitialState);
    const [missionEvaluation, setMissionEvaluation] = useState<MissionEvaluation | null>(null);
    const [rolloverPeak, setRolloverPeak] = useState(0);
    const keysRef = useRef<Record<string, boolean>>({});

    const activeVehicle = useMemo(() => {
        const baseVehicle = VEHICLES.find((v) => v.id === activeVehicleId) ?? VEHICLES[0];
        const upgrades = installedUpgrades[activeVehicleId] ?? [];
        return upgrades.reduce((vehicle, upgradeId) => {
            const upgrade = UPGRADES.find((item) => item.id === upgradeId);
            return upgrade ? upgrade.apply(vehicle) : vehicle;
        }, baseVehicle);
    }, [activeVehicleId, installedUpgrades]);

    const dynamicMetrics = useMemo(() => {
        const gripModifier = HAZARDS.find((h) => rectanglesOverlap(getVehicleRect(simulation), h))?.gripMultiplier ?? 1;
        const lateralAcceleration = Math.abs(simulation.yawRate * simulation.speed);
        const staticRolloverThresholdG = activeVehicle.trackWidthM / (2 * activeVehicle.cgHeightM);
        const rolloverIndex = lateralAcceleration / (GRAVITY * staticRolloverThresholdG * activeVehicle.grip * gripModifier);
        const brakeInstability = simulation.speed > 0 ? Math.max(0, simulation.missionScore * 0.08) : 0;
        return { gripModifier, lateralAcceleration, staticRolloverThresholdG, rolloverIndex, brakeInstability };
    }, [activeVehicle, simulation]);

    const missionStatus = useMemo(() => {
        if (simulation.rolledOver) return 'Vehículo volcado';
        if (simulation.crashed) return 'Vehículo inmovilizado';
        if (simulation.missionComplete) return 'Incendio alcanzado';
        return 'En ruta al incendio';
    }, [simulation]);

    useEffect(() => {
        saveProgress({ budget, ownedVehicles, installedUpgrades, activeVehicleId });
    }, [budget, ownedVehicles, installedUpgrades, activeVehicleId]);

    const resetMission = useCallback(() => {
        setSimulation(createInitialState());
        setMissionEvaluation(null);
        setRolloverPeak(0);
    }, []);

    const buyVehicle = useCallback(
        (vehicleId: VehicleKey) => {
            const vehicle = VEHICLES.find((item) => item.id === vehicleId);
            if (!vehicle || ownedVehicles.includes(vehicleId) || budget < vehicle.purchaseCost) return;
            setOwnedVehicles((c) => [...c, vehicleId]);
            setBudget((c) => c - vehicle.purchaseCost);
            setActiveVehicleId(vehicleId);
            resetMission();
        },
        [budget, ownedVehicles, resetMission],
    );

    const installUpgrade = useCallback(
        (upgradeId: UpgradeKey) => {
            const upgrade = UPGRADES.find((item) => item.id === upgradeId);
            if (!upgrade || installedUpgrades[activeVehicleId]?.includes(upgradeId) || budget < upgrade.cost) return;
            setInstalledUpgrades((c) => ({
                ...c,
                [activeVehicleId]: [...(c[activeVehicleId] ?? []), upgradeId],
            }));
            setBudget((c) => c - upgrade.cost);
            resetMission();
        },
        [activeVehicleId, budget, installedUpgrades, resetMission],
    );

    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => { keysRef.current[e.key.toLowerCase()] = true; };
        const handleKeyUp = (e: KeyboardEvent) => { keysRef.current[e.key.toLowerCase()] = false; };
        window.addEventListener('keydown', handleKeyDown);
        window.addEventListener('keyup', handleKeyUp);
        return () => {
            window.removeEventListener('keydown', handleKeyDown);
            window.removeEventListener('keyup', handleKeyUp);
        };
    }, []);

    useEffect(() => {
        let frameId = 0;
        let previousTime = performance.now();

        const updateFrame = (time: number) => {
            const deltaSeconds = Math.min((time - previousTime) / 1000, 0.032);
            previousTime = time;

            setSimulation((current) => {
                if (current.crashed || current.rolledOver || current.missionComplete) return current;

                const keys = keysRef.current;
                const accelerating = !!(keys.w || keys.arrowup);
                const braking = !!(keys.s || keys.arrowdown);
                const steerLeft = !!(keys.a || keys.arrowleft);
                const steerRight = !!(keys.d || keys.arrowright);
                const steerInput = (steerRight ? 1 : 0) - (steerLeft ? 1 : 0);
                const steerRecovery = steerInput === 0 ? 2.6 : 0;
                const nextSteer = clamp(
                    current.steer + (steerInput * activeVehicle.steerRate - current.steer * steerRecovery) * deltaSeconds,
                    -1,
                    1,
                );

                const tractionGrip = activeVehicle.grip * dynamicMetrics.gripModifier;
                const acceleration = accelerating ? activeVehicle.accelForce : 0;
                const brakingForce = braking ? activeVehicle.brakeForce : 0;
                const rollingResistance = current.speed * 0.75;
                const speedDelta = (acceleration - brakingForce - rollingResistance) * deltaSeconds;
                const nextSpeed = clamp(current.speed + speedDelta, 0, activeVehicle.maxSpeedMps);

                const turningRadius = activeVehicle.wheelbaseM / Math.max(0.3, Math.abs(nextSteer) * 0.95 + 0.3);
                const yawDirection = nextSteer === 0 ? 0 : Math.sign(nextSteer);
                const yawRate = nextSpeed > 0.2 ? yawDirection * (nextSpeed / turningRadius) : 0;
                const nextAngle = current.angle + yawRate * deltaSeconds;

                const nextX = current.x + Math.cos(nextAngle) * nextSpeed * SPEED_SCALE * deltaSeconds;
                const nextY = current.y + Math.sin(nextAngle) * nextSpeed * SPEED_SCALE * deltaSeconds;
                const nextRect = { x: nextX - 12, y: nextY - 20, width: 24, height: 40 };

                const lateralAcceleration = Math.abs(yawRate * nextSpeed);
                const rolloverIndex =
                    lateralAcceleration / (GRAVITY * (activeVehicle.trackWidthM / (2 * activeVehicle.cgHeightM)) * tractionGrip);
                const brakingStress = braking ? Math.max(0, nextSpeed / activeVehicle.maxSpeedMps) * 0.28 : 0;
                const collision = OBSTACLES.some((obstacle) => rectanglesOverlap(nextRect, obstacle));
                const outOfBounds =
                    nextRect.x < 0 || nextRect.y < 0 || nextRect.x + nextRect.width > 512 || nextRect.y + nextRect.height > 512;
                const hazardGrip = HAZARDS.find((h) => rectanglesOverlap(nextRect, h))?.gripMultiplier ?? 1;
                const hazardPenalty = hazardGrip < 1 && lateralAcceleration > 2.2 ? (1 - hazardGrip) * 0.8 : 0;
                const damageIncrease =
                    Math.max(0, rolloverIndex - 0.68) * 1.5 +
                    brakingStress +
                    hazardPenalty +
                    (collision || outOfBounds ? 24 * (1 - activeVehicle.durability) : 0);
                const nextDamage = clamp(current.damage + damageIncrease, 0, MAX_DAMAGE);
                const nextMissionScore = clamp(
                    current.missionScore + Math.max(0, rolloverIndex - 0.72) * 0.35 + brakingStress * 0.18,
                    0,
                    10,
                );
                const reachedTarget = rectanglesOverlap(nextRect, TARGET_ZONE);
                const rolledOver = rolloverIndex >= 1.02;
                const crashed = collision || outOfBounds || nextDamage >= MAX_DAMAGE;

                setRolloverPeak((peak) => Math.max(peak, rolloverIndex));

                if (reachedTarget) {
                    const completedState: SimulationState = {
                        ...current,
                        x: nextX,
                        y: nextY,
                        angle: nextAngle,
                        speed: nextSpeed * 0.7,
                        steer: nextSteer,
                        yawRate,
                        elapsedSeconds: current.elapsedSeconds + deltaSeconds,
                        distanceTravelled: current.distanceTravelled + nextSpeed * deltaSeconds,
                        damage: nextDamage,
                        missionComplete: true,
                        missionScore: nextMissionScore,
                    };
                    const evaluation = evaluateMission(completedState, Math.max(rolloverPeak, rolloverIndex));
                    setMissionEvaluation(evaluation);
                    setBudget((cb) => cb + evaluation.reward);
                    return completedState;
                }

                return {
                    ...current,
                    x: collision || outOfBounds ? current.x : nextX,
                    y: collision || outOfBounds ? current.y : nextY,
                    angle: collision || outOfBounds ? current.angle : nextAngle,
                    speed: crashed || rolledOver ? 0 : nextSpeed,
                    steer: nextSteer,
                    yawRate,
                    elapsedSeconds: current.elapsedSeconds + deltaSeconds,
                    distanceTravelled: current.distanceTravelled + nextSpeed * deltaSeconds,
                    damage: nextDamage,
                    crashed,
                    rolledOver,
                    missionScore: nextMissionScore,
                };
            });

            frameId = window.requestAnimationFrame(updateFrame);
        };

        frameId = window.requestAnimationFrame(updateFrame);
        return () => window.cancelAnimationFrame(frameId);
    }, [activeVehicle, dynamicMetrics.gripModifier, rolloverPeak]);

    const purchasedUpgrades = installedUpgrades[activeVehicleId] ?? [];
    const rolloverPercentage = clamp(dynamicMetrics.rolloverIndex * 100, 0, 150);
    const stabilityReserve = clamp((1 - dynamicMetrics.rolloverIndex) * 100, 0, 100);

    return {
        ownedVehicles,
        activeVehicleId,
        setActiveVehicleId,
        installedUpgrades,
        budget,
        simulation,
        missionEvaluation,
        activeVehicle,
        dynamicMetrics,
        missionStatus,
        rolloverPercentage,
        stabilityReserve,
        purchasedUpgrades,
        resetMission,
        buyVehicle,
        installUpgrade,
        keysRef,
    };
}
