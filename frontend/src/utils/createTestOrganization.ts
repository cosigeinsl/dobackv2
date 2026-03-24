import { AUTH_ENDPOINTS } from '../config/api';
import { logger } from '../utils/logger';

interface TestOrgUser {
    email: string;
    password: string;
    role: string;
}

interface TestOrgVehicle {
    name: string;
    licensePlate: string;
}

interface TestOrgInstructions {
    loginAs: string;
    shouldOnlySee: string;
    compareWith: string;
}

interface CreateTestOrgSuccessPayload {
    success: true;
    message?: string;
    organization: { name: string };
    users: TestOrgUser[];
    vehicles: TestOrgVehicle[];
    testInstructions: TestOrgInstructions;
}

interface CreateTestOrgErrorPayload {
    success: false;
    message: string;
}

type CreateTestOrgApiResponse = CreateTestOrgSuccessPayload | CreateTestOrgErrorPayload;

function isSuccessPayload(data: CreateTestOrgApiResponse): data is CreateTestOrgSuccessPayload {
    return data.success === true;
}

export const createTestOrganization = async (): Promise<CreateTestOrgSuccessPayload | null> => {
    try {
        logger.info('🏢 Creando organización de prueba...');

        const response = await fetch(AUTH_ENDPOINTS.CREATE_TEST_ORG, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({})
        });

        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }

        const data = (await response.json()) as CreateTestOrgApiResponse;

        if (isSuccessPayload(data)) {
            logger.info('✅ Éxito:', data.message);
            logger.info('🏢 Organización:', data.organization);
            logger.info('👥 Usuarios:', data.users);
            logger.info('🚗 Vehículos:', data.vehicles);
            logger.info('🧪 Instrucciones de prueba:', data.testInstructions);

            // Mostrar alerta con las credenciales
            alert(`✅ Organización de prueba creada exitosamente!

🏢 Organización: ${data.organization.name}

👥 USUARIOS CREADOS:
${data.users.map((user) => `📧 ${user.email} / ${user.password} (${user.role})`).join('\n')}

🚗 VEHÍCULOS CREADOS:
${data.vehicles.map((vehicle) => `🚙 ${vehicle.name} - ${vehicle.licensePlate}`).join('\n')}

🧪 PARA PROBAR SCOPING MULTI-ORGANIZACIÓN:
1. Inicia sesión con: ${data.testInstructions.loginAs}
2. Verifica que solo ves: ${data.testInstructions.shouldOnlySee}
3. Compara con: ${data.testInstructions.compareWith}

¡Ahora puedes probar que cada usuario solo ve los datos de su organización!`);

            return data;
        }
        logger.error('❌ Error:', data.message);
        alert(`❌ Error: ${data.message}`);
        return null;
    } catch (error: unknown) {
        logger.error('❌ Error de conexión:', error);
        const errMessage = error instanceof Error ? error.message : String(error);
        alert(`❌ Error de conexión: ${errMessage}

💡 Asegúrate de que:
1. El servidor backend esté corriendo en http://localhost:9998
2. No haya problemas de CORS
3. La base de datos esté funcionando correctamente`);
        return null;
    }
};

// Augment global Window so we avoid (window as any)
declare global {
    interface Window {
        createTestOrganization: typeof createTestOrganization;
    }
}

// Exponer la función globalmente para poder usarla desde la consola del navegador
if (typeof window !== 'undefined') {
    window.createTestOrganization = createTestOrganization;
    // Funciones disponibles en consola: createTestOrganization()
}
