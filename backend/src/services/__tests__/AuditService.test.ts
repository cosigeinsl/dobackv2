import { AuditService } from '../AuditService';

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

describe('AuditService', () => {
    let service: AuditService;

    beforeEach(() => {
        service = new AuditService();
        jest.clearAllMocks();
    });

    describe('logActivity', () => {
        it('should log an audit activity', async () => {
            // Arrange
            const userId = 'user-1';
            const action = 'FILE_UPLOAD';
            const description = 'Test audit log';

            // Act
            await service.logActivity(userId, action, description);

            // Assert
            expect(logger.debug).toHaveBeenCalledWith(
                'AuditService.logActivity (stub)',
                { userId, action, description }
            );
        });

        it('should log activity without description', async () => {
            // Arrange
            const userId = 'user-1';
            const action = 'USER_LOGIN';

            // Act
            await service.logActivity(userId, action);

            // Assert
            expect(logger.debug).toHaveBeenCalledWith(
                'AuditService.logActivity (stub)',
                { userId, action, description: undefined }
            );
        });
    });
});
