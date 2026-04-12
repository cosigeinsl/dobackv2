/**
 * Zod schemas for route body validation.
 * Used with validateBody middleware to prevent mass assignment
 * and ensure type safety at the API boundary.
 */
import { z } from 'zod';

// ── Organizations ──────────────────────────────────────────

export const createOrganizationSchema = z.object({
    name: z.string().min(1).max(255),
    description: z.string().max(1000).optional(),
    address: z.string().max(500).optional(),
    phone: z.string().max(50).optional(),
    email: z.string().email().optional(),
    logo: z.string().url().optional(),
    active: z.boolean().optional()
}).strict();

export const updateOrganizationSchema = createOrganizationSchema.partial();

export const createOrgUserSchema = z.object({
    email: z.string().email(),
    password: z.string().min(8).max(128),
    name: z.string().min(1).max(255),
    role: z.enum(['MANAGER', 'OPERATOR', 'VIEWER']),
    // NEVER allow ADMIN or GLOBAL_ADMIN via body — must be set by system
}).strict();

export const updateOrgConfigSchema = z.object({
    viewMode: z.enum(['NORMAL', 'ANONYMOUS']).optional(),
    anonymize: z.boolean().optional(),
    settings: z.record(z.unknown()).optional()
}).strict();

// ── Users ──────────────────────────────────────────────────

export const updateProfileSchema = z.object({
    name: z.string().min(1).max(255).optional(),
    email: z.string().email().optional(),
    phone: z.string().max(50).optional(),
    avatar: z.string().url().optional()
    // NEVER allow: role, organizationId, password (use dedicated endpoints)
}).strict();

export const updateRoleSchema = z.object({
    name: z.string().min(1).max(100),
    description: z.string().max(500).optional(),
    permissions: z.array(z.string()).optional()
}).strict();

export const updateRolePermissionsSchema = z.object({
    permissions: z.array(z.string().min(1))
}).strict();

export const createPermissionSchema = z.object({
    name: z.string().min(1).max(100),
    description: z.string().max(500).optional(),
    resource: z.string().min(1).max(100),
    action: z.string().min(1).max(50)
}).strict();

// ── Vehicles ───────────────────────────────────────────────

export const createVehicleSchema = z.object({
    name: z.string().min(1).max(100),
    model: z.string().max(100).optional(),
    licensePlate: z.string().max(20).optional(),
    brand: z.string().max(100).optional(),
    identifier: z.string().max(100).optional(),
    type: z.enum(['CAR', 'BUS', 'MOTORCYCLE', 'BRP', 'FORESTAL', 'FIRE_TRUCK', 'ESCALA', 'OTHER']).optional(),
    parkId: z.string().uuid().optional()
}).strict();

export const updateVehicleSchema = createVehicleSchema.partial().extend({
    status: z.enum(['ACTIVE', 'INACTIVE', 'MAINTENANCE']).optional(),
    active: z.boolean().optional()
}).strict();

// ── Ingestion ──────────────────────────────────────────────

export const processIngestionSchema = z.object({
    limit: z.number().int().min(1).max(10000).optional(),
    concurrency: z.number().int().min(1).max(10).optional()
}).strict();

export const purgeDataSchema = z.object({
    allOrgs: z.boolean().optional(),
    confirm: z.literal(true, { message: 'Must confirm with confirm: true' })
}).strict();

// ── Settings ───────────────────────────────────────────────

export const updatePreferencesSchema = z.object({
    theme: z.enum(['light', 'dark', 'auto']).optional(),
    language: z.enum(['es', 'en', 'fr']).optional(),
    dashboardLayout: z.string().optional(),
    notifications: z.record(z.boolean()).optional()
}).strict();

// ── Admin Commands ─────────────────────────────────────────

export const deviceCommandSchema = z.object({
    command: z.string().min(1).max(50),
    data: z.record(z.unknown()).optional()
}).strict();
