import { describe, it, expect, vi } from 'vitest';

vi.mock('../../utils/logger', () => ({
    logger: { error: vi.fn(), info: vi.fn(), warn: vi.fn() }
}));

vi.mock('../../api/admin', () => ({
    AdminAPI: {
        getAdminStats: vi.fn().mockResolvedValue({}),
        getOrganizations: vi.fn().mockResolvedValue([]),
        getUsers: vi.fn().mockResolvedValue([]),
        getVehicles: vi.fn().mockResolvedValue([])
    }
}));

vi.mock('../../contexts/AuthContext', () => ({
    useAuth: vi.fn(() => ({ user: { id: '1', name: 'Test', role: 'ADMIN' } }))
}));

describe('DeveloperDashboard Component', () => {
    it('el módulo debeexportar un componente válido', async () => {
        const module = await import('../DeveloperDashboard');
        expect(module.default).toBeDefined();
        expect(typeof module.default).toBe('function');
    });
});