import { createHash, randomBytes } from 'crypto';

/**
 * Generates a cryptographically secure API key and its SHA-256 hash.
 * The raw key should be shown to the user ONCE and never stored in plaintext.
 */
export function generateApiKey(): { raw: string; hash: string; prefix: string } {
    const raw = `dbs_${randomBytes(24).toString('base64url')}`;
    const hash = hashApiKey(raw);
    const prefix = raw.slice(0, 8);
    return { raw, hash, prefix };
}

/**
 * Deterministic SHA-256 hash of an API key.
 * Used for storage and lookup — never store the raw key.
 */
export function hashApiKey(key: string): string {
    return createHash('sha256').update(key).digest('hex');
}
