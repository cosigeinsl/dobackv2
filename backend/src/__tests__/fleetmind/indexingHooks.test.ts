jest.mock('../../services/fleetmind/FleetMindQueueService', () => ({
    enqueueIndexRecord: jest.fn()
}));

import { triggerIncrementalIndex } from '../../services/fleetmind/indexingHooks';
import { enqueueIndexRecord } from '../../services/fleetmind/FleetMindQueueService';

const mockEnqueue = enqueueIndexRecord as jest.Mock;

describe('indexingHooks', () => {
    beforeEach(() => {
        jest.clearAllMocks();
    });

    describe('triggerIncrementalIndex', () => {
        it('should call enqueueIndexRecord asynchronously', (done) => {
            mockEnqueue.mockResolvedValue(undefined);

            triggerIncrementalIndex('org-1', 'SpeedViolation', 'sv-1');

            // setImmediate runs after the current event loop
            setImmediate(() => {
                expect(mockEnqueue).toHaveBeenCalledWith('org-1', 'SpeedViolation', 'sv-1');
                done();
            });
        });

        it('should not throw when enqueue fails', (done) => {
            mockEnqueue.mockRejectedValue(new Error('Redis down'));

            // Should not throw
            expect(() => {
                triggerIncrementalIndex('org-1', 'MaintenanceRecord', 'mr-1');
            }).not.toThrow();

            setImmediate(() => {
                expect(mockEnqueue).toHaveBeenCalled();
                done();
            });
        });
    });
});
