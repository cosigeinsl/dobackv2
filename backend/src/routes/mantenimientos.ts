import Joi from 'joi';
import { Router } from 'express';
import { MantenimientoController } from '../controllers/MantenimientoController';
import { authenticate } from '../middleware/auth';
import { requireOrg } from '../middleware/requireOrg';
import { validate, validateParams } from '../middleware/validation';

const router = Router();
const controller = new MantenimientoController();

// Esquemas de validación (Joi para compatibilidad con middleware)
const mantenimientoSchema = Joi.object({
    tipo: Joi.string().valid('PREVENTIVO', 'CORRECTIVO').required(),
    descripcion: Joi.string().min(5).max(500).required(),
    fechaProgramada: Joi.string().isoDate().optional(),
    vehiculoId: Joi.string().uuid().required(),
    prioridad: Joi.string().valid('BAJA', 'MEDIA', 'ALTA', 'CRITICA').optional()
});

const mantenimientoUpdateSchema = Joi.object({
    tipo: Joi.string().valid('PREVENTIVO', 'CORRECTIVO').optional(),
    descripcion: Joi.string().min(5).max(500).optional(),
    fechaProgramada: Joi.string().isoDate().optional(),
    vehiculoId: Joi.string().uuid().optional(),
    prioridad: Joi.string().valid('BAJA', 'MEDIA', 'ALTA', 'CRITICA').optional()
});

const comentarioSchema = Joi.object({
    texto: Joi.string().min(1).max(1000).required()
});

const responsableSchema = Joi.object({
    userId: Joi.string().uuid().required()
});

const idParamSchema = Joi.object({ id: Joi.string().uuid().required() });
const vehiculoIdParamSchema = Joi.object({ vehiculoId: Joi.string().uuid().required() });
const responsableIdParamSchema = Joi.object({ responsableId: Joi.string().uuid().required() });

// Middleware de autenticación y organización para todas las rutas
router.use(authenticate);
router.use(requireOrg);

// Rutas principales
router.post('/', validate(mantenimientoSchema), controller.crearMantenimiento);

router.put(
    '/:id',
    validateParams(idParamSchema),
    validate(mantenimientoUpdateSchema),
    controller.actualizarMantenimiento
);

router.delete('/:id', validateParams(idParamSchema), controller.eliminarMantenimiento);

router.get('/:id', validateParams(idParamSchema), controller.obtenerMantenimiento);

router.get('/', controller.listarMantenimientos);

// Rutas adicionales
router.post(
    '/:id/asignar-responsable',
    validateParams(idParamSchema),
    validate(responsableSchema),
    controller.asignarResponsable
);

router.post(
    '/:id/comentarios',
    validateParams(idParamSchema),
    validate(comentarioSchema),
    controller.agregarComentario
);

router.post('/:id/archivos', validateParams(idParamSchema), controller.agregarArchivo);

router.get(
    '/vehiculo/:vehiculoId',
    validateParams(vehiculoIdParamSchema),
    controller.listarPorVehiculo
);

router.get(
    '/usuario/:responsableId',
    validateParams(responsableIdParamSchema),
    controller.listarPorUsuario
);

export default router;
