import { Router } from 'express';
import { OrganizationController } from '../controllers/OrganizationController';
import { authenticate, authorize } from '../middleware/auth';
import { requireOrg } from '../middleware/requireOrg';
import { validateBody } from '../middleware/validate';
import { createOrganizationSchema, updateOrganizationSchema, createOrgUserSchema, updateOrgConfigSchema } from '../middleware/schemas';
import { OrganizationService } from '../services/OrganizationService';

const router = Router();
// Crear instancia del servicio primero
const organizationService = new OrganizationService();
// Pasar la instancia del servicio al controlador
const controller = new OrganizationController(organizationService);

// Rutas protegidas — authenticate → requireOrg (mandatory chain)
router.use(authenticate);
router.use(requireOrg);

// Rutas para administradores
router.get('/', authorize(['ADMIN']), controller.getOrganizations);
router.get('/:id', authorize(['ADMIN']), controller.getOrganizationById);
router.post('/', authorize(['ADMIN']), validateBody(createOrganizationSchema), controller.createOrganization);
router.put('/:id', authorize(['ADMIN']), validateBody(updateOrganizationSchema), controller.updateOrganization);
router.delete('/:id', authorize(['ADMIN']), controller.deleteOrganization);

// Rutas de configuración
router.get('/:id/config', authorize(['ADMIN']), controller.getOrganizationConfig);
router.put('/:id/config', authorize(['ADMIN']), validateBody(updateOrgConfigSchema), controller.updateOrganizationConfig);

// Rutas de usuarios
router.get('/:id/users', authorize(['ADMIN']), controller.getOrganizationUsers);
router.post('/:id/users', authorize(['ADMIN']), validateBody(createOrgUserSchema), controller.addOrganizationUser);
router.delete('/:id/users/:userId', authorize(['ADMIN']), controller.removeOrganizationUser);

// Rutas de vehículos
router.get('/:id/vehicles', authorize(['ADMIN']), controller.getOrganizationVehicles);
router.get('/:id/vehicles/stats', authorize(['ADMIN']), controller.getOrganizationVehicleStats);

// Rutas de eventos
router.get('/:id/events', authorize(['ADMIN']), controller.getOrganizationEvents);
router.get('/:id/events/stats', authorize(['ADMIN']), controller.getOrganizationEventStats);

// Rutas de reportes
router.get(
    '/:id/reports/stability',
    authorize(['ADMIN']),
    controller.getOrganizationStabilityReport
);
router.get(
    '/:id/reports/performance',
    authorize(['ADMIN']),
    controller.getOrganizationPerformanceReport
);
router.get(
    '/:id/reports/maintenance',
    authorize(['ADMIN']),
    controller.getOrganizationMaintenanceReport
);
router.get('/:id/reports/custom', authorize(['ADMIN']), controller.getOrganizationCustomReport);

// Rutas de facturación
router.get('/:id/billing', authorize(['ADMIN']), controller.getOrganizationBilling);
router.get('/:id/billing/invoices', authorize(['ADMIN']), controller.getOrganizationInvoices);
router.get('/:id/billing/usage', authorize(['ADMIN']), controller.getOrganizationUsage);

export { router as organizationRoutes };
