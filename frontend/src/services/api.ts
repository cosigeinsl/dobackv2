import { API_CONFIG } from '@/config/api';
import axios, { AxiosError, AxiosHeaders, AxiosInstance, AxiosRequestConfig, AxiosResponse, InternalAxiosRequestConfig } from 'axios';
import { ApiResponse } from '../types/api.js';
import { logger } from '../utils/logger.js';
import { getCsrfTokenForRequest } from './csrfToken.js';
import { tokenStore } from './tokenStore.js';

// Lazy import de authService para operaciones que requieren lógica de negocio (refresh, logout)
// Esto rompe la dependencia circular: api.ts ya NO importa auth.ts directamente
const getAuthService = () => import('./auth.js').then(m => m.authService);

interface ExtendedAxiosRequestConfig extends AxiosRequestConfig {
    retry?: number;
    retryDelay?: number;
    __abortController?: AbortController;
}

const api = axios.create({
    baseURL: API_CONFIG.BASE_URL,
    headers: {
        'Content-Type': 'application/json'
    },
    timeout: API_CONFIG.TIMEOUTS.REQUEST,
    withCredentials: true
});

class ApiService {
    private api: AxiosInstance;
    private isRefreshing = false;
    private isRedirecting = false;
    private failedQueue: Array<{
        resolve: (value?: unknown) => void;
        reject: (reason?: unknown) => void;
        config: AxiosRequestConfig;
    }> = [];
    private requestCount = 0;
    private lastLogTime = 0;
    private readonly LOG_INTERVAL = 5000;
    private authToken: string | null = null;
    private pendingControllers = new Set<AbortController>();

    constructor() {
        this.api = api;
        this.setupInterceptors();
    }

    private shouldLog(): boolean {
        const now = Date.now();
        if (now - this.lastLogTime > this.LOG_INTERVAL) {
            this.lastLogTime = now;
            return true;
        }
        return false;
    }

    private setupInterceptors() {
        this.api.interceptors.request.use(
            async (config: ExtendedAxiosRequestConfig) => {
                this.requestCount += 1;

                // Solo login y refresh-token no llevan Bearer; refresh-profile SÍ requiere token
                const isLogin = config.url?.includes('/auth/login');
                const isRefreshToken = config.url?.includes('/auth/refresh-token') || config.url?.endsWith('/auth/refresh');
                const isRegister = config.url?.includes('/auth/register');
                const method = (config.method || 'get').toUpperCase();
                const needsCsrf =
                    ['POST', 'PUT', 'PATCH', 'DELETE'].includes(method) &&
                    !isLogin &&
                    !isRefreshToken &&
                    !isRegister;

                if (isLogin || isRefreshToken) {
                    if (config.headers) {
                        delete config.headers.Authorization;
                    }
                    config.timeout = API_CONFIG.TIMEOUTS.AUTH;
                    if (import.meta.env.DEV && this.shouldLog()) {
                        logger.info('Request configurada para auth', {
                            url: config.url,
                            method: config.method,
                            timeout: config.timeout
                        });
                    }
                    return config as InternalAxiosRequestConfig;
                }

                const applyHeader = (name: string, value: string) => {
                    if (!config.headers) {
                        config.headers = { [name]: value };
                        return;
                    }

                    if (config.headers instanceof AxiosHeaders) {
                        config.headers.set(name, value);
                        return;
                    }

                    config.headers = {
                        ...config.headers,
                        [name]: value
                    };
                };

                // ✅ Usar getAuthToken (incluye authToken en memoria + tokenStore) para evitar 401 en refresh-profile
                const token = this.getAuthToken();
                const currentUser = tokenStore.getCurrentUser();
                const organizationId = currentUser?.organizationId;

                if (token) {
                    this.authToken = token;
                    applyHeader('Authorization', `Bearer ${token}`);
                    if (import.meta.env.DEV && this.shouldLog()) {
                        logger.info('Request configurada con token', {
                            url: config.url,
                            method: config.method,
                            requestCount: this.requestCount
                        });
                    }
                } else {
                    // Solo log a nivel debug para rutas públicas (web-vitals, etc.) y evitar ruido
                    const isPublicPath = config.url?.includes('/api/observability/web-vitals') ||
                        config.url?.includes('/api/auth/login') ||
                        config.url?.includes('/api/health');
                    if (!isPublicPath && import.meta.env.DEV) {
                        logger.debug('Request sin token', { url: config.url, method: config.method });
                    }
                }

                if (organizationId) {
                    applyHeader('X-Organization-ID', String(organizationId));
                } else if (token) {
                    logger.warn('⚠️ Request autenticada sin organizationId disponible', {
                        url: config.url,
                        method: config.method
                    });
                }

                if (needsCsrf) {
                    const csrf = await getCsrfTokenForRequest();
                    if (csrf) {
                        applyHeader('X-CSRF-Token', csrf);
                    }
                }

                config.retry = config.retry ?? 0;
                config.retryDelay = config.retryDelay ?? API_CONFIG.RETRY.DELAY;

                if (!config.signal) {
                    const abortController = new AbortController();
                    config.signal = abortController.signal;
                    config.__abortController = abortController;
                    this.pendingControllers.add(abortController);
                }

                return config as InternalAxiosRequestConfig;
            },
            (error) => {
                logger.error('Error en interceptor de request', error);
                return Promise.reject(error);
            }
        );

        this.api.interceptors.response.use(
            (response: AxiosResponse) => {
                const requestConfig = response.config as ExtendedAxiosRequestConfig;
                if (requestConfig.__abortController) {
                    this.pendingControllers.delete(requestConfig.__abortController);
                }

                if (import.meta.env.DEV) {
                    // DEBUG: Log detallado para endpoints de hotspots
                    if (response.config.url?.includes('/hotspots/')) {
                        logger.info('🔍 Interceptor - Hotspots response', {
                            url: response.config.url,
                            status: response.status,
                            statusText: response.statusText,
                            hasData: !!response.data,
                            dataType: typeof response.data,
                            dataKeys: response.data ? Object.keys(response.data) : [],
                            dataIsEmpty: response.data && typeof response.data === 'object' && Object.keys(response.data).length === 0,
                            dataSuccess: (response.data as { success?: boolean })?.success,
                            fullData: JSON.stringify(response.data).substring(0, 500)
                        });
                    } else if (this.shouldLog()) {
                        logger.info('Respuesta del servidor', {
                            url: response.config.url,
                            status: response.status,
                            requestCount: this.requestCount
                        });
                    }
                }
                return response;
            },
            async (error: AxiosError) => {
                const originalRequest = error.config as ExtendedAxiosRequestConfig | undefined;
                if (originalRequest?.__abortController) {
                    this.pendingControllers.delete(originalRequest.__abortController);
                }

                if (!originalRequest) {
                    logger.error('Error sin configuracion de request', error);
                    return Promise.reject(error);
                }

                const isLoginOrRefreshToken = originalRequest.url?.includes('/auth/login') ||
                    originalRequest.url?.includes('/auth/refresh-token') ||
                    originalRequest.url?.endsWith('/auth/refresh');
                if (isLoginOrRefreshToken) {
                    if (import.meta.env.DEV && this.shouldLog()) {
                        logger.info('Error en request de auth', {
                            url: originalRequest.url,
                            status: error.response?.status
                        });
                    }
                    return Promise.reject(error);
                }

                if (error.response?.status === 401) {
                    // Nota: si no hay refresh token, evitar ciclo 401->refresh->401 y forzar re-login.
                    const authSvc = await getAuthService();
                    const hasRefreshToken = Boolean(authSvc.getRefreshToken());

                    if (!hasRefreshToken) {
                        logger.warn('401 recibido sin refresh token disponible; cerrando sesión', {
                            url: originalRequest.url
                        });
                        this.processQueue(new Error('No hay refresh token disponible'), null);
                        this.redirectToLogin();
                        return Promise.reject(error);
                    }

                    // Si ya estamos refrescando el token, encolar esta petición para procesarla después
                    if (this.isRefreshing) {
                        if (import.meta.env.DEV) {
                            logger.info('Token expirado - encolando petición mientras se refresca el token', {
                                url: originalRequest.url
                            });
                        }
                        return new Promise((resolve, reject) => {
                            this.failedQueue.push({
                                resolve,
                                reject,
                                config: originalRequest
                            });
                        });
                    }

                    // Si no estamos refrescando, iniciar el proceso de refresh
                    if (import.meta.env.DEV) logger.info('Iniciando refresh de token');
                    this.isRefreshing = true;

                    try {
                        await authSvc.refreshToken();
                        const token = this.authToken ?? tokenStore.getToken();

                        if (token) {
                            if (import.meta.env.DEV) logger.info('Token refrescado');
                            if (originalRequest.headers) {
                                originalRequest.headers.Authorization = `Bearer ${token}`;
                            } else {
                                originalRequest.headers = { Authorization: `Bearer ${token}` };
                            }
                            this.setAuthToken(token);
                            this.processQueue(null, token);
                            return this.api(originalRequest);
                        }

                        logger.error('Token no disponible despues de refresh');
                        this.processQueue(new Error('No hay token disponible'), null);
                        // Redirigir al login cuando no hay token disponible
                        this.redirectToLogin();
                        return Promise.reject(error);
                    } catch (refreshError) {
                        logger.error('Error refrescando token', refreshError);
                        this.processQueue(refreshError instanceof Error ? refreshError : new Error('Error al refrescar token'), null);
                        // Redirigir al login cuando el refresh falla
                        this.redirectToLogin();
                        return Promise.reject(refreshError);
                    } finally {
                        this.isRefreshing = false;
                    }
                }

                if (this.shouldLog() || (error.response?.status && error.response.status >= 500)) {
                    logger.error('Error en respuesta del servidor', {
                        url: originalRequest.url,
                        status: error.response?.status,
                        message: error.message,
                        requestCount: this.requestCount
                    });
                }

                return Promise.reject(error);
            }
        );
    }

    private processQueue(error: Error | null, token: string | null) {
        if (import.meta.env.DEV) {
            logger.info('Procesando cola de peticiones', {
                queueSize: this.failedQueue.length,
                hasError: Boolean(error),
                hasToken: Boolean(token)
            });
        }

        this.failedQueue.forEach((prom) => {
            if (error) {
                prom.reject(error);
                return;
            }

            if (prom.config.headers) {
                prom.config.headers.Authorization = `Bearer ${token}`;
                prom.resolve(this.api(prom.config));
            } else {
                prom.reject(new Error('Headers invalidos en request reintentado'));
            }
        });

        this.failedQueue = [];
    }

    private redirectToLogin(): void {
        // Evitar redirecciones múltiples
        if (this.isRedirecting) {
            return;
        }
        this.isRedirecting = true;

        // Limpiar tokens y estado local inmediatamente antes de redirigir
        this.removeAuthToken();

        // Intentar limpiar también en authService (sin esperar, ya que la redirección es inmediata)
        try {
            // Limpiar localStorage directamente para asegurar que se limpia el estado
            if (typeof window !== 'undefined') {
                localStorage.removeItem('auth_token');
                localStorage.removeItem('refresh_token');
                localStorage.removeItem('auth_user');
            }
        } catch (error) {
            logger.error('Error limpiando localStorage durante redireccion', error);
        }

        // Intentar logout en el backend (sin esperar, ya que redirigimos inmediatamente)
        getAuthService().then(svc => svc.logout()).catch((error) => {
            logger.warn('Error al hacer logout durante redireccion (no crítico)', error);
        });

        // Redirigir al login usando window.location para asegurar que se limpia todo el estado
        // Solo redirigir si no estamos ya en la página de login
        if (typeof window !== 'undefined' && !window.location.pathname.includes('/login')) {
            if (import.meta.env.DEV) logger.info('🔄 Redirigiendo al login por token invalido');
            // Usar window.location.href para recargar completamente la página y limpiar todo el estado.
            // Query sessionExpired=1 para que Login muestre mensaje "Tu sesión ha expirado".
            window.location.href = '/login?sessionExpired=1';
        } else {
            // Si ya estamos en login, resetear la bandera después de un tiempo
            setTimeout(() => {
                this.isRedirecting = false;
            }, 1000);
        }
    }

    setAuthToken(token: string | null): void {

        if (token) {

            this.authToken = token;

        } else {

            this.authToken = null;

        }

    }



    removeAuthToken(): void {

        this.authToken = null;

    }



    getAuthToken(): string | null {

        return this.authToken ?? tokenStore.getToken();

    }



    abortAllPendingRequests(reason = 'manual-refresh'): number {
        const controllers = Array.from(this.pendingControllers);
        controllers.forEach((controller) => controller.abort(reason));
        this.pendingControllers.clear();

        if (import.meta.env.DEV && controllers.length > 0) {
            logger.info('🛑 Solicitudes abortadas manualmente', {
                count: controllers.length,
                reason
            });
        }

        return controllers.length;
    }



    /**
     * GET que devuelve blob (para descargas). Usa el mismo interceptor que añade Bearer token.
     */
    async getBlob(url: string, config?: AxiosRequestConfig): Promise<{ ok: boolean; status: number; blob: Blob }> {
        const response = await this.api.get<Blob>(url, {
            ...config,
            responseType: 'blob'
        });
        return {
            ok: response.status >= 200 && response.status < 300,
            status: response.status,
            blob: response.data
        };
    }

    async get<T>(url: string, config?: AxiosRequestConfig): Promise<ApiResponse<T>> {
        try {
            const response = await this.api.get<ApiResponse<T>>(url, config);

            // DEBUG: Log detallado para endpoints de hotspots
            if (import.meta.env.DEV && url.includes('/hotspots/')) {
                logger.debug('🔍 apiService.get - Procesando respuesta', {
                    url,
                    status: response.status,
                    statusText: response.statusText,
                    headers: response.headers ? Object.keys(response.headers) : [],
                    contentType: response.headers?.['content-type'],
                    hasData: !!response.data,
                    dataType: typeof response.data,
                    dataKeys: response.data ? Object.keys(response.data) : [],
                    dataIsEmpty: response.data && typeof response.data === 'object' && Object.keys(response.data).length === 0,
                    dataSuccess: (response.data as { success?: boolean })?.success,
                    dataStringified: JSON.stringify(response.data).substring(0, 500),
                    willReturn: response.data
                });
            }

            // ✅ CORRECCIÓN: Verificar si response.data está vacío o es undefined
            if (!response.data || (typeof response.data === 'object' && Object.keys(response.data).length === 0)) {
                if (url.includes('/hotspots/')) {
                    logger.warn('⚠️ apiService.get - response.data está vacío o es undefined', {
                        url,
                        status: response.status,
                        data: response.data,
                        fullResponse: response
                    });
                }
            }

            return response.data;
        } catch (error: unknown) {
            // ✅ DEBUG: Log detallado de errores para hotspots
            if (url.includes('/hotspots/')) {
                const err = error as { message?: string; response?: { data?: unknown; status?: number; statusText?: string } };
                logger.error('❌ apiService.get - Error en petición', {
                    url,
                    error,
                    message: err?.message,
                    response: err?.response,
                    responseData: err?.response?.data,
                    responseStatus: err?.response?.status,
                    responseStatusText: err?.response?.statusText
                });
            }
            throw error;
        }
    }

    async post<T>(url: string, data?: unknown, config?: AxiosRequestConfig): Promise<ApiResponse<T>> {
        const response = await this.api.post<ApiResponse<T>>(url, data, config);
        return response.data;
    }

    async put<T>(url: string, data?: unknown, config?: AxiosRequestConfig): Promise<ApiResponse<T>> {
        const response = await this.api.put<ApiResponse<T>>(url, data, config);
        return response.data;
    }

    async patch<T>(url: string, data?: unknown, config?: AxiosRequestConfig): Promise<ApiResponse<T>> {
        const response = await this.api.patch<ApiResponse<T>>(url, data, config);
        return response.data;
    }

    async delete<T>(url: string, config?: AxiosRequestConfig): Promise<ApiResponse<T>> {
        const response = await this.api.delete<ApiResponse<T>>(url, config);
        if (response.status === 204) {
            return {
                success: true,
                data: {} as T
            };
        }
        return response.data;
    }

    // Métodos específicos para reportes (puerto 9998)
    async getReports<T>(url: string, config?: AxiosRequestConfig): Promise<ApiResponse<T>> {
        const reportsApi = axios.create({
            baseURL: `${API_CONFIG.BASE_URL}`,
            headers: {
                'Content-Type': 'application/json'
            },
            timeout: API_CONFIG.TIMEOUTS.REQUEST,
            withCredentials: true
        });

        // Añadir token de autorización
        const token = this.getAuthToken();
        if (token) {
            config = config || {};
            config.headers = config.headers || {};
            config.headers.Authorization = `Bearer ${token}`;
        }

        const response = await reportsApi.get<ApiResponse<T>>(url, config);
        return response.data;
    }

    async postReports<T>(url: string, data?: unknown, config?: AxiosRequestConfig): Promise<ApiResponse<T>> {
        const reportsApi = axios.create({
            baseURL: `${API_CONFIG.BASE_URL}`,
            headers: {
                'Content-Type': 'application/json'
            },
            timeout: API_CONFIG.TIMEOUTS.REQUEST,
            withCredentials: true
        });

        const token = this.getAuthToken();
        config = config || {};
        config.headers = config.headers || {};
        if (token) {
            config.headers.Authorization = `Bearer ${token}`;
        }
        const csrf = await getCsrfTokenForRequest();
        if (csrf && typeof config.headers === 'object' && !Array.isArray(config.headers)) {
            (config.headers as Record<string, string>)['X-CSRF-Token'] = csrf;
        }

        const response = await reportsApi.post<ApiResponse<T>>(url, data, config);
        return response.data;
    }
}

export const apiService = new ApiService();

export const get = apiService.get.bind(apiService);
export const post = apiService.post.bind(apiService);
export const put = apiService.put.bind(apiService);
export const del = apiService.delete.bind(apiService);
export const getReports = apiService.getReports.bind(apiService);
export const postReports = apiService.postReports.bind(apiService);

export { api };

