const axios = require('axios');

const BASE_URL = 'http://localhost:9998';

async function testReportGeneration() {
  console.log('🧪 Probando generación de reportes...\n');

  try {
    // Probar generación de reporte semanal
    console.log('1️⃣ Generando reporte semanal...');
    const response = await axios.post(`${BASE_URL}/api/automated-reports/generate/weekly`, {}, {
      headers: {
        'Authorization': 'Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpZCI6IjdhMWEzMWEyLThkMTAtNDQ3MC04ZmQxLTQ5NWU1MGY1MmEzMyIsImVtYWlsIjoiYWhlcm1vc29AUnVnRXhwb3J0LmRlIiwib3JnYW5pemF0aW9uSWQiOiJhNWRmYjBiNC1jNjA4LTRhOWUtYjQ3Yi1kNTdhMmU0ZDhjMjYiLCJyb2xlIjoiQURNSU4iLCJpYXQiOjE3MzY1ODg5MzUsImV4cCI6MTc2ODEyNDkzNX0.test-token'
      }
    });

    console.log('✅ Reporte generado exitosamente');
    console.log('Datos del reporte:', JSON.stringify(response.data, null, 2));

    // Verificar que tiene datos
    const reportData = response.data.data;
    const hasKpis = reportData.kpis && reportData.kpis.states && reportData.kpis.states.states.length > 0;
    const hasStability = reportData.stability && reportData.stability.total_incidents > 0;
    const hasActivity = reportData.activity && reportData.activity.km_total > 0;

    console.log('\n📊 Verificación de datos:');
    console.log('   - KPIs:', hasKpis ? '✅' : '❌');
    console.log('   - Estabilidad:', hasStability ? '✅' : '❌');
    console.log('   - Actividad:', hasActivity ? '✅' : '❌');

    if (hasKpis || hasStability || hasActivity) {
      console.log('\n🎉 ¡El reporte tiene datos!');
    } else {
      console.log('\n⚠️ El reporte está vacío');
    }

  } catch (error) {
    console.error('❌ Error en la prueba:', error.response?.data || error.message);
  }
}

// Ejecutar la prueba
testReportGeneration();