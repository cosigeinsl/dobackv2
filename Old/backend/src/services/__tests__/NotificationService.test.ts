import { Event } from '@prisma/client';
import { NotificationService } from '../NotificationService';

// Mock del logger
jest.mock('../../utils/logger', () => ({
    logger: {
        info: jest.fn(),
        error: jest.fn(),
        warn: jest.fn(),
        debug: jest.fn()
    }
}));

import { logger } from '../../utils/logger';

describe('NotificationService', () => {
    let service: NotificationService;

    beforeEach(() => {
        service = new NotificationService();
        jest.clearAllMocks();
    });

    describe('sendNotification', () => {
        it('should log notification for critical event', async () => {
            // Arrange
            const event: Event = {
                id: '1',
                type: 'stability',
                severity: 'critical',
                message: 'Critical stability issue detected',
                timestamp: new Date(),
                status: 'ACTIVE',
                vehicleId: '1',
                sessionId: '1',
                organizationId: '1',
                createdAt: new Date(),
                updatedAt: new Date()
            } as Event;

            // Act
            await service.sendNotification(event);

            // Assert - El servicio solo loguea, no envía emails
            expect(logger.info).toHaveBeenCalledWith('Notificación recibida', { event });
        });

        it('should log notification for error event', async () => {
            // Arrange
            const event: Event = {
                id: '1',
                type: 'system',
                severity: 'error',
                message: 'System error detected',
                timestamp: new Date(),
                status: 'ACTIVE',
                vehicleId: '1',
                sessionId: '1',
                organizationId: '1',
                createdAt: new Date(),
                updatedAt: new Date()
            } as Event;

            // Act
            await service.sendNotification(event);

            // Assert
            expect(logger.info).toHaveBeenCalledWith('Notificación recibida', { event });
        });

        it('should log notification for warning event', async () => {
            // Arrange
            const event: Event = {
                id: '1',
                type: 'stability',
                severity: 'warning',
                message: 'Warning: High load transfer detected',
                timestamp: new Date(),
                status: 'ACTIVE',
                vehicleId: '1',
                sessionId: '1',
                organizationId: '1',
                createdAt: new Date(),
                updatedAt: new Date()
            } as Event;

            // Act
            await service.sendNotification(event);

            // Assert
            expect(logger.info).toHaveBeenCalledWith('Notificación recibida', { event });
        });
    });

    describe('sendCriticalAlert', () => {
        it('should log critical alert', async () => {
            // Arrange
            const notification = {
                title: 'Critical Alert',
                message: 'Critical stability issue detected',
                data: {
                    type: 'stability',
                    timestamp: new Date().toISOString(),
                    metrics: {
                        ltr: 0.9,
                        ssf: 1.1,
                        drs: 0.8,
                        rsc: 0.9
                    }
                }
            };

            // Act
            await service.sendCriticalAlert(notification);

            // Assert
            expect(logger.info).toHaveBeenCalledWith('Alerta crítica enviada', { notification });
        });

        it('should handle missing data in critical alert', async () => {
            // Arrange
            const notification = {
                title: 'Critical Alert',
                message: 'Critical stability issue detected',
                data: {}
            };

            // Act
            await service.sendCriticalAlert(notification);

            // Assert
            expect(logger.info).toHaveBeenCalledWith('Alerta crítica enviada', { notification });
        });
    });

    describe('sendWarning', () => {
        it('should log warning notification', async () => {
            // Arrange
            const notification = {
                title: 'Warning',
                message: 'High load transfer detected',
                data: {
                    type: 'stability',
                    timestamp: new Date().toISOString(),
                    metrics: {
                        ltr: 0.7,
                        ssf: 1.3,
                        drs: 1.1,
                        rsc: 1.1
                    }
                }
            };

            // Act
            await service.sendWarning(notification);

            // Assert
            expect(logger.info).toHaveBeenCalledWith('Warning enviada', { notification });
        });

        it('should handle missing data in warning', async () => {
            // Arrange
            const notification = {
                title: 'Warning',
                message: 'High load transfer detected',
                data: {}
            };

            // Act
            await service.sendWarning(notification);

            // Assert
            expect(logger.info).toHaveBeenCalledWith('Warning enviada', { notification });
        });
    });

    describe('sendInfo', () => {
        it('should log info notification', async () => {
            // Arrange
            const notification = {
                title: 'Information',
                message: 'Session completed successfully',
                data: {
                    type: 'session',
                    timestamp: new Date().toISOString(),
                    sessionId: 'test-session-id'
                }
            };

            // Act
            await service.sendInfo(notification);

            // Assert
            expect(logger.info).toHaveBeenCalledWith('Info enviada', { notification });
        });

        it('should handle missing data in info notification', async () => {
            // Arrange
            const notification = {
                title: 'Information',
                message: 'Session completed successfully',
                data: {}
            };

            // Act
            await service.sendInfo(notification);

            // Assert
            expect(logger.info).toHaveBeenCalledWith('Info enviada', { notification });
        });
    });
});
