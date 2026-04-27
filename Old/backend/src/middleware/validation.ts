import Joi from 'joi';
import { NextFunction, Request, Response } from 'express';

/**
 * Middleware para validar los datos de una sesión
 * @param req Request
 * @param res Response
 * @param next NextFunction
 */
export const validateSession = (req: Request, res: Response, next: NextFunction) => {
    try {
        const { vehicleId, startTime, endTime, status, description } = req.body;

        // Validar vehicleId
        if (!vehicleId || typeof vehicleId !== 'number') {
            return res
                .status(400)
                .json({ message: 'El ID del vehículo es requerido y debe ser un número' });
        }

        // Validar startTime
        if (startTime && !isValidDate(startTime)) {
            return res
                .status(400)
                .json({ message: 'La fecha de inicio debe ser una fecha válida' });
        }

        // Validar endTime si está presente
        if (endTime && !isValidDate(endTime)) {
            return res.status(400).json({ message: 'La fecha de fin debe ser una fecha válida' });
        }

        // Validar que endTime sea posterior a startTime si ambos están presentes
        if (startTime && endTime && new Date(endTime) <= new Date(startTime)) {
            return res
                .status(400)
                .json({ message: 'La fecha de fin debe ser posterior a la fecha de inicio' });
        }

        // Validar status si está presente
        if (status && !['pending', 'active', 'completed', 'cancelled'].includes(status)) {
            return res.status(400).json({
                message: 'El estado debe ser: pending, active, completed o cancelled',
                valid_statuses: ['pending', 'active', 'completed', 'cancelled']
            });
        }

        // Validar description si está presente
        if (description && (typeof description !== 'string' || description.length > 500)) {
            return res
                .status(400)
                .json({ message: 'La descripción debe ser un texto de máximo 500 caracteres' });
        }

        next();
    } catch (error) {
        return res.status(500).json({ message: 'Error de validación en los datos de la sesión' });
    }
};

/**
 * Verifica si una cadena es una fecha válida
 */
const isValidDate = (dateString: string): boolean => {
    const date = new Date(dateString);
    return !isNaN(date.getTime());
};

// ---------------------------------------------------------------------------
// Joi-based validation middleware factory
// ---------------------------------------------------------------------------

/**
 * Middleware factory: validates req.body against a Joi schema.
 */
export const validate = (schema: Joi.ObjectSchema) => (req: Request, res: Response, next: NextFunction) => {
    const { error } = schema.validate(req.body, { abortEarly: true });
    if (error) {
        return res.status(400).json({
            success: false,
            error: error.details[0].message,
            code: 'VALIDATION_ERROR'
        });
    }
    next();
};

/**
 * Middleware factory: validates req.params against a Joi schema.
 */
export const validateParams = (schema: Joi.ObjectSchema) => (req: Request, res: Response, next: NextFunction) => {
    const { error } = schema.validate(req.params, { abortEarly: true });
    if (error) {
        return res.status(400).json({
            success: false,
            error: error.details[0].message,
            code: 'VALIDATION_ERROR'
        });
    }
    next();
};

// ---------------------------------------------------------------------------
// Joi schemas
// ---------------------------------------------------------------------------

export const vehicleSchema = Joi.object({
    name: Joi.string().min(1).required(),
    licensePlate: Joi.string().uppercase().pattern(/^[A-Z0-9-]+$/).required().messages({
        'string.pattern.base': '"licensePlate" must be uppercase alphanumeric'
    }),
    model: Joi.string().required(),
    brand: Joi.string().required(),
    type: Joi.string().valid('CAR', 'TRUCK', 'BUS', 'MOTORCYCLE', 'VAN', 'OTHER').required(),
    status: Joi.string().valid('ACTIVE', 'INACTIVE', 'MAINTENANCE').optional(),
    identifier: Joi.string().optional(),
    parkId: Joi.string().uuid().optional()
});

export const sessionSchema = Joi.object({
    vehicleId: Joi.string().uuid().required(),
    startTime: Joi.string().isoDate().optional(),
    endTime: Joi.string().isoDate().optional(),
    type: Joi.string().optional(),
    sessionNumber: Joi.number().min(0).required(),
    sequence: Joi.number().min(0).required()
}).custom((value, helpers) => {
    if (value.startTime && value.endTime) {
        if (new Date(value.endTime) <= new Date(value.startTime)) {
            return helpers.error('any.invalid', { label: 'endTime' });
        }
    }
    return value;
}).messages({
    'any.invalid': '"endTime" must be after "startTime"'
});

export const eventSchema = Joi.object({
    type: Joi.string().valid('GPS', 'CAN', 'IMU', 'ALERT', 'SYSTEM').required(),
    status: Joi.string().optional(),
    timestamp: Joi.string().isoDate().optional(),
    data: Joi.object().required()
});

export const userSchema = Joi.object({
    email: Joi.string().email().required(),
    name: Joi.string().min(1).required(),
    password: Joi.string().min(8).required(),
    role: Joi.string().valid('ADMIN', 'MANAGER', 'OPERATOR', 'VIEWER').required()
});

export const organizationSchema = Joi.object({
    name: Joi.string().min(1).required(),
    apiKey: Joi.string().min(10).required()
});
