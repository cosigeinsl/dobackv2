import { logger } from '../utils/logger';
import { API_CONFIG } from '@/config/api';


export const createSuperAdmin = async () => {
    try {
        logger.info('🚀 Creando usuario Super Admin...');

        // Intentar con el endpoint correcto en /api/auth/create-superadmin
        let response;
        try {
            // Hacer petición directa sin el wrapper de api para evitar autenticación
            response = await fetch(`${API_CONFIG.BASE_URL}/api/auth/create-superadmin`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({})
            });

            if (!response.ok) {
                throw new Error(`HTTP error! status: ${response.status}`);
            }

            const data = await response.json();
            response = { data };

        } catch (authError: unknown) {
            logger.info('Error con endpoint auth:', authError instanceof Error ? authError.message : String(authError));

            // Intentar con el endpoint directo como fallback
            try {
                response = await fetch(`${API_CONFIG.BASE_URL}/create-superadmin`, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify({})
                });

                if (!response.ok) {
                    throw new Error(`HTTP error! status: ${response.status}`);
                }

                const data = await response.json();
                response = { data };
            } catch (directError: unknown) {
                const authMsg = authError instanceof Error ? authError.message : String(authError);
                const directMsg = directError instanceof Error ? directError.message : String(directError);
                throw new Error(`Ambos endpoints fallaron. Auth: ${authMsg}, Direct: ${directMsg}`);
            }
        }

        if (response.data.success) {
            logger.info('✅ Éxito:', response.data.message);
            logger.info('👤 Usuario:', response.data.user);
            if (response.data.credentials) {
                logger.info('🔑 Credenciales:', response.data.credentials);
            }

            // Mostrar alerta con las credenciales
            alert(`✅ Usuario Super Admin creado exitosamente!

📧 Email: ${response.data.credentials?.email || 'superadmin@dobacksoft.com'}
🔑 Password: ${response.data.credentials?.password || 'superadmin123'}

Ahora puedes usar estas credenciales para iniciar sesión.`);

            return response.data;
        } else {
            logger.error('❌ Error:', response.data.message);
            alert(`❌ Error: ${response.data.message}`);
            return null;
        }

    } catch (error: unknown) {
        logger.error('❌ Error de conexión:', error);
        const errorMessage = error instanceof Error ? error.message : String(error);
        alert(`❌ Error de conexión: ${errorMessage}

💡 Asegúrate de que:
1. El servidor backend esté corriendo en http://localhost:9998
2. No haya problemas de CORS
3. La base de datos esté funcionando correctamente

📋 Query SQL manual:
INSERT INTO "User" (id, email, name, password, "organizationId", "createdAt", "updatedAt", role, status) 
VALUES (gen_random_uuid(), 'superadmin@dobacksoft.com', 'Super Administrador', '$2b$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', NULL, NOW(), NOW(), 'ADMIN', 'ACTIVE') 
ON CONFLICT (email) DO UPDATE SET password = EXCLUDED.password, "updatedAt" = NOW();

Credenciales: superadmin@dobacksoft.com / superadmin123`);
        return null;
    }
};

// Exponer la función globalmente para poder usarla desde la consola del navegador
if (typeof window !== 'undefined') {
    window.createSuperAdmin = createSuperAdmin;
}

declare global {
    interface Window {
        createSuperAdmin?: typeof createSuperAdmin;
    }
}