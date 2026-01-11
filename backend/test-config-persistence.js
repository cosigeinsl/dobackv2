const axios = require('axios');

const BASE_URL = 'http://localhost:9998';
const TEST_ORG_ID = 'a5dfb0b4-c608-4a9e-b47b-d57a2e4d8c26'; // La org del usuario de prueba

async function testConfigPersistence() {
  console.log('🧪 Probando persistencia de configuración de reportes automatizados...\n');

  try {
    // 1. Obtener configuración inicial
    console.log('1️⃣ Obteniendo configuración inicial...');
    const initialResponse = await axios.get(`${BASE_URL}/api/automated-reports/config`, {
      headers: {
        'Authorization': 'Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpZCI6IjdhMWEzMWEyLThkMTAtNDQ3MC04ZmQxLTQ5NWU1MGY1MmEzMyIsImVtYWlsIjoiYWhlcm1vc29AUnVnRXhwb3J0LmRlIiwib3JnYW5pemF0aW9uSWQiOiJhNWRmYjBiNC1jNjA4LTRhOWUtYjQ3Yi1kNTdhMmU0ZDhjMjYiLCJyb2xlIjoiQURNSU4iLCJpYXQiOjE3MzY1ODg5MzUsImV4cCI6MTc2ODEyNDkzNX0.test-token'
      }
    });

    console.log('✅ Configuración inicial:', JSON.stringify(initialResponse.data, null, 2));

    // 2. Guardar nueva configuración
    console.log('\n2️⃣ Guardando nueva configuración...');
    const saveResponse = await axios.put(`${BASE_URL}/api/automated-reports/config`, {
      enabled: true,
      frequency: 'weekly',
      recipients: ['test@example.com']
    }, {
      headers: {
        'Authorization': 'Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpZCI6IjdhMWEzMWEyLThkMTAtNDQ3MC04ZmQxLTQ5NWU1MGY1MmEzMyIsImVtYWlsIjoiYWhlcm1vc29AUnVnRXhwb3J0LmRlIiwib3JnYW5pemF0aW9uSWQiOiJhNWRmYjBiNC1jNjA4LTRhOWUtYjQ3Yi1kNTdhMmU0ZDhjMjYiLCJyb2xlIjoiQURNSU4iLCJpYXQiOjE3MzY1ODg5MzUsImV4cCI6MTc2ODEyNDkzNX0.test-token'
      }
    });

    console.log('✅ Respuesta de guardado:', JSON.stringify(saveResponse.data, null, 2));

    // 3. Esperar un poco
    console.log('\n3️⃣ Esperando 1 segundo...');
    await new Promise(resolve => setTimeout(resolve, 1000));

    // 4. Obtener configuración después de guardar
    console.log('\n4️⃣ Obteniendo configuración después de guardar...');
    const afterSaveResponse = await axios.get(`${BASE_URL}/api/automated-reports/config`, {
      headers: {
        'Authorization': 'Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpZCI6IjdhMWEzMWEyLThkMTAtNDQ3MC04ZmQxLTQ5NWU1MGY1MmEzMyIsImVtYWlsIjoiYWhlcm1vc29AUnVnRXhwb3J0LmRlIiwib3JnYW5pemF0aW9uSWQiOiJhNWRmYjBiNC1jNjA4LTRhOWUtYjQ3Yi1kNTdhMmU0ZDhjMjYiLCJyb2xlIjoiQURNSU4iLCJpYXQiOjE3MzY1ODg5MzUsImV4cCI6MTc2ODEyNDkzNX0.test-token'
      }
    });

    console.log('✅ Configuración después de guardar:', JSON.stringify(afterSaveResponse.data, null, 2));

    // 5. Verificar persistencia
    const savedConfig = afterSaveResponse.data.data;
    const isPersistent =
      savedConfig.automatedReportsEnabled === true &&
      savedConfig.automatedReportsFrequency === 'weekly' &&
      JSON.stringify(savedConfig.automatedReportsRecipients) === JSON.stringify(['test@example.com']);

    console.log('\n5️⃣ Verificación de persistencia:');
    console.log('   - Habilitado:', savedConfig.automatedReportsEnabled);
    console.log('   - Frecuencia:', savedConfig.automatedReportsFrequency);
    console.log('   - Destinatarios:', savedConfig.automatedReportsRecipients);
    console.log('   - ✅ Persistente:', isPersistent ? 'SÍ' : 'NO');

    if (isPersistent) {
      console.log('\n🎉 ¡La configuración se guarda correctamente!');
    } else {
      console.log('\n❌ La configuración NO se está guardando correctamente');
    }

  } catch (error) {
    console.error('❌ Error en la prueba:', error.response?.data || error.message);
  }
}

// Ejecutar la prueba
testConfigPersistence();