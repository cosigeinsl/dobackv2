/**
 * Token Store - Módulo independiente para acceso a tokens
 * 
 * Rompe la dependencia circular entre api.ts y auth.ts.
 * Solo accede a localStorage directamente, sin depender de otros servicios.
 */

const TOKEN_KEY = 'auth_token';
const REFRESH_TOKEN_KEY = 'refresh_token';
const USER_KEY = 'auth_user';

export const tokenStore = {
    getToken(): string | null {
        return localStorage.getItem(TOKEN_KEY);
    },

    getRefreshToken(): string | null {
        return localStorage.getItem(REFRESH_TOKEN_KEY);
    },

    setToken(token: string): void {
        localStorage.setItem(TOKEN_KEY, token);
    },

    setRefreshToken(token: string): void {
        localStorage.setItem(REFRESH_TOKEN_KEY, token);
    },

    clearTokens(): void {
        localStorage.removeItem(TOKEN_KEY);
        localStorage.removeItem(REFRESH_TOKEN_KEY);
        localStorage.removeItem(USER_KEY);
    },

    getCurrentUser(): Record<string, unknown> | null {
        const userStr = localStorage.getItem(USER_KEY);
        if (!userStr) return null;
        try {
            return JSON.parse(userStr);
        } catch {
            return null;
        }
    },

    setUser(user: Record<string, unknown>): void {
        localStorage.setItem(USER_KEY, JSON.stringify(user));
    },

    hasTokens(): boolean {
        return Boolean(localStorage.getItem(TOKEN_KEY));
    }
};
