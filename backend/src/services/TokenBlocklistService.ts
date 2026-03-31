import { redisService } from './redisService';
import { logger } from '../utils/logger';

const BLOCKLIST_PREFIX = 'token:blocked:';

/**
 * Token blocklist using Redis with automatic expiry.
 * When a user logs out, their token is added to the blocklist
 * with a TTL matching the token's remaining lifetime.
 */
export class TokenBlocklistService {
    /**
     * Add a token to the blocklist. TTL should match token's remaining lifetime.
     */
    static async block(jti: string, ttlSeconds: number): Promise<void> {
        const key = `${BLOCKLIST_PREFIX}${jti}`;
        const stored = await redisService.set(key, true, { ttl: ttlSeconds });
        if (stored) {
            logger.info('Token blocked', { jti, ttlSeconds });
        }
    }

    /**
     * Check if a token has been revoked.
     * Returns true if the token is blocked (should be rejected).
     */
    static async isBlocked(jti: string): Promise<boolean> {
        const key = `${BLOCKLIST_PREFIX}${jti}`;
        const result = await redisService.get<boolean>(key);
        return result === true;
    }

    /**
     * Block all tokens for a user by storing a "revoked-before" timestamp.
     * Any token issued before this timestamp should be rejected.
     */
    static async blockAllForUser(userId: string, ttlSeconds: number = 86400): Promise<void> {
        const key = `${BLOCKLIST_PREFIX}user:${userId}`;
        await redisService.set(key, Date.now(), { ttl: ttlSeconds });
        logger.info('All tokens blocked for user', { userId });
    }

    /**
     * Check if a user's tokens have been globally revoked.
     * Returns true if the token was issued before the revocation timestamp.
     */
    static async isUserBlocked(userId: string, tokenIssuedAt: number): Promise<boolean> {
        const key = `${BLOCKLIST_PREFIX}user:${userId}`;
        const revokedBefore = await redisService.get<number>(key);
        if (revokedBefore === null) return false;
        return tokenIssuedAt * 1000 < revokedBefore;
    }
}
