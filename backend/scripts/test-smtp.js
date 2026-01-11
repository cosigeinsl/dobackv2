#!/usr/bin/env node

/**
 * Script para probar la configuración SMTP
 * Uso: node scripts/test-smtp.js
 */

const { emailService } = require('../src/services/EmailService');

async function testSMTP() {
    console.log('🧪 Probando configuración SMTP...\n');

    try {
        // 1. Verificar conexión SMTP
        console.log('1. Verificando conexión SMTP...');
        const isConnected = await emailService.verifyConnection();
        if (!isConnected) {
            console.error('❌ Error: No se pudo conectar al servidor SMTP');
            console.log('Verifica las variables SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS en config.env');
            process.exit(1);
        }
        console.log('✅ Conexión SMTP verificada correctamente');

        // 2. Enviar email de prueba
        console.log('\n2. Enviando email de prueba...');
        const testEmail = process.env.SMTP_USER || 'test@example.com';

        await emailService.sendEmail({
            to: testEmail,
            subject: '🧪 Prueba de Configuración SMTP - DobackSoft',
            html: `
                <!DOCTYPE html>
                <html>
                <head>
                    <meta charset="UTF-8">
                    <style>
                        body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
                        .container { max-width: 600px; margin: 0 auto; padding: 20px; }
                        .header { background-color: #1e40af; color: white; padding: 20px; border-radius: 5px; text-align: center; }
                        .content { background-color: #f9f9f9; padding: 20px; border-radius: 5px; margin: 20px 0; }
                        .success { color: #059669; font-weight: bold; }
                    </style>
                </head>
                <body>
                    <div class="container">
                        <div class="header">
                            <h2>🧪 Configuración SMTP Exitosa</h2>
                        </div>
                        <div class="content">
                            <p><span class="success">✅ La configuración SMTP está funcionando correctamente</span></p>
                            <p>Este es un email de prueba enviado por el sistema de reportes automatizados de DobackSoft.</p>

                            <h3>Detalles de Configuración:</h3>
                            <ul>
                                <li><strong>Servidor SMTP:</strong> ${process.env.SMTP_HOST || 'No configurado'}</li>
                                <li><strong>Puerto:</strong> ${process.env.SMTP_PORT || 'No configurado'}</li>
                                <li><strong>Usuario:</strong> ${process.env.SMTP_USER || 'No configurado'}</li>
                                <li><strong>Remitente:</strong> ${process.env.SMTP_FROM || 'No configurado'}</li>
                            </ul>

                            <h3>Próximos Pasos:</h3>
                            <ol>
                                <li>Configura los destinatarios de reportes en la interfaz de administración</li>
                                <li>Habilita los reportes automatizados para tu organización</li>
                                <li>Los reportes se enviarán automáticamente según la frecuencia configurada</li>
                            </ol>

                            <p><strong>Fecha de envío:</strong> ${new Date().toLocaleString('es-ES')}</p>
                        </div>
                        <div style="text-align: center; color: #666; font-size: 12px; margin-top: 20px;">
                            <p>Sistema de Reportes Automatizados - DobackSoft</p>
                        </div>
                    </div>
                </body>
                </html>
            `,
            text: `Prueba de configuración SMTP exitosa - DobackSoft

La configuración SMTP está funcionando correctamente.

Detalles:
- Servidor: ${process.env.SMTP_HOST || 'No configurado'}
- Puerto: ${process.env.SMTP_PORT || 'No configurado'}
- Usuario: ${process.env.SMTP_USER || 'No configurado'}
- Remitente: ${process.env.SMTP_FROM || 'No configurado'}

Fecha: ${new Date().toLocaleString('es-ES')}`
        });

        console.log('✅ Email de prueba enviado exitosamente');
        console.log(`📧 Revisa tu bandeja de entrada: ${testEmail}`);

        // 3. Información adicional
        console.log('\n📋 Información de Configuración:');
        console.log(`   SMTP Host: ${process.env.SMTP_HOST || 'No configurado'}`);
        console.log(`   SMTP Port: ${process.env.SMTP_PORT || 'No configurado'}`);
        console.log(`   SMTP User: ${process.env.SMTP_USER || 'No configurado'}`);
        console.log(`   SMTP From: ${process.env.SMTP_FROM || 'No configurado'}`);

        console.log('\n🎯 Estado del Sistema:');
        console.log('   ✅ Conexión SMTP: OK');
        console.log('   ✅ Envío de email: OK');
        console.log('   ✅ Servicio de reportes: LISTO');

        console.log('\n🚀 El sistema de reportes automatizados está configurado y listo para funcionar!');
        console.log('   Ve a /admin → "Reportes Automatizados" para configurar destinatarios.');

    } catch (error) {
        console.error('❌ Error en la prueba SMTP:', error.message);
        console.log('\n🔧 Posibles soluciones:');
        console.log('1. Verifica que las variables SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS estén configuradas en config.env');
        console.log('2. Para Gmail: asegúrate de usar una "App Password" (no tu contraseña normal)');
        console.log('3. Verifica que la autenticación de 2 factores esté habilitada en tu cuenta Gmail');
        console.log('4. Revisa que el puerto SMTP (587) no esté bloqueado por firewall');
        console.log('5. Consulta CONFIGURACION_SMTP.md para instrucciones detalladas');

        process.exit(1);
    }
}

// Ejecutar la prueba
testSMTP().catch(error => {
    console.error('❌ Error fatal en la ejecución:', error);
    process.exit(1);
});