import { Router } from 'express';
import { UserController } from '../controllers/UserController';
import { UserService } from '../services/UserService';
import { authenticate, authorize } from '../middleware/auth';
import { validate, userSchema } from '../middleware/validation';

const router = Router();
const userService = new UserService();
const controller = new UserController(userService);

// Rutas protegidas
router.use(authenticate);

// Rutas para administradores
router.get('/', authorize(['ADMIN']), controller.getUsers);
router.get('/:id', authorize(['ADMIN']), controller.getUserById);
router.post('/', authorize(['ADMIN']), validate(userSchema), controller.createUser);
router.put('/:id', authorize(['ADMIN']), validate(userSchema), controller.updateUser);
router.delete('/:id', authorize(['ADMIN']), controller.deleteUser);
router.post('/:id/activate', authorize(['ADMIN']), controller.activateUser);
router.post('/:id/deactivate', authorize(['ADMIN']), controller.deactivateUser);
router.post('/:id/reset-password', authorize(['ADMIN']), controller.resetUserPassword);

// Rutas de roles
router.get('/roles', authorize(['ADMIN']), controller.getRoles);
router.post('/roles', authorize(['ADMIN']), controller.createRole);
router.put('/roles/:roleId', authorize(['ADMIN']), controller.updateRole);
router.delete('/roles/:roleId', authorize(['ADMIN']), controller.deleteRole);
router.get('/roles/:roleId/permissions', authorize(['ADMIN']), controller.getRolePermissions);
router.put('/roles/:roleId/permissions', authorize(['ADMIN']), controller.updateRolePermissions);

// Rutas de permisos
router.get('/permissions', authorize(['ADMIN']), controller.getPermissions);
router.post('/permissions', authorize(['ADMIN']), controller.createPermission);
router.put('/permissions/:permissionId', authorize(['ADMIN']), controller.updatePermission);
router.delete('/permissions/:permissionId', authorize(['ADMIN']), controller.deletePermission);

// Rutas de actividad (admin y manager)
router.get('/:id/activity', authorize(['ADMIN', 'MANAGER']), controller.getUserActivity);
router.get('/:id/sessions', authorize(['ADMIN', 'MANAGER']), controller.getUserSessions);
router.get('/:id/permissions', authorize(['ADMIN', 'MANAGER']), controller.getUserPermissions);

export { router as userRoutes };
