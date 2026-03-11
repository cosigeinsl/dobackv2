export const BOARD_SIZE = 512;
export const TARGET_ZONE_SIZE = 40;
export const PHYSICS_DT = 1 / 60;
export const GRAVITY = 9.81;
export const SPEED_SCALE = 8;
export const MAX_DAMAGE = 100;
export const MAX_STABILITY_SCORE = 100;
export const INITIAL_BUDGET = 325000;
export const STORAGE_KEY = 'training-fire-simulator-progress';

export type VehicleKey = 'rapid-response' | 'heavy-pumper' | 'rescue-command';
export type UpgradeKey = 'stability-kit' | 'performance-tyres' | 'brake-bias' | 'water-baffles';

export interface VehicleSpec {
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

export interface UpgradeSpec {
    id: UpgradeKey;
    name: string;
    description: string;
    cost: number;
    apply: (vehicle: VehicleSpec) => VehicleSpec;
}

export interface Obstacle {
    id: string;
    x: number;
    y: number;
    width: number;
    height: number;
    label: string;
}

export interface HazardZone {
    id: string;
    x: number;
    y: number;
    width: number;
    height: number;
    gripMultiplier: number;
    label: string;
}

export interface SimulationState {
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

export interface MissionEvaluation {
    responseScore: number;
    stabilityScore: number;
    mechanicalScore: number;
    totalScore: number;
    reward: number;
}

export const VEHICLES: VehicleSpec[] = [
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

export const UPGRADES: UpgradeSpec[] = [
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

export const OBSTACLES: Obstacle[] = [
    { id: 'parked-1', x: 96, y: 110, width: 70, height: 34, label: 'Vehículos aparcados' },
    { id: 'median', x: 236, y: 74, width: 26, height: 132, label: 'Mediana rígida' },
    { id: 'building-west', x: 58, y: 262, width: 118, height: 96, label: 'Edificio residencial' },
    { id: 'building-east', x: 344, y: 232, width: 114, height: 110, label: 'Nave industrial' },
];

export const HAZARDS: HazardZone[] = [
    { id: 'oil', x: 196, y: 206, width: 70, height: 38, gripMultiplier: 0.82, label: 'Aceite / baja adherencia' },
    { id: 'water', x: 318, y: 146, width: 84, height: 44, gripMultiplier: 0.88, label: 'Agua en calzada' },
];

export const TARGET_ZONE = {
    x: 430,
    y: 54,
    width: TARGET_ZONE_SIZE,
    height: TARGET_ZONE_SIZE,
};
