import { UserRole } from './auth';
import { VehicleStatus, VehicleType } from './enums';

// Alineado con Prisma: ids string (UUID), sin description en Organization
export interface Organization {
    id: string;
    name: string;
    apiKey?: string;
    createdAt: Date;
    updatedAt: Date;
}

export interface User {
    id: string;
    email: string;
    name: string;
    password: string;
    role: UserRole;
    organizationId: string | null;
    status?: string;
    lastLoginAt?: Date | null;
    createdAt: Date;
    updatedAt: Date;
}

// Alineado con Prisma: licensePlate, active, identifier
export interface Vehicle {
    id: string;
    name: string;
    model: string;
    licensePlate: string;
    identifier?: string;
    type: VehicleType;
    status: VehicleStatus;
    organizationId: string;
    createdAt: Date;
    updatedAt: Date;
}

export interface Session {
    id: string;
    startTime: Date;
    endTime: Date | null;
    status: string;
    vehicleId: string;
    createdAt: Date;
    updatedAt: Date;
}

// Event en Prisma no tiene description/vehicleId/severity en raíz; van en data/displayData
export interface Event {
    id: string;
    type: string;
    organizationId: string;
    timestamp: Date;
    data: Record<string, unknown>;
    displayData?: Record<string, unknown>;
    createdAt: Date;
    updatedAt: Date;
}

export interface Telemetry {
    id: string;
    latitude: number;
    longitude: number;
    speed: number;
    sessionId: string;
    vehicleId: string;
    createdAt: Date;
    updatedAt: Date;
}

export interface Rule {
    id: string;
    name: string;
    description: string;
    organizationId: string;
    vehicleId: string | null;
    isActive: boolean;
    createdAt: Date;
    updatedAt: Date;
}

export interface Alarm {
    id: string;
    type: string;
    severity: string;
    status: string;
    vehicleId: string;
    organizationId: string;
    createdAt: Date;
    updatedAt: Date;
}

export interface MaintenanceRequest {
    id: string;
    type: string;
    status: string;
    description: string;
    vehicleId: string;
    organizationId: string;
    createdAt: Date;
    updatedAt: Date;
}

export interface AuditLog {
    id: string;
    action: string;
    entity: string;
    entityId: string;
    userId: string;
    organizationId: string;
    details: unknown;
    createdAt: Date;
}

export interface Migration {
    id: string;
    name: string;
    executedAt: Date;
}

// Interfaz para la respuesta de la base de datos
export interface DatabaseResponse<T> {
    success: boolean;
    data?: T;
    error?: string;
}

// Interfaz para la paginación
export interface PaginationParams {
    page: number;
    limit: number;
    sortBy?: string;
    sortOrder?: 'asc' | 'desc';
}

// Interfaz para la respuesta paginada
export interface PaginatedResponse<T> {
    data: T[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
}

// Interfaz para los filtros de búsqueda
export interface SearchFilters {
    [key: string]: unknown;
}

// Interfaz para las opciones de consulta
export interface QueryOptions {
    filters?: SearchFilters;
    pagination?: PaginationParams;
    include?: string[];
    select?: string[];
}

// Interfaz para el resultado de la consulta
export interface QueryResult<T> {
    data: T[];
    total: number;
    page?: number;
    limit?: number;
    totalPages?: number;
}

// Interfaz para el error de la base de datos
export interface DatabaseError {
    code: string;
    message: string;
    details?: unknown;
}

// Interfaz para la transacción
export interface Transaction {
    commit(): Promise<void>;
    rollback(): Promise<void>;
}

// Interfaz para el cliente de la base de datos
export interface DatabaseClient {
    connect(): Promise<void>;
    disconnect(): Promise<void>;
    transaction<T>(callback: (transaction: Transaction) => Promise<T>): Promise<T>;
    query<T>(sql: string, params?: unknown[]): Promise<T[]>;
    execute(sql: string, params?: unknown[]): Promise<void>;
    beginTransaction(): Promise<Transaction>;
    commitTransaction(transaction: Transaction): Promise<void>;
    rollbackTransaction(transaction: Transaction): Promise<void>;
}
