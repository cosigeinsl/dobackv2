import { config } from '../config/env';
import { ValidationError } from './errors';

// Validaciones de email
export const isValidEmail = (email: string): boolean => {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(email);
};

export const validateEmail = (email: string): void => {
    if (!isValidEmail(email)) {
        throw new ValidationError('Email inválido');
    }
};

// Validaciones de contraseña
export const isValidPassword = (password: string): boolean => {
    const minLength = config.security.passwordMinLength;
    const maxLength = config.security.passwordMaxLength;
    const hasUpperCase = /[A-Z]/.test(password);
    const hasLowerCase = /[a-z]/.test(password);
    const hasNumbers = /\d/.test(password);
    const hasSpecialChar = /[!@#$%^&*(),.?":{}|<>]/.test(password);

    return (
        password.length >= minLength &&
        password.length <= maxLength &&
        hasUpperCase &&
        hasLowerCase &&
        hasNumbers &&
        hasSpecialChar
    );
};

export const validatePassword = (password: string): void => {
    if (!isValidPassword(password)) {
        throw new ValidationError(
            `La contraseña debe tener entre ${config.security.passwordMinLength} y ${config.security.passwordMaxLength} caracteres, incluyendo mayúsculas, minúsculas, números y caracteres especiales`
        );
    }
};

// Validaciones de nombre
export const isValidName = (name: string): boolean => {
    const minLength = 2;
    const maxLength = 50;
    const nameRegex = /^[a-zA-ZÀ-ÿ\s'-]+$/;

    return name.length >= minLength && name.length <= maxLength && nameRegex.test(name);
};

export const validateName = (name: string): void => {
    if (!isValidName(name)) {
        throw new ValidationError(
            'El nombre debe tener entre 2 y 50 caracteres y solo puede contener letras, espacios, guiones y apóstrofes'
        );
    }
};

// Validaciones de placa de vehículo
export const isValidPlateNumber = (plate: string): boolean => {
    const plateRegex = /^[A-Z]{3}-\d{3}$/;
    return plateRegex.test(plate);
};

export const validatePlateNumber = (plate: string): void => {
    if (!isValidPlateNumber(plate)) {
        throw new ValidationError(
            'La placa debe tener el formato XXX-000 (tres letras mayúsculas, guión, tres números)'
        );
    }
};

// Validaciones de modelo de vehículo
export const isValidModel = (model: string): boolean => {
    const minLength = 2;
    const maxLength = 50;
    const modelRegex = /^[a-zA-Z0-9\s-]+$/;

    return model.length >= minLength && model.length <= maxLength && modelRegex.test(model);
};

export const validateModel = (model: string): void => {
    if (!isValidModel(model)) {
        throw new ValidationError(
            'El modelo debe tener entre 2 y 50 caracteres y solo puede contener letras, números, espacios y guiones'
        );
    }
};

// Validaciones de ID
export const isValidId = (id: string | number): boolean => {
    if (typeof id === 'string') {
        return /^\d+$/.test(id);
    }
    return Number.isInteger(id) && id > 0;
};

export const validateId = (id: string | number): void => {
    if (!isValidId(id)) {
        throw new ValidationError('ID inválido');
    }
};

// Validaciones de fecha
export const isValidDate = (date: string | Date): boolean => {
    const dateObj = new Date(date);
    return dateObj instanceof Date && !isNaN(dateObj.getTime());
};

export const validateDate = (date: string | Date): void => {
    if (!isValidDate(date)) {
        throw new ValidationError('Fecha inválida');
    }
};

// Validaciones de coordenadas
export const isValidLatitude = (lat: number): boolean => {
    return lat >= -90 && lat <= 90;
};

export const isValidLongitude = (lng: number): boolean => {
    return lng >= -180 && lng <= 180;
};

export const validateCoordinates = (lat: number, lng: number): void => {
    if (!isValidLatitude(lat)) {
        throw new ValidationError('Latitud inválida');
    }
    if (!isValidLongitude(lng)) {
        throw new ValidationError('Longitud inválida');
    }
};

// Validaciones de telemetría
export const isValidTelemetryData = (data: unknown): boolean => {
    if (typeof data !== 'object' || data === null) return false;
    const d = data as Record<string, unknown>;
    return (
        typeof d.latitude === 'number' &&
        typeof d.longitude === 'number' &&
        typeof d.speed === 'number' &&
        typeof d.acceleration === 'number' &&
        typeof d.temperature === 'number' &&
        typeof d.batteryLevel === 'number' &&
        isValidLatitude(d.latitude) &&
        isValidLongitude(d.longitude) &&
        d.speed >= 0 &&
        d.acceleration >= -10 &&
        d.acceleration <= 10 &&
        d.temperature >= -50 &&
        d.temperature <= 100 &&
        d.batteryLevel >= 0 &&
        d.batteryLevel <= 100
    );
};

export const validateTelemetryData = (data: unknown): void => {
    if (!isValidTelemetryData(data)) {
        throw new ValidationError('Datos de telemetría inválidos');
    }
};

// Validaciones de reglas
export const isValidRule = (rule: unknown): boolean => {
    if (typeof rule !== 'object' || rule === null) return false;
    const r = rule as Record<string, unknown>;
    return (
        typeof r.name === 'string' &&
        typeof r.description === 'string' &&
        typeof r.metric === 'string' &&
        typeof r.threshold === 'number' &&
        typeof r.condition === 'string' &&
        typeof r.action === 'string' &&
        r.name.length >= 2 &&
        r.name.length <= 50 &&
        r.description.length >= 2 &&
        r.description.length <= 200 &&
        ['ltr', 'speed', 'acceleration', 'temperature', 'batteryLevel'].includes(r.metric) &&
        ['>', '<', '>=', '<=', '==', '!='].includes(r.condition) &&
        r.action.length >= 2 &&
        r.action.length <= 100
    );
};

export const validateRule = (rule: unknown): void => {
    if (!isValidRule(rule)) {
        throw new ValidationError('Regla inválida');
    }
};

// Validaciones de organización
export const isValidOrganization = (org: unknown): boolean => {
    if (typeof org !== 'object' || org === null) return false;
    const o = org as Record<string, unknown>;
    return (
        typeof o.name === 'string' &&
        typeof o.description === 'string' &&
        o.name.length >= 2 &&
        o.name.length <= 100 &&
        o.description.length >= 2 &&
        o.description.length <= 500
    );
};

export const validateOrganization = (org: unknown): void => {
    if (!isValidOrganization(org)) {
        throw new ValidationError('Datos de organización inválidos');
    }
};

// Validaciones de usuario
export const isValidUser = (user: unknown): boolean => {
    if (typeof user !== 'object' || user === null) return false;
    const u = user as Record<string, unknown>;
    return (
        typeof u.email === 'string' &&
        typeof u.name === 'string' &&
        typeof u.role === 'string' &&
        isValidEmail(u.email) &&
        isValidName(u.name) &&
        ['ADMIN', 'OPERATOR', 'VIEWER'].includes(u.role)
    );
};

export const validateUser = (user: unknown): void => {
    if (!isValidUser(user)) {
        throw new ValidationError('Datos de usuario inválidos');
    }
};

// Validaciones de vehículo
export const isValidVehicle = (vehicle: unknown): boolean => {
    if (typeof vehicle !== 'object' || vehicle === null) return false;
    const v = vehicle as Record<string, unknown>;
    return (
        typeof v.name === 'string' &&
        typeof v.model === 'string' &&
        typeof v.plateNumber === 'string' &&
        typeof v.status === 'string' &&
        isValidName(v.name) &&
        isValidModel(v.model) &&
        isValidPlateNumber(v.plateNumber) &&
        ['ACTIVE', 'INACTIVE', 'MAINTENANCE'].includes(v.status)
    );
};

export const validateVehicle = (vehicle: unknown): void => {
    if (!isValidVehicle(vehicle)) {
        throw new ValidationError('Datos de vehículo inválidos');
    }
};
