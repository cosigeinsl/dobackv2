import { randomUUID } from 'crypto';

/**
 * Generate a secure random ID using crypto.randomUUID()
 * Replaces Math.random() for ID generation
 */
export function generateSecureId(prefix?: string): string {
    const id = randomUUID();
    return prefix ? `${prefix}_${id}` : id;
}

/**
 * Generate a short secure ID (first 8 characters of UUID)
 */
export function generateShortId(prefix?: string): string {
    const id = randomUUID().replace(/-/g, '').substring(0, 8);
    return prefix ? `${prefix}_${id}` : id;
}
