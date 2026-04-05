/**
 * @deprecated ⚠️ LEGACY - NO USAR EN NUEVO CÓDIGO
 * 
 * Este servicio es LEGACY y está duplicado con UserService.
 * 
 * Para gestión de usuarios, usar SIEMPRE:
 * ```typescript
 * import { UserService } from './UserService';
 * const userService = new UserService();
 * ```
 * 
 * SERVICIO CANÓNICO: UserService
 * - Usado en AuthService, UserController y tests
 * - Funcionalidad completa y mantenida
 * 
 * ⚠️ Este archivo se mantiene solo para compatibilidad con código histórico.
 * Se recomienda migrar cualquier uso a UserService.
 */

import { UserRole } from '@prisma/client';
import bcrypt from 'bcrypt';
import { prisma } from '../lib/prisma';



export class UsuarioService {
    async crearUsuario(
        data: {
            email: string;
            name: string;
            password?: string;
            role: UserRole;
            organizationId: string;
        },
        passwordPlano: string
    ): Promise<any> {
        const hash = await bcrypt.hash(passwordPlano, 10);
        return prisma.user.create({
            data: {
                email: data.email,
                name: data.name,
                password: hash,
                role: data.role,
                Organization: { connect: { id: data.organizationId } },
                updatedAt: new Date()
            }
        });
    }

    async obtenerUsuarioPorId(id: string): Promise<any | null> {
        return prisma.user.findUnique({ where: { id } });
    }

    async obtenerUsuarioPorEmail(email: string): Promise<any | null> {
        return prisma.user.findUnique({ where: { email } });
    }

    async listarUsuarios(organizationId?: string): Promise<any[]> {
        return prisma.user.findMany(organizationId ? { where: { organizationId } } : undefined);
    }

    async actualizarUsuario(id: string, data: Partial<any>): Promise<any | null> {
        return prisma.user.update({ where: { id }, data });
    }

    async eliminarUsuario(id: string): Promise<void> {
        await prisma.user.delete({ where: { id } });
    }

    async autenticar(email: string, passwordPlano: string): Promise<any | null> {
        const usuario = await this.obtenerUsuarioPorEmail(email);
        if (!usuario) return null;
        const valido = await bcrypt.compare(passwordPlano, usuario.password);
        return valido ? usuario : null;
    }
}
