import { Router } from 'express';
import { UserController } from '../controllers/UserController';
import { UserService } from '../services/UserService';
import { authenticate, authorize } from '../middleware/auth';
import { requireOrg } from '../middleware/requireOrg';
import { validate, userSchema } from '../middleware/validation';
import { validateBody } from '../middleware/validate';
import { updateProfileSchema, updateRoleSchema, updateRolePermissionsSchema, createPermissionSchema, updatePreferencesSchema } from '../middleware/schemas';

const router = Router();
const userService = new UserService();
const controller = new UserController(userService);

// Rutas protegidas
router.use(authenticate);
router.use(requireOrg);

// Perfil y config del usuario actual (antes de /:id para no capturar como id)
router.put('/profile', validateBody(updateProfileSchema), controller.updateMyProfile);
router.get('/config', controller.getMyConfig);
router.put('/config', validateBody(updatePreferencesSchema), controller.updateMyConfig);

// Rutas para administradores y managers (manager solo ve/crea en su org)
router.get('/', authorize(['ADMIN', 'MANAGER']), controller.getUsers);
router.post('/', authorize(['ADMIN', 'MANAGER']), validate(userSchema), controller.createUser);

// Rutas solo ADMIN (por id)
router.get('/:id', authorize(['ADMIN']), controller.getUserById);
router.put('/:id', authorize(['ADMIN']), validate(userSchema), controller.updateUser);
router.delete('/:id', authorize(['ADMIN']), controller.deleteUser);
router.post('/:id/activate', authorize(['ADMIN']), controller.activateUser);
router.post('/:id/deactivate', authorize(['ADMIN']), controller.deactivateUser);
router.post('/:id/reset-password', authorize(['ADMIN']), controller.resetUserPassword);

// Rutas de roles
router.get('/roles', authorize(['ADMIN']), controller.getRoles);
router.post('/roles', authorize(['ADMIN']), validateBody(updateRoleSchema), controller.createRole);
router.put('/roles/:roleId', authorize(['ADMIN']), validateBody(updateRoleSchema), controller.updateRole);
router.delete('/roles/:roleId', authorize(['ADMIN']), controller.deleteRole);
router.get('/roles/:roleId/permissions', authorize(['ADMIN']), controller.getRolePermissions);
router.put('/roles/:roleId/permissions', authorize(['ADMIN']), validateBody(updateRolePermissionsSchema), controller.updateRolePermissions);

// Rutas de permisos
router.get('/permissions', authorize(['ADMIN']), controller.getPermissions);
router.post('/permissions', authorize(['ADMIN']), validateBody(createPermissionSchema), controller.createPermission);
router.put('/permissions/:permissionId', authorize(['ADMIN']), validateBody(createPermissionSchema), controller.updatePermission);
router.delete('/permissions/:permissionId', authorize(['ADMIN']), controller.deletePermission);

// Rutas de actividad (admin y manager)
router.get('/:id/activity', authorize(['ADMIN', 'MANAGER']), controller.getUserActivity);
router.get('/:id/sessions', authorize(['ADMIN', 'MANAGER']), controller.getUserSessions);
router.get('/:id/permissions', authorize(['ADMIN', 'MANAGER']), controller.getUserPermissions);

export { router as userRoutes };
