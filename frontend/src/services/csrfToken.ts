import { API_CONFIG } from '@/config/api';

type CsrfState = 'unknown' | 'off' | { token: string };

let state: CsrfState = 'unknown';

/** Tras login/logout el identificador de sesión CSRF puede cambiar. */
export function invalidateCsrfToken(): void {
    state = 'unknown';
}

function csrfTokenUrl(): string {
    const base = API_CONFIG.BASE_URL.replace(/\/$/, '');
    if (base) {
        return `${base}/api/csrf-token`;
    }
    if (typeof window !== 'undefined') {
        return `${window.location.origin}/api/csrf-token`;
    }
    return 'http://localhost:9998/api/csrf-token';
}

/**
 * Obtiene token CSRF si el backend lo exige (producción). Cache en memoria hasta invalidate.
 */
export async function getCsrfTokenForRequest(): Promise<string | null> {
    if (state === 'off') {
        return null;
    }
    if (typeof state === 'object' && 'token' in state) {
        return state.token;
    }

    try {
        const res = await fetch(csrfTokenUrl(), { credentials: 'include' });
        if (!res.ok) {
            return null;
        }
        const data = (await res.json()) as { csrfToken?: string | null; enabled?: boolean };
        if (!data.enabled) {
            state = 'off';
            return null;
        }
        if (!data.csrfToken) {
            return null;
        }
        state = { token: data.csrfToken };
        return data.csrfToken;
    } catch {
        return null;
    }
}
