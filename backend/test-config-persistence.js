const { logger } = require('./scripts/utils/logger');
const axios = require('axios');
const BASE_URL = 'http://localhost:9998';
const TEST_ORG_ID = 'a5dfb0b4-c608-4a9e-b47b-d57a2e4d8c26'; // La org del usuario de prueba

async function testConfigPersistence() {
  logger.info('🧪 Probando persistencia de configuración de reportes automatizados...\n');

  try {
    // 1. Obtener configuración inicial
    logger.info('1️⃣ Obteniendo configuración inicial...');
    const initialResponse = await axios.get(`${BASE_URL}/api/automated-reports/config`, {
      headers: {
        'Authorization': 'Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpZCI6IjdhMWEzMWEyLThkMTAtNDQ3MC04ZmQxLTQ5NWU1MGY1MmEzMyIsImVtYWlsIjoiYWhlcm1vc29AUnVnRXhwb3J0LmRlIiwib3JnYW5pemF0aW9uSWQiOiJhNWRmYjBiNC1jNjA4LTRhOWUtYjQ3Yi1kNTdhMmU0ZDhjMjYiLCJyb2xlIjoiQURNSU4iLCJpYXQiOjE3MzY1ODg5MzUsImV4cCI6MTc2ODEyNDkzNX0.test-token'
      }
    });

    logger.info('✅ Configuración inicial:', JSON.stringify(initialResponse.data, null, 2));

    // 2. Guardar nueva configuración
    logger.info('\n2️⃣ Guardando nueva configuración...');
    const saveResponse = await axios.put(`${BASE_URL}/api/automated-reports/config`, {
      enabled: true,
      frequency: 'weekly',
      recipients: ['test@example.com']
    }, {
      headers: {
        'Authorization': 'Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpZCI6IjdhMWEzMWEyLThkMTAtNDQ3MC04ZmQxLTQ5NWU1MGY1MmEzMyIsImVtYWlsIjoiYWhlcm1vc29AUnVnRXhwb3J0LmRlIiwib3JnYW5pemF0aW9uSWQiOiJhNWRmYjBiNC1jNjA4LTRhOWUtYjQ3Yi1kNTdhMmU0ZDhjMjYiLCJyb2xlIjoiQURNSU4iLCJpYXQiOjE3MzY1ODg5MzUsImV4cCI6MTc2ODEyNDkzNX0.test-token'
      }
    });

    logger.info('✅ Respuesta de guardado:', JSON.stringify(saveResponse.data, null, 2));

    // 3. Esperar un poco
    logger.info('\n3️⃣ Esperando 1 segundo...');
    await new Promise(resolve => setTimeout(resolve, 1000));

    // 4. Obtener configuración después de guardar
    logger.info('\n4️⃣ Obteniendo configuración después de guardar...');
    const afterSaveResponse = await axios.get(`${BASE_URL}/api/automated-reports/config`, {
      headers: {
        'Authorization': 'Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpZCI6IjdhMWEzMWEyLThkMTAtNDQ3MC04ZmQxLTQ5NWU1MGY1MmEzMyIsImVtYWlsIjoiYWhlcm1vc29AUnVnRXhwb3J0LmRlIiwib3JnYW5pemF0aW9uSWQiOiJhNWRmYjBiNC1jNjA4LTRhOWUtYjQ3Yi1kNTdhMmU0ZDhjMjYiLCJyb2xlIjoiQURNSU4iLCJpYXQiOjE3MzY1ODg5MzUsImV4cCI6MTc2ODEyNDkzNX0.test-token'
      }
    });

    logger.info('✅ Configuración después de guardar:', JSON.stringify(afterSaveResponse.data, null, 2));

    // 5. Verificar persistencia
    const savedConfig = afterSaveResponse.data.data;
    const isPersistent =
      savedConfig.automatedReportsEnabled === true &&
      savedConfig.automatedReportsFrequency === 'weekly' &&
      JSON.stringify(savedConfig.automatedReportsRecipients) === JSON.stringify(['test@example.com']);

    logger.info('\n5️⃣ Verificación de persistencia:');
    logger.info('   - Habilitado:', savedConfig.automatedReportsEnabled);
    logger.info('   - Frecuencia:', savedConfig.automatedReportsFrequency);
    logger.info('   - Destinatarios:', savedConfig.automatedReportsRecipients);
    logger.info('   - ✅ Persistente:', isPersistent ? 'SÍ' : 'NO');

    if (isPersistent) {
      logger.info('\n🎉 ¡La configuración se guarda correctamente!');
    } else {
      logger.info('\n❌ La configuración NO se está guardando correctamente');
    }

  } catch (error) {
    logger.error('❌ Error en la prueba:', error.response?.data || error.message);
  }
}

// Ejecutar la prueba
testConfigPersistence();