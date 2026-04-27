/**
 * Script para probar el endpoint /api/kpis/summary con autenticación
 */

const fetch = require('node-fetch');
const { logger } = require('./utils/logger');

async function testKPIWithAuth() {
    logger.info('🧪 PROBANDO ENDPOINT /api/kpis/summary CON AUTENTICACIÓN');
    logger.info('======================================================\n');

    try {
        const baseUrl = 'http://localhost:9998';
        
        // 1. Intentar login para obtener token
        logger.info('1. Intentando login...');
        const loginResponse = await fetch(`${baseUrl}/api/auth/login`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                email: 'test@bomberosmadrid.es',
                password: 'admin123'
            })
        });

        logger.info(`   Status: ${loginResponse.status}`);
        
        if (loginResponse.ok) {
            const loginData = await loginResponse.json();
            logger.info('✅ Login exitoso');
            
            const token = loginData.access_token || loginData.token || loginData.data?.token;
            if (!token) {
                logger.info('❌ No se obtuvo token del login');
                logger.info('Respuesta del login:', loginData);
                return;
            }
            
            logger.info(`   Token obtenido: ${token.substring(0, 20)}...`);
            
            // 2. Probar endpoint de KPIs con token
            logger.info('\n2. Probando endpoint de KPIs...');
            const params = new URLSearchParams({
                from: '2025-09-29',
                to: '2025-10-08',
                force: 'true'
            });

            const kpiUrl = `${baseUrl}/api/kpis/summary?${params.toString()}`;
            logger.info(`   URL: ${kpiUrl}`);

            const kpiResponse = await fetch(kpiUrl, {
                method: 'GET',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                }
            });

            logger.info(`   Status: ${kpiResponse.status} ${kpiResponse.statusText}`);
            
            const kpiData = await kpiResponse.text();
            logger.info('   Respuesta:');
            logger.info(kpiData);

            if (kpiResponse.ok) {
                try {
                    const parsed = JSON.parse(kpiData);
                    logger.info('\n✅ KPIs obtenidos exitosamente:');
                    
                    if (parsed.success && parsed.data) {
                        const kpis = parsed.data;
                        logger.info(`   📊 Horas de conducción: ${kpis.activity?.driving_hours_formatted || 'N/A'}`);
                        logger.info(`   🚗 Kilómetros: ${kpis.activity?.km_total || 0} km`);
                        logger.info(`   🔄 % Rotativo: ${kpis.activity?.rotativo_on_percentage || 0}%`);
                        logger.info(`   📈 Total sesiones: ${kpis.availability?.total_sessions || 0}`);
                        logger.info(`   🚛 Total vehículos: ${kpis.availability?.total_vehicles || 0}`);
                        logger.info(`   ⚠️ Eventos de estabilidad: ${kpis.stability?.total_incidents || 0}`);
                        logger.info(`   ⭐ Índice de estabilidad: ${kpis.quality?.indice_promedio || 0} (${kpis.quality?.calificacion || 'N/A'})`);
                        
                        // Verificar si los valores son diferentes de 0
                        const hasData = (kpis.activity?.km_total || 0) > 0 || 
                                       (kpis.activity?.driving_hours || 0) > 0 ||
                                       (kpis.stability?.total_incidents || 0) > 0;
                        
                        if (hasData) {
                            logger.info('\n🎉 ¡PROBLEMA RESUELTO! Los KPIs ya no están en 0');
                        } else {
                            logger.info('\n⚠️ Los KPIs siguen en 0, puede haber otro problema');
                        }
                    } else {
                        logger.info('❌ Respuesta no tiene la estructura esperada');
                    }
                } catch (parseError) {
                    logger.info('❌ Error parseando JSON:', parseError.message);
                }
            } else {
                logger.info('❌ Error en la petición de KPIs');
            }
            
        } else {
            const loginError = await loginResponse.text();
            logger.info('❌ Error en login:', loginError);
            
            // Intentar con credenciales alternativas
            logger.info('\n🔄 Intentando con credenciales alternativas...');
            const altLoginResponse = await fetch(`${baseUrl}/api/auth/login`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    email: 'test@dobacksoft.com',
                    password: 'test123'
                })
            });
            
            if (altLoginResponse.ok) {
                logger.info('✅ Login alternativo exitoso');
                // Repetir el proceso con el token alternativo
                const altLoginData = await altLoginResponse.json();
                const altToken = altLoginData.token || altLoginData.data?.token;
                
                if (altToken) {
                    logger.info('🔄 Probando KPIs con token alternativo...');
                    // Aquí se repetiría la lógica de KPIs
                }
            } else {
                logger.info('❌ Login alternativo también falló');
            }
        }

    } catch (error) {
        logger.error('❌ Error durante la prueba:', error.message);
        
        if (error.code === 'ECONNREFUSED') {
            logger.info('💡 El backend no está ejecutándose en el puerto 9998');
            logger.info('   Ejecuta: iniciar.ps1 para iniciar el sistema');
        }
    }
}

// Ejecutar prueba
testKPIWithAuth().catch(logger.error);
