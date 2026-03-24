import { AUTH_ENDPOINTS } from '../config/api';
import { logger } from '../utils/logger';


export const createSuperAdmin = async () => {
    try {
        logger.info('🚀 Creando usuario Super Admin...');

        // Intentar con el endpoint correcto en /api/auth/create-superadmin
        let response;
        try {
            // Hacer petición directa sin el wrapper de api para evitar autenticación
            response = await fetch(AUTH_ENDPOINTS.CREATE_SUPER_ADMIN, {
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

            // Intentar con el endpoint directo como fallback (legacy)
            try {
                response = await fetch(AUTH_ENDPOINTS.CREATE_SUPER_ADMIN_LEGACY, {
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
            const email = response.data.credentials?.email ?? '(ver backend)';
            const password = response.data.credentials?.password ?? '(ver backend)';
            alert(`✅ Usuario Super Admin creado exitosamente!

📧 Email: ${email}
🔑 Password: ${password}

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

Consultá los logs del backend para más detalles.`);
        return null;
    }
};

// Augment global Window so we avoid (window as any)
declare global {
    interface Window {
        createSuperAdmin: typeof createSuperAdmin;
    }
}

// Exponer la función globalmente para poder usarla desde la consola del navegador
if (typeof window !== 'undefined') {
    window.createSuperAdmin = createSuperAdmin;
    // Funciones disponibles en consola: createSuperAdmin()
}