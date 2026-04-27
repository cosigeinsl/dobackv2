import { ZodSchema, ZodError } from 'zod';
import { Request, Response, NextFunction } from 'express';
import { logger } from '../utils/logger';

export const validateBody = (schema: ZodSchema) => {
    return (req: Request, res: Response, next: NextFunction) => {
        const result = schema.safeParse(req.body);
        if (!result.success) {
            return res.status(400).json({
                success: false,
                error: 'Validation error',
                details: result.error.flatten().fieldErrors
            });
        }
        req.body = result.data;
        next();
    };
};

export const validateParams = (schema: ZodSchema) => {
    return (req: Request, res: Response, next: NextFunction) => {
        const result = schema.safeParse(req.params);
        if (!result.success) {
            return res.status(400).json({
                success: false,
                error: 'Validation error',
                details: result.error.flatten().fieldErrors
            });
        }
        req.params = result.data;
        next();
    };
};

export const validateQuery = (schema: ZodSchema) => {
    return (req: Request, res: Response, next: NextFunction) => {
        const result = schema.safeParse(req.query);
        if (!result.success) {
            return res.status(400).json({
                success: false,
                error: 'Validation error',
                details: result.error.flatten().fieldErrors
            });
        }
        req.query = result.data;
        next();
    };
};

/**
 * Middleware de validación Zod unificado
 * 
 * @example
 * router.post('/login', validate({ body: loginSchema }), handler);
 * router.put('/users/:id', validate({
 *   params: z.object({ id: z.string().uuid() }),
 *   body: z.object({ name: z.string() })
 * }), handler);
 */
export function validate(schemas: { body?: ZodSchema; params?: ZodSchema; query?: ZodSchema }) {
    return (req: Request, res: Response, next: NextFunction) => {
        try {
            if (schemas.body) {
                const result = schemas.body.parse(req.body);
                req.body = result;
            }
            if (schemas.params) {
                const result = schemas.params.parse(req.params);
                req.params = result;
            }
            if (schemas.query) {
                const result = schemas.query.parse(req.query);
                req.query = result;
            }
            next();
        } catch (error) {
            if (error instanceof ZodError) {
                const errors = error.errors.map(e => ({
                    field: e.path.join('.'),
                    message: e.message,
                }));
                logger.warn('Validation failed', { errors, path: req.path });
                return res.status(400).json({
                    success: false,
                    error: 'Validation error',
                    details: errors,
                });
            }
            next(error);
        }
    };
}
