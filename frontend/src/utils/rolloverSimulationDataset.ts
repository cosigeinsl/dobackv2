/**
 * Dataset físico realista 10 Hz para simulación de estabilidad y vuelco
 * Doback - Camión de bomberos en glorieta (R=25m)
 *
 * Modelo: ecuaciones dinámicas de balanceo, LTR, transferencia de carga
 * Autor: Tato – Desarrollo / Sistemas
 */

const G = 9.81;
const SAMPLE_RATE = 10;
const DURATION_S = 20;
const TOTAL_POINTS = SAMPLE_RATE * DURATION_S;

const VEHICLE = {
    mass: 15000,
    cgHeight: 1.6,
    trackWidth: 2.5,
    wheelbase: 4.2,
    curveRadius: 25,
    Ixx: 12000,
    kSusp: 180000,
    cSusp: 12000,
};

function lerp(a: number, b: number, t: number): number {
    return a + (b - a) * t;
}

function smoothstep(t: number): number {
    const x = Math.max(0, Math.min(1, t));
    return x * x * (3 - 2 * x);
}

function _easeInOutCubic(t: number): number {
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

export interface RolloverDataPoint {
    t: number;
    speedKmh: number;
    speed: number;
    ay: number;
    ayG: number;
    roll: number;
    rollRate: number;
    ltr: number;
    fzLeft: number;
    fzRight: number;
    yawRate: number;
    pathAngle: number;
    pathX: number;
    pathY: number;
    status: 'stable' | 'warning' | 'critical' | 'rollover';
}

/**
 * LTR = (2·h·a_y)/(T·g) + sin(φ)
 * Fz_left = 0.5·mg·(1 - LTR), Fz_right = 0.5·mg·(1 + LTR)
 * LTR→1 = rueda interior (izq en giro) pierde contacto
 */
function computeLTR(ay: number, roll: number): { ltr: number; fzLeft: number; fzRight: number } {
    const mg = VEHICLE.mass * G;
    const rollRad = (roll * Math.PI) / 180;
    const ltr = Math.max(-1, Math.min(1,
        (2 * VEHICLE.cgHeight * ay) / (VEHICLE.trackWidth * G) + Math.sin(rollRad)
    ));
    const fzLeft = Math.max(0, (mg / 2) * (1 - ltr));
    const fzRight = Math.max(0, (mg / 2) * (1 + ltr));
    return { ltr, fzLeft, fzRight };
}

export function generateStableDataset(): RolloverDataPoint[] {
    const data: RolloverDataPoint[] = [];
    const vTarget = 40 / 3.6;
    let prevRoll = 0;

    for (let i = 0; i < TOTAL_POINTS; i++) {
        const t = i / SAMPLE_RATE;
        const _phase = t / DURATION_S;

        let speed: number;
        let ay: number;
        let roll: number;
        let rollRate: number;
        let pathAngle: number;
        let pathX: number;
        let pathY: number;

        if (t < 4) {
            const p = smoothstep(t / 4);
            speed = lerp(0, vTarget, p);
            ay = 0;
            roll = 0;
            rollRate = 0;
            pathAngle = 270;
            pathX = 0;
            pathY = -80 - (1 - p) * 60;
        } else if (t < 8) {
            const p = smoothstep((t - 4) / 4);
            speed = vTarget;
            const ayTarget = 0.5 * G;
            ay = lerp(0, ayTarget, p);
            roll = lerp(0, 6, p) + 0.15 * Math.sin(t * 2.1);
            rollRate = (roll - prevRoll) * SAMPLE_RATE;
            pathAngle = 270 - p * 90;
            const rad = (pathAngle * Math.PI) / 180;
            pathX = VEHICLE.curveRadius * Math.cos(rad);
            pathY = VEHICLE.curveRadius * Math.sin(rad) - 80 + p * 40;
        } else {
            speed = vTarget;
            ay = 0.5 * G + 0.02 * Math.sin(t * 1.2);
            roll = 6 + 0.4 * Math.sin(t * 0.8);
            rollRate = (roll - prevRoll) * SAMPLE_RATE;
            pathAngle = 180 - ((t - 8) / 12) * 360;
            const rad = (pathAngle * Math.PI) / 180;
            pathX = VEHICLE.curveRadius * Math.cos(rad);
            pathY = VEHICLE.curveRadius * Math.sin(rad);
        }

        prevRoll = roll;
        const ayG = ay / G;
        const { ltr, fzLeft, fzRight } = computeLTR(ay, roll);
        const status: RolloverDataPoint['status'] =
            ltr >= 0.9 ? 'critical' : ltr >= 0.6 ? 'warning' : 'stable';

        data.push({
            t,
            speedKmh: speed * 3.6,
            speed,
            ay,
            ayG,
            roll,
            rollRate,
            ltr,
            fzLeft,
            fzRight,
            yawRate: speed / VEHICLE.curveRadius,
            pathAngle,
            pathX,
            pathY,
            status,
        });
    }

    return data;
}

export function generateCriticalDataset(): RolloverDataPoint[] {
    const data: RolloverDataPoint[] = [];
    const vTarget = 60 / 3.6;
    let prevRoll = 0;

    for (let i = 0; i < TOTAL_POINTS; i++) {
        const t = i / SAMPLE_RATE;

        let speed: number;
        let ay: number;
        let roll: number;
        let rollRate: number;
        let pathAngle: number;
        let pathX: number;
        let pathY: number;

        if (t < 4) {
            const p = smoothstep(t / 4);
            speed = lerp(0, vTarget, p);
            ay = 0;
            roll = 0;
            rollRate = 0;
            pathAngle = 270;
            pathX = 0;
            pathY = -80 - (1 - p) * 60;
        } else if (t < 8) {
            const p = smoothstep((t - 4) / 4);
            speed = vTarget;
            ay = lerp(0, 0.42 * G, p);
            roll = lerp(0, 6, p);
            rollRate = (roll - prevRoll) * SAMPLE_RATE;
            pathAngle = 270 - p * 90;
            const rad = (pathAngle * Math.PI) / 180;
            pathX = VEHICLE.curveRadius * Math.cos(rad);
            pathY = VEHICLE.curveRadius * Math.sin(rad) - 80 + p * 40;
        } else if (t < 11) {
            const p = smoothstep((t - 8) / 3);
            speed = vTarget;
            ay = lerp(0.42 * G, 1.13 * G, p);
            roll = lerp(6, 14, p);
            rollRate = (roll - prevRoll) * SAMPLE_RATE;
            pathAngle = 180 - p * 55;
            const rad = (pathAngle * Math.PI) / 180;
            pathX = VEHICLE.curveRadius * Math.cos(rad);
            pathY = VEHICLE.curveRadius * Math.sin(rad);
        } else if (t < 13) {
            const p = smoothstep((t - 11) / 2);
            speed = vTarget * 0.92;
            ay = 1.0 * G;
            roll = lerp(14, 28, p);
            rollRate = (roll - prevRoll) * SAMPLE_RATE;
            pathAngle = 125 - p * 25;
            const rad = (pathAngle * Math.PI) / 180;
            pathX = VEHICLE.curveRadius * Math.cos(rad);
            pathY = VEHICLE.curveRadius * Math.sin(rad);
        } else if (t < 16) {
            const p = smoothstep((t - 13) / 3);
            speed = vTarget * 0.5 * (1 - p);
            ay = lerp(0.6 * G, 0.1 * G, p);
            roll = lerp(28, 58, p);
            rollRate = (roll - prevRoll) * SAMPLE_RATE;
            pathAngle = 100;
            pathX = VEHICLE.curveRadius * Math.cos((100 * Math.PI) / 180);
            pathY = VEHICLE.curveRadius * Math.sin((100 * Math.PI) / 180);
        } else {
            const p = t >= 19.5 ? 1 : smoothstep((t - 16) / 4);
            speed = 0;
            ay = 0;
            roll = lerp(58, 90, p);
            rollRate = (roll - prevRoll) * SAMPLE_RATE;
            pathAngle = 100;
            pathX = VEHICLE.curveRadius * Math.cos((100 * Math.PI) / 180);
            pathY = VEHICLE.curveRadius * Math.sin((100 * Math.PI) / 180);
        }

        prevRoll = roll;
        const ayG = ay / G;
        const { ltr, fzLeft, fzRight } = computeLTR(ay, roll);
        let status: RolloverDataPoint['status'] = 'stable';
        if (roll >= 82) status = 'rollover';
        else if (ltr >= 0.92 || roll >= 55) status = 'critical';
        else if (ltr >= 0.65 || roll >= 18) status = 'warning';

        data.push({
            t,
            speedKmh: speed * 3.6,
            speed,
            ay,
            ayG,
            roll,
            rollRate,
            ltr,
            fzLeft,
            fzRight,
            yawRate: speed > 0.1 ? speed / VEHICLE.curveRadius : 0,
            pathAngle,
            pathX,
            pathY,
            status,
        });
    }

    return data;
}

export function interpolate(a: RolloverDataPoint, b: RolloverDataPoint, t: number): RolloverDataPoint {
    if (!a || !b) {
        return (a ?? b) ?? { t: 0, speedKmh: 0, speed: 0, ay: 0, ayG: 0, roll: 0, rollRate: 0, ltr: 0, fzLeft: 0, fzRight: 0, yawRate: 0, pathAngle: 0, pathX: 0, pathY: 0, status: 'stable' as const };
    }
    const tt = Math.max(0, Math.min(1, t));
    return {
        t: lerp(a.t, b.t, tt),
        speedKmh: lerp(a.speedKmh, b.speedKmh, tt),
        speed: lerp(a.speed, b.speed, tt),
        ay: lerp(a.ay, b.ay, tt),
        ayG: lerp(a.ayG, b.ayG, tt),
        roll: lerp(a.roll, b.roll, tt),
        rollRate: lerp(a.rollRate, b.rollRate, tt),
        ltr: lerp(a.ltr, b.ltr, tt),
        fzLeft: lerp(a.fzLeft, b.fzLeft, tt),
        fzRight: lerp(a.fzRight, b.fzRight, tt),
        yawRate: lerp(a.yawRate, b.yawRate, tt),
        pathAngle: lerp(a.pathAngle, b.pathAngle, tt),
        pathX: lerp(a.pathX, b.pathX, tt),
        pathY: lerp(a.pathY, b.pathY, tt),
        status: tt < 0.5 ? a.status : b.status,
    };
}

export const ROLLOVER_CONFIG = {
    VEHICLE,
    SSF: VEHICLE.trackWidth / (2 * VEHICLE.cgHeight),
    DURATION_S,
    SAMPLE_RATE,
    TOTAL_POINTS,
};
