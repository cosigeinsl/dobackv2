/**
 * 🧪 TEST: FILTRO GPS MEJORADO
 * 
 * Verifica que el filtro GPS mejorado acepta GPS válidos globalmente
 * 
 * @version 1.0
 * @date 2025-11-17
 */

// Simular datos GPS
const gpsEjemplos = [
    { lat: 40.4168, lon: -3.7038, satellites: 8, fix: '1' }, // Madrid, España - ✅ Debe aceptar
    { lat: 40.4168, lon: -3.7038, satellites: 3, fix: '1' }, // Madrid, España - ⚠️ Con 3 satélites
    { lat: 40.4168, lon: -3.7038, satellites: 0, fix: null }, // Madrid, España - ⚠️ Sin info satélites
    { lat: 48.8566, lon: 2.3522, satellites: 6, fix: '1' }, // París, Francia - ⚠️ Fuera de España
    { lat: 48.8566, lon: 2.3522, satellites: 3, fix: '1' }, // París, Francia - ⚠️ Fuera + 3 satélites
    { lat: 0, lon: 0, satellites: 8, fix: '1' }, // Coordenadas (0,0) - ❌ Debe rechazar
    { lat: 91, lon: 181, satellites: 8, fix: '1' }, // Coordenadas inválidas - ❌ Debe rechazar
];

const CONSTANTS = {
    MIN_GPS_SATELLITES: 4
};

function filtrarGPSMejorado(gps: any): boolean {
    const lat = Number(gps.lat);
    const lon = Number(gps.lon);

    // Rechazar coordenadas inválidas o (0,0)
    if (!lat || !lon || lat === 0 || lon === 0 || 
        lat < -90 || lat > 90 || lon < -180 || lon > 180) {
        return false;
    }

    // ✅ GPS dentro de España: Requerir satélites >= 4 para precisión
    const dentroEspana = lat > 35 && lat < 45 && lon > -5 && lon < -1;
    if (dentroEspana) {
        const satelites = gps.satellites || 0;
        // Aceptar si tiene satélites suficientes O si no tenemos info de satélites (null/undefined)
        return satelites >= CONSTANTS.MIN_GPS_SATELLITES || satelites === 0;
    }

    // ✅ GPS fuera de España pero válido globalmente: Aceptar si tiene coordenadas válidas
    // Requerir al menos 3 satélites o aceptar si no tenemos info
    const satelites = gps.satellites || 0;
    return satelites >= 3 || satelites === 0;
}

console.log('\n🧪 TEST: FILTRO GPS MEJORADO\n');
console.log('═══════════════════════════════════════════════════════════\n');

gpsEjemplos.forEach((gps, idx) => {
    const resultado = filtrarGPSMejorado(gps);
    const estado = resultado ? '✅ ACEPTADO' : '❌ RECHAZADO';
    const ubicacion = gps.lat > 35 && gps.lat < 45 && gps.lon > -5 && gps.lon < -1 
        ? 'España' 
        : 'Fuera de España';
    
    console.log(`${idx + 1}. ${estado}`);
    console.log(`   Coordenadas: (${gps.lat}, ${gps.lon}) - ${ubicacion}`);
    console.log(`   Satélites: ${gps.satellites || 'sin info'}`);
    console.log('');
});

console.log('═══════════════════════════════════════════════════════════\n');
console.log('✅ RESULTADO ESPERADO:');
console.log('   1. ✅ Madrid con 8 satélites - ACEPTADO');
console.log('   2. ⚠️ Madrid con 3 satélites - RECHAZADO (España requiere >= 4)');
console.log('   3. ⚠️ Madrid sin info satélites - ACEPTADO (sin info = 0)');
console.log('   4. ✅ París con 6 satélites - ACEPTADO (fuera de España, >= 3)');
console.log('   5. ✅ París con 3 satélites - ACEPTADO (fuera de España, >= 3)');
console.log('   6. ❌ Coordenadas (0,0) - RECHAZADO');
console.log('   7. ❌ Coordenadas inválidas - RECHAZADO\n');

