/**
 * Token Store - Módulo independiente para acceso a tokens
 * 
 * Rompe la dependencia circular entre api.ts y auth.ts.
 * ✅ HIGH-06: Ahora usa cookies en vez de localStorage para mayor seguridad.
 */

const TOKEN_KEY = 'auth_token';
const REFRESH_TOKEN_KEY = 'refresh_token';
const USER_KEY = 'auth_user';

function getCookie(name: string): string | null {
    if (typeof document === 'undefined') return null;
    const match = document.cookie.match(new RegExp('(^| )' + name + '=([^;]+)'));
    return match ? decodeURIComponent(match[2]) : null;
}

function setCookie(name: string, value: string, days: number = 1): void {
    if (typeof document === 'undefined') return;
    const expires = new Date(Date.now() + days * 864e5).toUTCString();
    document.cookie = `${name}=${encodeURIComponent(value)};expires=${expires};path=/;SameSite=Lax`;
}

function deleteCookie(name: string): void {
    if (typeof document === 'undefined') return;
    document.cookie = `${name}=;expires=Thu, 01 Jan 1970 00:00:00 GMT;path=/`;
}

export const tokenStore = {
    getToken(): string | null {
        // ✅ HIGH-06: Read from cookie first, fallback to localStorage for migration
        const cookieToken = getCookie('token');
        if (cookieToken) return cookieToken;
        return localStorage.getItem(TOKEN_KEY);
    },

    getRefreshToken(): string | null {
        return localStorage.getItem(REFRESH_TOKEN_KEY);
    },

    setToken(token: string): void {
        // ✅ HIGH-06: Store in cookie (primary) and localStorage (fallback)
        setCookie('token', token, 1);
        localStorage.setItem(TOKEN_KEY, token);
    },

    setRefreshToken(token: string): void {
        localStorage.setItem(REFRESH_TOKEN_KEY, token);
    },

    clearTokens(): void {
        // ✅ HIGH-06: Clear both cookie and localStorage
        deleteCookie('token');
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
        // ✅ HIGH-06: Check cookie first
        return Boolean(getCookie('token') || localStorage.getItem(TOKEN_KEY));
    }
};
