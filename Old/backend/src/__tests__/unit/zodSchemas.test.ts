/**
 * Tests for Zod body validation schemas — prevents mass assignment,
 * ensures type safety at the API boundary.
 */
import {
    createOrgUserSchema,
    createVehicleSchema,
    updateVehicleSchema,
    createOrganizationSchema,
    processIngestionSchema,
    purgeDataSchema,
    createGeofenceAPISchema,
    checkVehicleGeofenceSchema,
    createParkSchema,
    deviceCommandSchema
} from '../../middleware/schemas';

describe('createOrgUserSchema', () => {
    it('accepts valid user with allowed role', () => {
        const result = createOrgUserSchema.safeParse({
            email: 'test@example.com',
            password: 'securepass123',
            name: 'Test User',
            role: 'MANAGER'
        });
        expect(result.success).toBe(true);
    });

    it('rejects ADMIN role (mass assignment prevention)', () => {
        const result = createOrgUserSchema.safeParse({
            email: 'test@example.com',
            password: 'securepass123',
            name: 'Test User',
            role: 'ADMIN'
        });
        expect(result.success).toBe(false);
    });

    it('rejects GLOBAL_ADMIN role', () => {
        const result = createOrgUserSchema.safeParse({
            email: 'test@example.com',
            password: 'securepass123',
            name: 'Test User',
            role: 'GLOBAL_ADMIN'
        });
        expect(result.success).toBe(false);
    });

    it('strips extra fields with .strict()', () => {
        const result = createOrgUserSchema.safeParse({
            email: 'test@example.com',
            password: 'securepass123',
            name: 'Test User',
            role: 'OPERATOR',
            organizationId: 'injected-org-id',
            isAdmin: true
        });
        expect(result.success).toBe(false); // strict rejects unknown fields
    });

    it('rejects short password', () => {
        const result = createOrgUserSchema.safeParse({
            email: 'test@example.com',
            password: '123',
            name: 'Test User',
            role: 'VIEWER'
        });
        expect(result.success).toBe(false);
    });
});

describe('createVehicleSchema', () => {
    it('accepts valid vehicle', () => {
        const result = createVehicleSchema.safeParse({
            name: '11.11',
            model: 'BRP Alcobendas',
            licensePlate: '0696MXZ',
            type: 'BRP'
        });
        expect(result.success).toBe(true);
    });

    it('rejects unknown fields', () => {
        const result = createVehicleSchema.safeParse({
            name: '11.11',
            organizationId: 'injected'
        });
        expect(result.success).toBe(false);
    });

    it('rejects empty name', () => {
        const result = createVehicleSchema.safeParse({ name: '' });
        expect(result.success).toBe(false);
    });
});

describe('updateVehicleSchema', () => {
    it('accepts partial update', () => {
        const result = updateVehicleSchema.safeParse({ status: 'ACTIVE' });
        expect(result.success).toBe(true);
    });

    it('rejects invalid status', () => {
        const result = updateVehicleSchema.safeParse({ status: 'HACKED' });
        expect(result.success).toBe(false);
    });
});

describe('purgeDataSchema', () => {
    it('requires confirm: true', () => {
        const result = purgeDataSchema.safeParse({ allOrgs: true });
        expect(result.success).toBe(false);
    });

    it('accepts with confirm: true', () => {
        const result = purgeDataSchema.safeParse({ allOrgs: true, confirm: true });
        expect(result.success).toBe(true);
    });
});

describe('checkVehicleGeofenceSchema', () => {
    it('validates GPS coordinates', () => {
        const valid = checkVehicleGeofenceSchema.safeParse({
            vehicleId: '550e8400-e29b-41d4-a716-446655440000',
            lat: 40.4168,
            lon: -3.7038
        });
        expect(valid.success).toBe(true);

        const invalidLat = checkVehicleGeofenceSchema.safeParse({
            vehicleId: '550e8400-e29b-41d4-a716-446655440000',
            lat: 200,
            lon: -3.7038
        });
        expect(invalidLat.success).toBe(false);
    });
});

describe('processIngestionSchema', () => {
    it('accepts valid concurrency', () => {
        const result = processIngestionSchema.safeParse({ concurrency: 4 });
        expect(result.success).toBe(true);
    });

    it('rejects concurrency > 10', () => {
        const result = processIngestionSchema.safeParse({ concurrency: 100 });
        expect(result.success).toBe(false);
    });
});

describe('createOrganizationSchema', () => {
    it('strips unknown fields', () => {
        const result = createOrganizationSchema.safeParse({
            name: 'CMadrid',
            secret_field: 'injected'
        });
        expect(result.success).toBe(false); // strict mode
    });
});
