import { z } from 'zod';

const uuidSchema = z.string().uuid('ID inválido');

export const kioskStartSchema = z.object({
    body: z.object({
        kioskCode: z.string().min(1, 'kioskCode requerido').trim(),
    }),
});

export const rfidLoginSchema = z.object({
    body: z.object({
        uid: z.string().min(1, 'UID requerido').max(40, 'UID demasiado largo').trim(),
        kioskCode: z.string().optional().transform((v) => (v ? v.trim() : undefined)),
    }),
});

export const devLoginSchema = z.object({
    body: z.object({
        identifier: z.string().min(1, 'identifier requerido').trim(),
        kioskCode: z.string().min(1, 'kioskCode requerido para modo pruebas').trim(),
    }),
});

export const studentIdParamSchema = z.object({
    params: z.object({ id: uuidSchema }),
});

export const generateSessionPDFSchema = z.object({
    params: z.object({ id: uuidSchema }),
    body: z.object({
        format: z.enum(['pdf', 'word']).optional().default('pdf'),
    }).optional(),
});

export const invalidateSessionSchema = z.object({
    params: z.object({ id: uuidSchema }),
    body: z.object({
        reason: z.string().min(5, 'El motivo debe tener al menos 5 caracteres').trim(),
        confirm: z.literal('ENTENDIDO', { errorMap: () => ({ message: 'confirm debe ser exactamente "ENTENDIDO"' }) }),
    }),
});

export const assignSessionSchema = z.object({
    params: z.object({ id: uuidSchema }),
    body: z.object({
        routeId: uuidSchema,
        studentId: uuidSchema,
    }),
});

export const startSessionSchema = z.object({
    body: z.object({
        routeId: uuidSchema,
        kioskVehicleId: z.string().optional(),
        kioskCode: z.string().optional(),
    }),
});

export const createRfidSchema = z.object({
    body: z.object({
        uid: z.string().min(1, 'UID requerido').max(40, 'UID demasiado largo').trim(),
        trainingUserId: uuidSchema,
    }),
});

export const sessionIdParamSchema = z.object({
    params: z.object({ id: uuidSchema }),
});

export const finishSessionSchema = z.object({
    params: z.object({ id: uuidSchema }),
    body: z.object({
        forceFinish: z.boolean().optional(),
    }).optional(),
});

export const createKioskSchema = z.object({
    body: z.object({
        kioskCode: z.string().min(1, 'kioskCode requerido').trim(),
        vehicleId: z.string().uuid('vehicleId debe ser UUID válido'),
    }),
});

export const updateKioskSchema = z.object({
    params: z.object({ id: uuidSchema }),
    body: z.object({
        active: z.boolean({ required_error: 'active es requerido' }),
    }),
});

/** PINs comunes que deben ser rechazados por ser trivialmente predecibles */
const COMMON_PINS = new Set([
    '000000', '111111', '222222', '333333', '444444', '555555',
    '666666', '777777', '888888', '999999',
    '123456', '654321', '121212', '112233',
    '000001', '100000', '123123', '456789',
]);

export const repairKioskSchema = z.object({
    params: z.object({ id: uuidSchema }),
    body: z.object({
        vehicleId: z.string().uuid('vehicleId debe ser UUID válido'),
        pin: z
            .string()
            .min(6, 'El PIN debe tener al menos 6 dígitos')
            .max(20, 'El PIN no puede superar los 20 caracteres')
            .regex(/^\d+$/, 'El PIN debe contener solo dígitos')
            .refine((val) => !COMMON_PINS.has(val), 'PIN demasiado predecible, use uno más seguro'),
    }),
});

export const createRouteSchema = z.object({
    body: z.object({
        code: z.string().min(1, 'code requerido').trim(),
        name: z.string().min(1, 'name requerido').trim(),
        description: z.string().optional(),
        order: z.number().int().min(0).optional().default(0),
        vehicleId: z.string().uuid().optional().nullable(),
        routeUrl: z.string().optional().nullable(),
        kmzBase64: z.string().max(7340032, 'KMZ demasiado grande (máx 5MB)').optional(),
    }),
});

export const updateRouteSchema = z.object({
    params: z.object({ id: uuidSchema }),
    body: z.object({
        code: z.string().min(1).trim().optional(),
        name: z.string().min(1).trim().optional(),
        description: z.string().optional().nullable(),
        order: z.number().int().min(0).optional(),
        vehicleId: z.string().uuid().optional().nullable(),
        routeUrl: z.string().optional().nullable(),
        kmzBase64: z.string().optional().nullable(),
    }),
});

export const updateUserVehicleSchema = z.object({
    params: z.object({ id: uuidSchema }),
    body: z.object({
        vehicleId: z.string().uuid().optional().nullable(),
    }),
});

export const createTrainingUserSchema = z.object({
    body: z.object({
        identifier: z.string().min(1, 'identifier requerido').trim(),
        displayName: z.string().min(1, 'displayName requerido').trim(),
        role: z.enum(['ALUMNO', 'INSTRUCTOR', 'ADMIN_TRAINING'], { errorMap: () => ({ message: 'role debe ser ALUMNO, INSTRUCTOR o ADMIN_TRAINING' }) }),
        defaultVehicleId: z.string().uuid().optional().nullable(),
    }),
});

export const updateTrainingUserSchema = z.object({
    params: z.object({ id: uuidSchema }),
    body: z.object({
        displayName: z.string().min(1).trim().optional(),
        role: z.enum(['ALUMNO', 'INSTRUCTOR', 'ADMIN_TRAINING']).optional(),
        active: z.boolean().optional(),
        defaultVehicleId: z.string().uuid().optional().nullable(),
    }),
});

export const upsertExamConfigSchema = z.object({
    body: z.object({
        trainingRouteId: z.string().uuid().optional().nullable(),
        maxStabilityLeve: z.number().min(0).optional(),
        maxStabilityModerada: z.number().min(0).optional(),
        maxStabilityGrave: z.number().min(0).optional(),
        maxSpeedLeveSeconds: z.number().min(0).optional(),
        maxSpeedModeradaSeconds: z.number().min(0).optional(),
        maxSpeedGraveSeconds: z.number().min(0).optional(),
    }),
});

export const overrideEvaluationSchema = z.object({
    params: z.object({ id: uuidSchema }),
    body: z.object({
        result: z.enum(['APTO', 'SUSPENSO']),
        overrideReason: z.string().min(10, 'El motivo debe tener al menos 10 caracteres').max(500, 'El motivo no puede superar los 500 caracteres').trim(),
    }),
});

export type AssignSessionInput = z.infer<typeof assignSessionSchema>['body'];
export type StartSessionInput = z.infer<typeof startSessionSchema>['body'];
export type CreateRfidInput = z.infer<typeof createRfidSchema>['body'];
