import type { AxiosError } from 'axios';

type ApiErrBody = {
    message?: string;
    error?: string;
    code?: string;
    /** Backend upload paths: Zod flatten `issues`, multer meta, etc. */
    details?: unknown;
};

type ZodFlatIssue = {
    path?: unknown;
    message?: string;
    code?: string;
};

function appendCode(msg: string, code: string | undefined): string {
    const m = msg.trim() || 'Error';
    return code ? `${m} [${code}]` : m;
}

/** Añade detalle visible (issues Zod, límites Multer) cuando el backend envía `details`. */
function formatUploadDetails(details: unknown): string {
    if (details === null || details === undefined) {
        return '';
    }
    if (typeof details === 'string') {
        const t = details.trim();
        return t ? `\n\n${t}` : '';
    }
    if (typeof details !== 'object') {
        return '';
    }
    const d = details as Record<string, unknown>;
    const lines: string[] = [];

    const issues = d.issues;
    if (Array.isArray(issues)) {
        for (const item of issues) {
            if (!item || typeof item !== 'object') {
                continue;
            }
            const z = item as ZodFlatIssue;
            const msg = typeof z.message === 'string' ? z.message.trim() : '';
            if (!msg) {
                continue;
            }
            let pathStr = '';
            if (Array.isArray(z.path)) {
                pathStr = z.path
                    .filter((p): p is string | number => p !== null && p !== undefined && p !== '')
                    .map(String)
                    .join('.');
            }
            lines.push(pathStr ? `${pathStr}: ${msg}` : msg);
        }
    }

    if (typeof d.multerCode === 'string' && d.multerCode.trim()) {
        lines.push(`Multer: ${d.multerCode.trim()}`);
    }
    if (typeof d.totalMb === 'number' && typeof d.limitMb === 'number') {
        lines.push(`Tamaño: ${d.totalMb} MB / límite ${d.limitMb} MB`);
    }

    if (lines.length === 0) {
        return '';
    }
    return `\n\n${lines.map((l) => `• ${l}`).join('\n')}`;
}

/** Mensaje legible desde cuerpo JSON de error (subidas unificadas / mass / sesión). */
export function formatUploadApiErrorBody(data: ApiErrBody | null | undefined, fallback: string): string {
    if (!data || typeof data !== 'object') {
        return fallback;
    }
    const msg =
        (typeof data.message === 'string' && data.message.trim()) ||
        (typeof data.error === 'string' && data.error.trim()) ||
        fallback;
    const base = appendCode(msg, typeof data.code === 'string' ? data.code : undefined);
    return base + formatUploadDetails(data.details);
}

/** Desde respuesta Axios 4xx/5xx tras apiService.post (lanza). */
export function formatUploadApiAxiosError(err: unknown, fallback: string): string {
    const ax = err as AxiosError<ApiErrBody>;
    const d = ax.response?.data;
    if (d && typeof d === 'object') {
        return formatUploadApiErrorBody(d, fallback);
    }
    if (err instanceof Error && err.message) {
        return err.message;
    }
    return fallback;
}
