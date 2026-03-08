import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import Divider from '@mui/material/Divider';
import LinearProgress from '@mui/material/LinearProgress';
import Paper from '@mui/material/Paper';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import WarningAmberIcon from '@mui/icons-material/WarningAmber';
import LocalFireDepartmentIcon from '@mui/icons-material/LocalFireDepartment';
import DirectionsCarFilledIcon from '@mui/icons-material/DirectionsCarFilled';
import BuildCircleIcon from '@mui/icons-material/BuildCircle';
import ShoppingCartIcon from '@mui/icons-material/ShoppingCart';
import MilitaryTechIcon from '@mui/icons-material/MilitaryTech';
import { PageHeader } from './components/PageHeader';
import { designTokens } from './designTokens';

const BOARD_SIZE = 512;
const TARGET_ZONE_SIZE = 40;
const PHYSICS_DT = 1 / 60;
const GRAVITY = 9.81;
const SPEED_SCALE = 8;
const MAX_DAMAGE = 100;
const MAX_STABILITY_SCORE = 100;
const INITIAL_BUDGET = 325000;
const STORAGE_KEY = 'training-fire-simulator-progress';

type VehicleKey = 'rapid-response' | 'heavy-pumper' | 'rescue-command';
type UpgradeKey = 'stability-kit' | 'performance-tyres' | 'brake-bias' | 'water-baffles';

interface VehicleSpec {
    id: VehicleKey;
    name: string;
    className: string;
    purchaseCost: number;
    massKg: number;
    cgHeightM: number;
    trackWidthM: number;
    wheelbaseM: number;
    grip: number;
    accelForce: number;
    brakeForce: number;
    steerRate: number;
    maxSpeedMps: number;
    payloadKg: number;
    waterLitres: number;
    durability: number;
    color: string;
}

interface UpgradeSpec {
    id: UpgradeKey;
    name: string;
    description: string;
    cost: number;
    apply: (vehicle: VehicleSpec) => VehicleSpec;
}

interface Obstacle {
    id: string;
    x: number;
    y: number;
    width: number;
    height: number;
    label: string;
}

interface HazardZone {
    id: string;
    x: number;
    y: number;
    width: number;
    height: number;
    gripMultiplier: number;
    label: string;
}

interface SimulationState {
    x: number;
    y: number;
    angle: number;
    speed: number;
    steer: number;
    yawRate: number;
    distanceTravelled: number;
    elapsedSeconds: number;
    damage: number;
    missionComplete: boolean;
    crashed: boolean;
    rolledOver: boolean;
    missionScore: number;
}

interface MissionEvaluation {
    responseScore: number;
    stabilityScore: number;
    mechanicalScore: number;
    totalScore: number;
    reward: number;
}

const VEHICLES: VehicleSpec[] = [
    {
        id: 'rapid-response',
        name: 'Unidad Rápida 4x4',
        className: 'Respuesta inicial',
        purchaseCost: 0,
        massKg: 3600,
        cgHeightM: 0.96,
        trackWidthM: 1.82,
        wheelbaseM: 3.15,
        grip: 0.98,
        accelForce: 6.2,
        brakeForce: 8.8,
        steerRate: 1.75,
        maxSpeedMps: 24,
        payloadKg: 1200,
        waterLitres: 500,
        durability: 0.82,
        color: '#c62828',
    },
    {
        id: 'heavy-pumper',
        name: 'Autobomba Pesada',
        className: 'Ataque principal',
        purchaseCost: 180000,
        massKg: 11800,
        cgHeightM: 1.42,
        trackWidthM: 2.22,
        wheelbaseM: 4.6,
        grip: 0.92,
        accelForce: 4.2,
        brakeForce: 7.4,
        steerRate: 1.15,
        maxSpeedMps: 19,
        payloadKg: 5200,
        waterLitres: 3500,
        durability: 0.94,
        color: '#b71c1c',
    },
    {
        id: 'rescue-command',
        name: 'Rescate y Mando',
        className: 'Coordinación técnica',
        purchaseCost: 235000,
        massKg: 5400,
        cgHeightM: 1.08,
        trackWidthM: 1.95,
        wheelbaseM: 3.45,
        grip: 1.01,
        accelForce: 5.6,
        brakeForce: 8.4,
        steerRate: 1.55,
        maxSpeedMps: 22,
        payloadKg: 2200,
        waterLitres: 1000,
        durability: 0.88,
        color: '#ad1457',
    },
];

const UPGRADES: UpgradeSpec[] = [
    {
        id: 'stability-kit',
        name: 'Kit de estabilidad',
        description: 'Reduce la altura efectiva del CG y mejora la respuesta lateral.',
        cost: 28000,
        apply: (vehicle) => ({
            ...vehicle,
            cgHeightM: vehicle.cgHeightM * 0.92,
            steerRate: vehicle.steerRate * 1.05,
        }),
    },
    {
        id: 'performance-tyres',
        name: 'Neumáticos de alto agarre',
        description: 'Aumenta el límite de adherencia y la capacidad de paso por curva.',
        cost: 22000,
        apply: (vehicle) => ({
            ...vehicle,
            grip: vehicle.grip * 1.08,
        }),
    },
    {
        id: 'brake-bias',
        name: 'Mejora de frenada',
        description: 'Mejor reparto de frenada y menor degradación por entrada brusca.',
        cost: 18000,
        apply: (vehicle) => ({
            ...vehicle,
            brakeForce: vehicle.brakeForce * 1.07,
            durability: vehicle.durability * 1.03,
        }),
    },
    {
        id: 'water-baffles',
        name: 'Deflectores anti-oleaje',
        description: 'Mitigan el desplazamiento de carga líquida en vehículos con agua.',
        cost: 32000,
        apply: (vehicle) => ({
            ...vehicle,
            cgHeightM: vehicle.cgHeightM * 0.95,
            durability: vehicle.durability * 1.05,
        }),
    },
];

const OBSTACLES: Obstacle[] = [
    { id: 'parked-1', x: 96, y: 110, width: 70, height: 34, label: 'Vehículos aparcados' },
    { id: 'median', x: 236, y: 74, width: 26, height: 132, label: 'Mediana rígida' },
    { id: 'building-west', x: 58, y: 262, width: 118, height: 96, label: 'Edificio residencial' },
    { id: 'building-east', x: 344, y: 232, width: 114, height: 110, label: 'Nave industrial' },
];

const HAZARDS: HazardZone[] = [
    { id: 'oil', x: 196, y: 206, width: 70, height: 38, gripMultiplier: 0.82, label: 'Aceite / baja adherencia' },
    { id: 'water', x: 318, y: 146, width: 84, height: 44, gripMultiplier: 0.88, label: 'Agua en calzada' },
];

const TARGET_ZONE = {
    x: 430,
    y: 54,
    width: TARGET_ZONE_SIZE,
    height: TARGET_ZONE_SIZE,
};

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);

const formatCurrency = (value: number) =>
    new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(value);

const createInitialState = (): SimulationState => ({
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

const rectanglesOverlap = (
    a: { x: number; y: number; width: number; height: number },
    b: { x: number; y: number; width: number; height: number },
) =>
    a.x < b.x + b.width &&
    a.x + a.width > b.x &&
    a.y < b.y + b.height &&
    a.y + a.height > b.y;

const getVehicleRect = (state: SimulationState) => ({
    x: state.x - 12,
    y: state.y - 20,
    width: 24,
    height: 40,
});

const evaluateMission = (state: SimulationState, rolloverPeak: number): MissionEvaluation => {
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

interface SavedProgress {
    budget: number;
    ownedVehicles: VehicleKey[];
    installedUpgrades: Record<VehicleKey, UpgradeKey[]>;
    activeVehicleId?: VehicleKey;
}

const loadProgress = (): SavedProgress | null => {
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

const saveProgress = (data: SavedProgress) => {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch {
        // Ignorar errores de localStorage (privado, cuota, etc.)
    }
};

export const TrainingFireRescueSimulatorPage: React.FC = () => {
    const [ownedVehicles, setOwnedVehicles] = useState<VehicleKey[]>(() => loadProgress()?.ownedVehicles ?? ['rapid-response']);
    const [activeVehicleId, setActiveVehicleId] = useState<VehicleKey>(() => loadProgress()?.activeVehicleId ?? 'rapid-response');
    const [installedUpgrades, setInstalledUpgrades] = useState<Record<VehicleKey, UpgradeKey[]>>(() => loadProgress()?.installedUpgrades ?? {
        'rapid-response': [],
        'heavy-pumper': [],
        'rescue-command': [],
    });
    const [budget, setBudget] = useState(() => loadProgress()?.budget ?? INITIAL_BUDGET);
    const [simulation, setSimulation] = useState<SimulationState>(createInitialState);
    const [missionEvaluation, setMissionEvaluation] = useState<MissionEvaluation | null>(null);
    const [rolloverPeak, setRolloverPeak] = useState(0);
    const keysRef = useRef<Record<string, boolean>>({});

    const activeVehicle = useMemo(() => {
        const baseVehicle = VEHICLES.find((vehicle) => vehicle.id === activeVehicleId) ?? VEHICLES[0];
        const upgrades = installedUpgrades[activeVehicleId] ?? [];
        return upgrades.reduce((vehicle, upgradeId) => {
            const upgrade = UPGRADES.find((item) => item.id === upgradeId);
            return upgrade ? upgrade.apply(vehicle) : vehicle;
        }, baseVehicle);
    }, [activeVehicleId, installedUpgrades]);

    const dynamicMetrics = useMemo(() => {
        const gripModifier = HAZARDS.find((hazard) => rectanglesOverlap(getVehicleRect(simulation), hazard))?.gripMultiplier ?? 1;
        const lateralAcceleration = Math.abs(simulation.yawRate * simulation.speed);
        const staticRolloverThresholdG = activeVehicle.trackWidthM / (2 * activeVehicle.cgHeightM);
        const rolloverIndex = lateralAcceleration / (GRAVITY * staticRolloverThresholdG * activeVehicle.grip * gripModifier);
        const brakeInstability = simulation.speed > 0 ? Math.max(0, simulation.missionScore * 0.08) : 0;

        return {
            gripModifier,
            lateralAcceleration,
            staticRolloverThresholdG,
            rolloverIndex,
            brakeInstability,
        };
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
            if (!vehicle || ownedVehicles.includes(vehicleId) || budget < vehicle.purchaseCost) {
                return;
            }

            setOwnedVehicles((current) => [...current, vehicleId]);
            setBudget((current) => current - vehicle.purchaseCost);
            setActiveVehicleId(vehicleId);
            resetMission();
        },
        [budget, ownedVehicles, resetMission],
    );

    const installUpgrade = useCallback(
        (upgradeId: UpgradeKey) => {
            const upgrade = UPGRADES.find((item) => item.id === upgradeId);
            if (!upgrade) {
                return;
            }

            const alreadyInstalled = installedUpgrades[activeVehicleId]?.includes(upgradeId);
            if (alreadyInstalled || budget < upgrade.cost) {
                return;
            }

            setInstalledUpgrades((current) => ({
                ...current,
                [activeVehicleId]: [...current[activeVehicleId], upgradeId],
            }));
            setBudget((current) => current - upgrade.cost);
            resetMission();
        },
        [activeVehicleId, budget, installedUpgrades, resetMission],
    );

    useEffect(() => {
        const handleKeyDown = (event: KeyboardEvent) => {
            keysRef.current[event.key.toLowerCase()] = true;
        };
        const handleKeyUp = (event: KeyboardEvent) => {
            keysRef.current[event.key.toLowerCase()] = false;
        };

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
                if (current.crashed || current.rolledOver || current.missionComplete) {
                    return current;
                }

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
                const unclampedSpeed = current.speed + speedDelta;
                const nextSpeed = clamp(unclampedSpeed, 0, activeVehicle.maxSpeedMps);

                const turningRadius = activeVehicle.wheelbaseM / Math.max(0.3, Math.abs(nextSteer) * 0.95 + 0.3);
                const yawDirection = nextSteer === 0 ? 0 : Math.sign(nextSteer);
                const yawRate = nextSpeed > 0.2 ? yawDirection * (nextSpeed / turningRadius) : 0;
                const nextAngle = current.angle + yawRate * deltaSeconds;

                const nextX = current.x + Math.cos(nextAngle) * nextSpeed * SPEED_SCALE * deltaSeconds;
                const nextY = current.y + Math.sin(nextAngle) * nextSpeed * SPEED_SCALE * deltaSeconds;
                const nextRect = {
                    x: nextX - 12,
                    y: nextY - 20,
                    width: 24,
                    height: 40,
                };

                const lateralAcceleration = Math.abs(yawRate * nextSpeed);
                const rolloverIndex =
                    lateralAcceleration /
                    (GRAVITY * (activeVehicle.trackWidthM / (2 * activeVehicle.cgHeightM)) * tractionGrip);
                const brakingStress = braking ? Math.max(0, nextSpeed / activeVehicle.maxSpeedMps) * 0.28 : 0;
                const collision = OBSTACLES.some((obstacle) => rectanglesOverlap(nextRect, obstacle));
                const outOfBounds =
                    nextRect.x < 0 ||
                    nextRect.y < 0 ||
                    nextRect.x + nextRect.width > BOARD_SIZE ||
                    nextRect.y + nextRect.height > BOARD_SIZE;
                const hazardGrip = HAZARDS.find((hazard) => rectanglesOverlap(nextRect, hazard))?.gripMultiplier ?? 1;
                const hazardPenalty = hazardGrip < 1 && lateralAcceleration > 2.2 ? (1 - hazardGrip) * 0.8 : 0;
                const damageIncrease =
                    Math.max(0, rolloverIndex - 0.68) * 1.5 +
                    brakingStress +
                    hazardPenalty +
                    (collision || outOfBounds ? 24 * (1 - activeVehicle.durability) : 0);
                const nextDamage = clamp(current.damage + damageIncrease, 0, MAX_DAMAGE);
                const nextMissionScore = clamp(current.missionScore + Math.max(0, rolloverIndex - 0.72) * 0.35 + brakingStress * 0.18, 0, 10);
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
                    setBudget((currentBudget) => currentBudget + evaluation.reward);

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

        return () => {
            window.cancelAnimationFrame(frameId);
        };
    }, [activeVehicle, dynamicMetrics.gripModifier, rolloverPeak]);

    const purchasedUpgrades = installedUpgrades[activeVehicleId] ?? [];
    const rolloverPercentage = clamp(dynamicMetrics.rolloverIndex * 100, 0, 150);
    const stabilityReserve = clamp((1 - dynamicMetrics.rolloverIndex) * 100, 0, 100);

    return (
        <Box sx={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0, overflow: 'hidden' }}>
            <PageHeader title="Simulador táctico de incendio" backTo="/training/instructor/students" />
            <Box sx={{ flex: 1, minHeight: 0, overflow: 'auto', p: 2, bgcolor: designTokens.pageBg }}>
                <Stack spacing={2}>
                    <Paper variant="outlined" sx={{ ...designTokens.paper, p: 2, bgcolor: '#ffffff' }}>
                        <Stack direction={{ xs: 'column', lg: 'row' }} spacing={2} justifyContent="space-between">
                            <Box>
                                <Typography variant="h5" sx={{ fontWeight: 700, color: designTokens.palette.primary.main }}>
                                    Minijuego profesional de intervención y estabilidad
                                </Typography>
                                <Typography variant="body2" sx={{ mt: 0.75, color: 'text.secondary', maxWidth: 920 }}>
                                    Simulación 2D con tablero fijo de 512x512, misión de llegada a incendio, riesgo real de vuelco,
                                    penalización por conducción agresiva y gestión de flota con compras y mejoras.
                                </Typography>
                            </Box>
                            <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
                                <Chip icon={<MilitaryTechIcon />} label={`Presupuesto ${formatCurrency(budget)}`} color="primary" variant="outlined" />
                                <Chip icon={<DirectionsCarFilledIcon />} label={activeVehicle.name} color="secondary" variant="outlined" />
                                <Chip
                                    icon={<WarningAmberIcon />}
                                    label={missionStatus}
                                    color={simulation.rolledOver || simulation.crashed ? 'error' : simulation.missionComplete ? 'success' : 'warning'}
                                    variant="filled"
                                />
                            </Stack>
                        </Stack>
                    </Paper>

                    <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', xl: '320px minmax(512px, 1fr) 360px' }, gap: 2 }}>
                        <Paper variant="outlined" sx={{ ...designTokens.paper, p: 2, bgcolor: '#ffffff' }}>
                            <Typography variant="subtitle1" sx={{ fontWeight: 700, color: designTokens.palette.primary.main }}>
                                Métricas dinámicas
                            </Typography>
                            <Stack spacing={1.5} sx={{ mt: 1.5 }}>
                                <MetricRow label="Velocidad" value={`${simulation.speed.toFixed(1)} m/s`} />
                                <MetricRow label="Aceleración lateral" value={`${dynamicMetrics.lateralAcceleration.toFixed(2)} m/s²`} />
                                <MetricRow label="Índice de vuelco" value={dynamicMetrics.rolloverIndex.toFixed(2)} highlight={dynamicMetrics.rolloverIndex > 0.9} />
                                <MetricRow label="Reserva de estabilidad" value={`${stabilityReserve.toFixed(0)} %`} />
                                <MetricRow label="Distancia recorrida" value={`${simulation.distanceTravelled.toFixed(0)} m`} />
                                <MetricRow label="Tiempo de respuesta" value={`${simulation.elapsedSeconds.toFixed(1)} s`} />
                            </Stack>

                            <Box sx={{ mt: 2 }}>
                                <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block', mb: 0.5 }}>
                                    Riesgo de vuelco
                                </Typography>
                                <LinearProgress
                                    variant="determinate"
                                    value={Math.min(rolloverPercentage, 100)}
                                    color={dynamicMetrics.rolloverIndex >= 1 ? 'error' : dynamicMetrics.rolloverIndex >= 0.8 ? 'warning' : 'success'}
                                    sx={{ height: 10, borderRadius: 0, bgcolor: '#edf2f7' }}
                                />
                            </Box>

                            <Box sx={{ mt: 2 }}>
                                <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block', mb: 0.5 }}>
                                    Integridad mecánica
                                </Typography>
                                <LinearProgress
                                    variant="determinate"
                                    value={clamp(100 - simulation.damage, 0, 100)}
                                    color={simulation.damage > 60 ? 'error' : simulation.damage > 30 ? 'warning' : 'success'}
                                    sx={{ height: 10, borderRadius: 0, bgcolor: '#edf2f7' }}
                                />
                            </Box>

                            <Divider sx={{ my: 2 }} />

                            <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                                Modelo físico aplicado
                            </Typography>
                            <Typography variant="body2" sx={{ mt: 1, color: 'text.secondary' }}>
                                El índice de vuelco se basa en aceleración lateral, altura del centro de gravedad, ancho de vías y agarre efectivo.
                                La misión penaliza curva rápida, frenada tardía, pérdida de adherencia y colisión.
                            </Typography>

                            <Stack spacing={1} sx={{ mt: 2 }}>
                                <Button variant="contained" onClick={resetMission} sx={designTokens.btnPrimary} aria-label="Reiniciar misión">
                                    Reiniciar misión
                                </Button>
                                <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                                    Controles: WASD o flechas. Frena antes de entrar a curva y evita zonas de baja adherencia.
                                </Typography>
                                <Stack direction="row" spacing={1} sx={{ mt: 1 }} flexWrap="wrap" useFlexGap>
                                    <Button
                                        variant="outlined"
                                        size="small"
                                        onPointerDown={(e) => { e.preventDefault(); keysRef.current.w = true; }}
                                        onPointerUp={() => { keysRef.current.w = false; }}
                                        onPointerLeave={() => { keysRef.current.w = false; }}
                                        aria-label="Acelerar"
                                    >
                                        ↑ Acel
                                    </Button>
                                    <Button
                                        variant="outlined"
                                        size="small"
                                        onPointerDown={(e) => { e.preventDefault(); keysRef.current.s = true; }}
                                        onPointerUp={() => { keysRef.current.s = false; }}
                                        onPointerLeave={() => { keysRef.current.s = false; }}
                                        aria-label="Frenar"
                                    >
                                        ↓ Freno
                                    </Button>
                                    <Button
                                        variant="outlined"
                                        size="small"
                                        onPointerDown={(e) => { e.preventDefault(); keysRef.current.a = true; }}
                                        onPointerUp={() => { keysRef.current.a = false; }}
                                        onPointerLeave={() => { keysRef.current.a = false; }}
                                        aria-label="Girar izquierda"
                                    >
                                        ← Izq
                                    </Button>
                                    <Button
                                        variant="outlined"
                                        size="small"
                                        onPointerDown={(e) => { e.preventDefault(); keysRef.current.d = true; }}
                                        onPointerUp={() => { keysRef.current.d = false; }}
                                        onPointerLeave={() => { keysRef.current.d = false; }}
                                        aria-label="Girar derecha"
                                    >
                                        Der →
                                    </Button>
                                </Stack>
                            </Stack>

                            {missionEvaluation && (
                                <Paper variant="outlined" sx={{ mt: 2, p: 1.5, borderRadius: 0, borderColor: 'rgba(22,163,74,0.35)', bgcolor: '#f6fffb' }}>
                                    <Typography variant="subtitle2" sx={{ fontWeight: 700, color: designTokens.palette.success }}>
                                        Evaluación de intervención
                                    </Typography>
                                    <Stack spacing={0.75} sx={{ mt: 1 }}>
                                        <MetricRow label="Respuesta" value={`${missionEvaluation.responseScore} / 100`} />
                                        <MetricRow label="Estabilidad" value={`${missionEvaluation.stabilityScore} / 100`} />
                                        <MetricRow label="Mecánica" value={`${missionEvaluation.mechanicalScore} / 100`} />
                                        <MetricRow label="Resultado total" value={`${missionEvaluation.totalScore} / 100`} highlight />
                                        <MetricRow label="Recompensa" value={formatCurrency(missionEvaluation.reward)} />
                                    </Stack>
                                </Paper>
                            )}
                        </Paper>

                        <Paper variant="outlined" sx={{ ...designTokens.paper, p: 2, bgcolor: '#ffffff', overflow: 'auto' }}>
                            <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1.5 }}>
                                <Typography variant="subtitle1" sx={{ fontWeight: 700, color: designTokens.palette.primary.main }}>
                                    Teatro de operaciones
                                </Typography>
                                <Chip
                                    icon={<LocalFireDepartmentIcon />}
                                    label="Objetivo: llegar al incendio sin volcar"
                                    color="error"
                                    variant="outlined"
                                />
                            </Stack>

                            <Box
                                sx={{
                                    position: 'relative',
                                    width: BOARD_SIZE,
                                    height: BOARD_SIZE,
                                    maxWidth: '100%',
                                    mx: 'auto',
                                    border: '1px solid rgba(0,0,0,0.12)',
                                    background:
                                        'linear-gradient(90deg, rgba(224,231,255,0.18) 0 96px, rgba(255,255,255,0.98) 96px 160px, rgba(224,231,255,0.18) 160px 512px), linear-gradient(180deg, rgba(255,255,255,0.98) 0 110px, rgba(224,231,255,0.18) 110px 220px, rgba(255,255,255,0.98) 220px 512px)',
                                    overflow: 'hidden',
                                }}
                                role="application"
                                aria-label="Teatro de operaciones del simulador de incendio"
                            >
                                <RoadOverlay />

                                {OBSTACLES.map((obstacle) => (
                                    <Box
                                        key={obstacle.id}
                                        sx={{
                                            position: 'absolute',
                                            left: obstacle.x,
                                            top: obstacle.y,
                                            width: obstacle.width,
                                            height: obstacle.height,
                                            bgcolor: '#607d8b',
                                            border: '1px solid rgba(0,0,0,0.2)',
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'center',
                                            color: '#ffffff',
                                            fontSize: '0.65rem',
                                            textAlign: 'center',
                                            px: 0.5,
                                        }}
                                    >
                                        {obstacle.label}
                                    </Box>
                                ))}

                                {HAZARDS.map((hazard) => (
                                    <Box
                                        key={hazard.id}
                                        sx={{
                                            position: 'absolute',
                                            left: hazard.x,
                                            top: hazard.y,
                                            width: hazard.width,
                                            height: hazard.height,
                                            border: '1px dashed rgba(217,119,6,0.7)',
                                            bgcolor: 'rgba(245,158,11,0.18)',
                                            color: '#92400e',
                                            fontSize: '0.65rem',
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'center',
                                            textAlign: 'center',
                                            px: 0.5,
                                        }}
                                    >
                                        {hazard.label}
                                    </Box>
                                ))}

                                <Box
                                    sx={{
                                        position: 'absolute',
                                        left: TARGET_ZONE.x,
                                        top: TARGET_ZONE.y,
                                        width: TARGET_ZONE.width,
                                        height: TARGET_ZONE.height,
                                        border: '2px solid rgba(220,38,38,0.8)',
                                        bgcolor: 'rgba(220,38,38,0.18)',
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        boxShadow: '0 0 18px rgba(220,38,38,0.28)',
                                    }}
                                >
                                    <LocalFireDepartmentIcon sx={{ color: '#b91c1c' }} />
                                </Box>

                                <Box
                                    sx={{
                                        position: 'absolute',
                                        left: simulation.x - 12,
                                        top: simulation.y - 20,
                                        width: 24,
                                        height: 40,
                                        bgcolor: activeVehicle.color,
                                        border: '2px solid rgba(255,255,255,0.82)',
                                        transform: `rotate(${simulation.angle}rad)`,
                                        transformOrigin: 'center center',
                                        boxShadow: '0 8px 18px rgba(0,0,0,0.24)',
                                        transition: `box-shadow ${PHYSICS_DT}s linear`,
                                        '&::before': {
                                            content: '""',
                                            position: 'absolute',
                                            left: 6,
                                            top: 4,
                                            width: 12,
                                            height: 8,
                                            bgcolor: 'rgba(255,255,255,0.95)',
                                        },
                                    }}
                                />
                            </Box>

                            <Typography variant="caption" sx={{ mt: 1.5, display: 'block', color: 'text.secondary' }}>
                                El recorrido combina giro a alta carga, obstáculos duros y zonas de adherencia degradada para simular transferencia de masas y riesgo de vuelco.
                            </Typography>
                        </Paper>

                        <Paper variant="outlined" sx={{ ...designTokens.paper, p: 2, bgcolor: '#ffffff' }}>
                            <Typography variant="subtitle1" sx={{ fontWeight: 700, color: designTokens.palette.primary.main }}>
                                Flota y mejoras
                            </Typography>

                            <Stack spacing={1.5} sx={{ mt: 1.5 }}>
                                {VEHICLES.map((vehicle) => {
                                    const isOwned = ownedVehicles.includes(vehicle.id);
                                    const isActive = vehicle.id === activeVehicleId;

                                    return (
                                        <Paper
                                            key={vehicle.id}
                                            variant="outlined"
                                            sx={{
                                                p: 1.5,
                                                borderRadius: 0,
                                                borderColor: isActive ? 'rgba(13,71,161,0.35)' : 'rgba(0,0,0,0.08)',
                                                bgcolor: isActive ? 'rgba(13,71,161,0.04)' : '#ffffff',
                                            }}
                                        >
                                            <Stack direction="row" justifyContent="space-between" alignItems="flex-start" spacing={1}>
                                                <Box>
                                                    <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                                                        {vehicle.name}
                                                    </Typography>
                                                    <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                                                        {vehicle.className}
                                                    </Typography>
                                                </Box>
                                                <Chip label={isOwned ? 'Disponible' : formatCurrency(vehicle.purchaseCost)} size="small" color={isOwned ? 'success' : 'default'} />
                                            </Stack>

                                            <Stack spacing={0.5} sx={{ mt: 1 }}>
                                                <MetricRow label="CG" value={`${vehicle.cgHeightM.toFixed(2)} m`} />
                                                <MetricRow label="Vía" value={`${vehicle.trackWidthM.toFixed(2)} m`} />
                                                <MetricRow label="Agarre" value={vehicle.grip.toFixed(2)} />
                                                <MetricRow label="Agua" value={`${vehicle.waterLitres.toLocaleString('es-ES')} L`} />
                                            </Stack>

                                            <Stack direction="row" spacing={1} sx={{ mt: 1.5 }}>
                                                {isOwned ? (
                                                    <Button
                                                        variant={isActive ? 'contained' : 'outlined'}
                                                        fullWidth
                                                        onClick={() => {
                                                            setActiveVehicleId(vehicle.id);
                                                            resetMission();
                                                        }}
                                                        sx={isActive ? designTokens.btnPrimary : undefined}
                                                    >
                                                        {isActive ? 'Activo' : 'Seleccionar'}
                                                    </Button>
                                                ) : (
                                                    <Button
                                                        variant="contained"
                                                        fullWidth
                                                        startIcon={<ShoppingCartIcon />}
                                                        disabled={budget < vehicle.purchaseCost}
                                                        onClick={() => buyVehicle(vehicle.id)}
                                                        sx={designTokens.btnPrimary}
                                                    >
                                                        Comprar
                                                    </Button>
                                                )}
                                            </Stack>
                                        </Paper>
                                    );
                                })}
                            </Stack>

                            <Divider sx={{ my: 2 }} />

                            <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                                Mejoras del vehículo activo
                            </Typography>
                            <Stack spacing={1.25} sx={{ mt: 1.25 }}>
                                {UPGRADES.map((upgrade) => {
                                    const isInstalled = purchasedUpgrades.includes(upgrade.id);
                                    return (
                                        <Paper key={upgrade.id} variant="outlined" sx={{ p: 1.25, borderRadius: 0, bgcolor: isInstalled ? 'rgba(22,163,74,0.06)' : '#ffffff' }}>
                                            <Stack direction="row" justifyContent="space-between" spacing={1}>
                                                <Box>
                                                    <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                                                        {upgrade.name}
                                                    </Typography>
                                                    <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block', mt: 0.25 }}>
                                                        {upgrade.description}
                                                    </Typography>
                                                </Box>
                                                <Chip icon={<BuildCircleIcon />} label={formatCurrency(upgrade.cost)} size="small" />
                                            </Stack>
                                            <Button
                                                variant={isInstalled ? 'outlined' : 'contained'}
                                                disabled={isInstalled || budget < upgrade.cost}
                                                onClick={() => installUpgrade(upgrade.id)}
                                                sx={{ mt: 1, ...(isInstalled ? {} : designTokens.btnPrimary) }}
                                                fullWidth
                                            >
                                                {isInstalled ? 'Instalada' : 'Instalar'}
                                            </Button>
                                        </Paper>
                                    );
                                })}
                            </Stack>
                        </Paper>
                    </Box>
                </Stack>
            </Box>
        </Box>
    );
};

const MetricRow: React.FC<{ label: string; value: string; highlight?: boolean }> = ({ label, value, highlight = false }) => (
    <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 2 }}>
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            {label}
        </Typography>
        <Typography variant="body2" sx={{ fontWeight: highlight ? 700 : 600, color: highlight ? designTokens.palette.primary.main : 'text.primary' }}>
            {value}
        </Typography>
    </Box>
);

const RoadOverlay: React.FC = () => (
    <>
        <Box sx={{ position: 'absolute', left: 92, top: 0, width: 74, height: BOARD_SIZE, bgcolor: 'rgba(51,65,85,0.88)' }} />
        <Box sx={{ position: 'absolute', left: 0, top: 182, width: BOARD_SIZE, height: 70, bgcolor: 'rgba(51,65,85,0.88)' }} />
        <Box sx={{ position: 'absolute', left: 164, top: 182, width: 170, height: 70, bgcolor: 'rgba(51,65,85,0.88)', transform: 'rotate(-18deg)', transformOrigin: 'left center' }} />
        <Box sx={{ position: 'absolute', left: 124, top: 0, width: 4, height: BOARD_SIZE, bgcolor: 'rgba(255,255,255,0.92)' }} />
        <Box sx={{ position: 'absolute', left: 0, top: 214, width: BOARD_SIZE, height: 4, bgcolor: 'rgba(255,255,255,0.92)' }} />
    </>
);

export default TrainingFireRescueSimulatorPage;
