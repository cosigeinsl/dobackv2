import Joi from 'joi';
import { Router } from 'express';
import { EventoController } from '../controllers/EventoController';
import { authenticate } from '../middleware/auth';
import { requireOrg } from '../middleware/requireOrg';
import { validate, validateParams, validateQuery } from '../middleware/validation';

const router = Router();
const controller = new EventoController();

// Esquemas de validación (Joi para compatibilidad con middleware)
const eventoSchema = Joi.object({
    nombre: Joi.string().min(3).max(100).required(),
    tipo: Joi.string().valid('ESTABILIDAD', 'TELEMETRIA').required(),
    descripcion: Joi.string().min(5).max(500).required(),
    severidad: Joi.string().valid('INFO', 'WARNING', 'DANGER', 'CRITICAL').optional(),
    prioridad: Joi.number().integer().min(1).max(5).optional(),
    condiciones: Joi.array().items(Joi.any()).optional(),
    variablesAMostrar: Joi.array().items(Joi.string()).optional(),
    autoEvaluate: Joi.boolean().optional()
});

const eventoUpdateSchema = Joi.object({
    nombre: Joi.string().min(3).max(100).optional(),
    tipo: Joi.string().valid('ESTABILIDAD', 'TELEMETRIA').optional(),
    descripcion: Joi.string().min(5).max(500).optional(),
    autoEvaluate: Joi.boolean().optional()
});

const evaluacionSchema = Joi.object({
    datos: Joi.object().pattern(Joi.string(), Joi.any()).required()
});

const queryListSchema = Joi.object({
    tipo: Joi.string().valid('ESTABILIDAD', 'TELEMETRIA').optional(),
    activa: Joi.boolean().optional()
});

const idParamSchema = Joi.object({ id: Joi.string().uuid().required() });
const vehiculoIdParamSchema = Joi.object({ vehiculoId: Joi.string().uuid().required() });

// Middleware de autenticación y organización para todas las rutas
router.use(authenticate);
router.use(requireOrg);

// Rutas de eventos
router.get('/', validateQuery(queryListSchema), controller.listarEventos);

router.get('/:id', validateParams(idParamSchema), controller.obtenerEvento);

router.post('/', validate(eventoSchema), controller.crearEvento);

router.put(
    '/:id',
    validateParams(idParamSchema),
    validate(eventoUpdateSchema),
    controller.actualizarEvento
);

router.delete('/:id', validateParams(idParamSchema), controller.eliminarEvento);

// Ruta de evaluación
router.post(
    '/:vehiculoId/evaluar',
    validateParams(vehiculoIdParamSchema),
    validate(evaluacionSchema),
    controller.evaluarEventos
);

export default router;
