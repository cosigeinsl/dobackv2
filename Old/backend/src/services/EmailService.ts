/**
 * Email Service - Servicio de Envío de Emails
 * 
 * Gestiona el envío de emails para el sistema de ingesta automática.
 * Por ahora, todos los emails se envían a ahermoso@rugexport.de
 * 
 * @version 1.0
 * @date 2025-01-15
 */

import nodemailer from 'nodemailer';
import { logger } from '../utils/logger';

const TEST_EMAIL = process.env.INGESTION_TEST_EMAIL || 'ahermoso@rugexport.de';

interface EmailOptions {
    to: string | string[];
    subject: string;
    html: string;
    text?: string;
    attachments?: Array<{
        filename: string;
        content: Buffer;
        contentType?: string;
    }>;
}

interface IngestionSuccessData {
    fileName: string;
    vehicleName?: string;
    vehicleId?: string;
    sessionCount: number;
    sessionIds: string[];
    processedAt: Date;
}

interface IngestionErrorData {
    fileName: string;
    vehicleName?: string;
    vehicleId?: string;
    errorMessage: string;
    errorDetails?: unknown;
    detectedAt: Date;
}

interface IngestionAlertData {
    alertType: 'FILE_CORRUPT' | 'FILE_MISSING' | 'INGESTION_ERROR' | 'VEHICLE_CREATED';
    message: string;
    vehicleName?: string;
    vehicleId?: string;
    severity: 'INFO' | 'WARNING' | 'HIGH' | 'CRITICAL';
    details?: unknown;
}

export class EmailService {
    private transporter: nodemailer.Transporter;
    private fromEmail: string;

    constructor() {
        const smtpHost = process.env.SMTP_HOST || 'smtp.gmail.com';
        const smtpPort = parseInt(process.env.SMTP_PORT || '587', 10);
        const smtpUser = process.env.SMTP_USER || '';
        const smtpPass = process.env.SMTP_PASS || '';
        const smtpFrom = process.env.SMTP_FROM || 'noreply@dobacksoft.com';

        this.fromEmail = smtpFrom;

        this.transporter = nodemailer.createTransport({
            host: smtpHost,
            port: smtpPort,
            secure: smtpPort === 465,
            auth: {
                user: smtpUser,
                pass: smtpPass
            }
        });

        logger.info('EmailService inicializado', {
            host: smtpHost,
            port: smtpPort,
            from: smtpFrom
        });
    }

    /**
     * Verificar conexión SMTP
     */
    async verifyConnection(): Promise<boolean> {
        try {
            await this.transporter.verify();
            logger.info('Conexión SMTP verificada correctamente');
            return true;
        } catch (error) {
            logger.error('Error verificando conexión SMTP', error);
            return false;
        }
    }

    /**
     * Enviar email de procesamiento exitoso
     */
    async sendIngestionSuccess(data: IngestionSuccessData): Promise<void> {
        try {
            const subject = `✅ Archivo procesado: ${data.fileName}`;
            const html = this.generateSuccessEmailTemplate(data);

            await this.sendEmail({
                to: TEST_EMAIL,
                subject,
                html
            });

            logger.info('Email de éxito enviado', {
                to: TEST_EMAIL,
                fileName: data.fileName
            });
        } catch (error) {
            logger.error('Error enviando email de éxito', error);
            // No lanzar error para no interrumpir el procesamiento
        }
    }

    /**
     * Enviar email de error de procesamiento
     */
    async sendIngestionError(data: IngestionErrorData): Promise<void> {
        try {
            const subject = `❌ Error procesando archivo: ${data.fileName}`;
            const html = this.generateErrorEmailTemplate(data);

            await this.sendEmail({
                to: TEST_EMAIL,
                subject,
                html
            });

            logger.info('Email de error enviado', {
                to: TEST_EMAIL,
                fileName: data.fileName
            });
        } catch (error) {
            logger.error('Error enviando email de error', error);
        }
    }

    /**
     * Enviar email de alerta
     */
    async sendIngestionAlert(data: IngestionAlertData): Promise<void> {
        try {
            const severityEmoji = {
                'INFO': 'ℹ️',
                'WARNING': '⚠️',
                'HIGH': '🔴',
                'CRITICAL': '🚨'
            };

            const subject = `${severityEmoji[data.severity]} Alerta: ${data.alertType}`;
            const html = this.generateAlertEmailTemplate(data);

            await this.sendEmail({
                to: TEST_EMAIL,
                subject,
                html
            });

            logger.info('Email de alerta enviado', {
                to: TEST_EMAIL,
                alertType: data.alertType,
                severity: data.severity
            });
        } catch (error) {
            logger.error('Error enviando email de alerta', error);
        }
    }

    /**
     * Enviar email de reporte (público para AutomatedReportsService y otros)
     */
    async sendReportEmail(options: EmailOptions): Promise<void> {
        return this.sendEmail(options);
    }

    /**
     * Enviar email genérico
     */
    private async sendEmail(options: EmailOptions): Promise<void> {
        try {
            const mailOptions: nodemailer.SendMailOptions = {
                from: this.fromEmail,
                to: Array.isArray(options.to) ? options.to.join(', ') : options.to,
                subject: options.subject,
                html: options.html,
                text: options.text || this.htmlToText(options.html)
            };

            // Agregar adjuntos si existen
            if (options.attachments && options.attachments.length > 0) {
                mailOptions.attachments = options.attachments.map(attachment => ({
                    filename: attachment.filename,
                    content: attachment.content,
                    contentType: attachment.contentType || 'application/octet-stream'
                }));
            }

            const info = await this.transporter.sendMail(mailOptions);
            logger.debug('Email enviado', {
                messageId: info.messageId,
                to: options.to,
                attachments: options.attachments?.length || 0
            });
        } catch (error) {
            logger.error('Error enviando email', {
                error,
                to: options.to,
                subject: options.subject,
                attachments: options.attachments?.length || 0
            });
            throw error;
        }
    }

    /**
     * Generar template HTML para email de éxito
     */
    private generateSuccessEmailTemplate(data: IngestionSuccessData): string {
        return `
<!DOCTYPE html>
<html>
<head>
    <meta charset="UTF-8">
    <style>
        body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
        .container { max-width: 600px; margin: 0 auto; padding: 20px; }
        .header { background-color: #4CAF50; color: white; padding: 20px; border-radius: 5px 5px 0 0; }
        .content { background-color: #f9f9f9; padding: 20px; border: 1px solid #ddd; }
        .footer { background-color: #333; color: white; padding: 10px; text-align: center; border-radius: 0 0 5px 5px; font-size: 12px; }
        .info-row { margin: 10px 0; }
        .label { font-weight: bold; color: #555; }
        .value { color: #333; }
        .success-badge { display: inline-block; background-color: #4CAF50; color: white; padding: 5px 10px; border-radius: 3px; font-size: 12px; }
    </style>
</head>
<body>
    <div class="container">
        <div class="header">
            <h2>✅ Archivo Procesado Exitosamente</h2>
        </div>
        <div class="content">
            <p>El archivo ha sido procesado correctamente por el sistema de ingesta automática.</p>
            
            <div class="info-row">
                <span class="label">Archivo:</span>
                <span class="value">${this.escapeHtml(data.fileName)}</span>
            </div>
            
            ${data.vehicleName ? `
            <div class="info-row">
                <span class="label">Vehículo:</span>
                <span class="value">${this.escapeHtml(data.vehicleName)}</span>
            </div>
            ` : ''}
            
            <div class="info-row">
                <span class="label">Sesiones creadas:</span>
                <span class="value"><span class="success-badge">${data.sessionCount}</span></span>
            </div>
            
            <div class="info-row">
                <span class="label">Procesado el:</span>
                <span class="value">${data.processedAt.toLocaleString('es-ES', { timeZone: 'Europe/Madrid' })}</span>
            </div>
        </div>
        <div class="footer">
            <p>DobackSoft - Sistema de Ingesta Automática</p>
        </div>
    </div>
</body>
</html>
        `.trim();
    }

    /**
     * Generar template HTML para email de error
     */
    private generateErrorEmailTemplate(data: IngestionErrorData): string {
        return `
<!DOCTYPE html>
<html>
<head>
    <meta charset="UTF-8">
    <style>
        body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
        .container { max-width: 600px; margin: 0 auto; padding: 20px; }
        .header { background-color: #f44336; color: white; padding: 20px; border-radius: 5px 5px 0 0; }
        .content { background-color: #f9f9f9; padding: 20px; border: 1px solid #ddd; }
        .footer { background-color: #333; color: white; padding: 10px; text-align: center; border-radius: 0 0 5px 5px; font-size: 12px; }
        .info-row { margin: 10px 0; }
        .label { font-weight: bold; color: #555; }
        .value { color: #333; }
        .error-box { background-color: #ffebee; border-left: 4px solid #f44336; padding: 10px; margin: 10px 0; }
        .error-message { color: #c62828; font-weight: bold; }
    </style>
</head>
<body>
    <div class="container">
        <div class="header">
            <h2>❌ Error al Procesar Archivo</h2>
        </div>
        <div class="content">
            <p>Se ha producido un error al procesar el archivo en el sistema de ingesta automática.</p>
            
            <div class="info-row">
                <span class="label">Archivo:</span>
                <span class="value">${this.escapeHtml(data.fileName)}</span>
            </div>
            
            ${data.vehicleName ? `
            <div class="info-row">
                <span class="label">Vehículo:</span>
                <span class="value">${this.escapeHtml(data.vehicleName)}</span>
            </div>
            ` : ''}
            
            <div class="error-box">
                <div class="error-message">${this.escapeHtml(data.errorMessage)}</div>
            </div>
            
            <div class="info-row">
                <span class="label">Detectado el:</span>
                <span class="value">${data.detectedAt.toLocaleString('es-ES', { timeZone: 'Europe/Madrid' })}</span>
            </div>
        </div>
        <div class="footer">
            <p>DobackSoft - Sistema de Ingesta Automática</p>
        </div>
    </div>
</body>
</html>
        `.trim();
    }

    /**
     * Generar template HTML para email de alerta
     */
    private generateAlertEmailTemplate(data: IngestionAlertData): string {
        const severityColors = {
            'INFO': '#2196F3',
            'WARNING': '#FF9800',
            'HIGH': '#f44336',
            'CRITICAL': '#d32f2f'
        };

        const severityLabels = {
            'INFO': 'Información',
            'WARNING': 'Advertencia',
            'HIGH': 'Alta',
            'CRITICAL': 'Crítica'
        };

        return `
<!DOCTYPE html>
<html>
<head>
    <meta charset="UTF-8">
    <style>
        body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
        .container { max-width: 600px; margin: 0 auto; padding: 20px; }
        .header { background-color: ${severityColors[data.severity]}; color: white; padding: 20px; border-radius: 5px 5px 0 0; }
        .content { background-color: #f9f9f9; padding: 20px; border: 1px solid #ddd; }
        .footer { background-color: #333; color: white; padding: 10px; text-align: center; border-radius: 0 0 5px 5px; font-size: 12px; }
        .info-row { margin: 10px 0; }
        .label { font-weight: bold; color: #555; }
        .value { color: #333; }
        .alert-box { background-color: #fff3cd; border-left: 4px solid ${severityColors[data.severity]}; padding: 10px; margin: 10px 0; }
        .severity-badge { display: inline-block; background-color: ${severityColors[data.severity]}; color: white; padding: 5px 10px; border-radius: 3px; font-size: 12px; }
    </style>
</head>
<body>
    <div class="container">
        <div class="header">
            <h2>🔔 Alerta del Sistema</h2>
        </div>
        <div class="content">
            <p>Se ha generado una alerta en el sistema de ingesta automática.</p>
            
            <div class="info-row">
                <span class="label">Tipo de alerta:</span>
                <span class="value">${this.escapeHtml(data.alertType)}</span>
            </div>
            
            <div class="info-row">
                <span class="label">Severidad:</span>
                <span class="value"><span class="severity-badge">${severityLabels[data.severity]}</span></span>
            </div>
            
            ${data.vehicleName ? `
            <div class="info-row">
                <span class="label">Vehículo:</span>
                <span class="value">${this.escapeHtml(data.vehicleName)}</span>
            </div>
            ` : ''}
            
            <div class="alert-box">
                <p><strong>Mensaje:</strong></p>
                <p>${this.escapeHtml(data.message)}</p>
            </div>
        </div>
        <div class="footer">
            <p>DobackSoft - Sistema de Ingesta Automática</p>
        </div>
    </div>
</body>
</html>
        `.trim();
    }

    /**
     * Convertir HTML a texto plano
     */
    private htmlToText(html: string): string {
        return html
            .replace(/<[^>]*>/g, '')
            .replace(/&nbsp;/g, ' ')
            .replace(/&amp;/g, '&')
            .replace(/&lt;/g, '<')
            .replace(/&gt;/g, '>')
            .replace(/&quot;/g, '"')
            .trim();
    }

    /**
     * Escapar HTML para prevenir XSS
     */
    private escapeHtml(text: string): string {
        const map: Record<string, string> = {
            '&': '&amp;',
            '<': '&lt;',
            '>': '&gt;',
            '"': '&quot;',
            "'": '&#039;'
        };
        return text.replace(/[&<>"']/g, m => map[m]);
    }
}

// Exportar instancia singleton
export const emailService = new EmailService();

