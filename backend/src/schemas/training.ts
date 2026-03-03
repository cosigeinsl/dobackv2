import { z } from 'zod';

const uuidSchema = z.string().uuid('ID inválido');

export const kioskStartSchema = z.object({
    body: z.object({
        kioskCode: z.string().min(1, 'kioskCode requerido').trim(),
    }),
});

export const rfidLoginSchema = z.object({
    body: z.object({
        uid: z.string().min(1, 'uid requerido').trim(),
        kioskCode: z.string().optional().transform((v) => (v ? v.trim() : undefined)),
    }),
});

export const devLoginSchema = z.object({
    body: z.object({
        identifier: z.string().min(1, 'identifier requerido').trim(),
        kioskCode: z.string().optional().transform((v) => (v ? v.trim() : undefined)),
    }),
});

export const studentIdParamSchema = z.object({
    params: z.object({ id: uuidSchema }),
});

export const invalidateSessionSchema = z.object({
    params: z.object({ id: uuidSchema }),
    body: z.object({
        reason: z.string().min(20, 'reason debe tener al menos 20 caracteres').trim(),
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
        uid: z.string().min(1, 'UID requerido').trim(),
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

export type AssignSessionInput = z.infer<typeof assignSessionSchema>['body'];
export type StartSessionInput = z.infer<typeof startSessionSchema>['body'];
export type CreateRfidInput = z.infer<typeof createRfidSchema>['body'];
