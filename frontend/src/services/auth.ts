import type { AxiosError } from 'axios';
import { AuthResponse, BackendResponse, RegisterPayload, User, UserRole } from '../types/auth';
import { logger } from '../utils/logger';
import { apiService, post } from './api';
import { invalidateCsrfToken } from './csrfToken';

interface LoginResponse {
  access_token: string;
  refresh_token: string;
  user: User;
}

interface RefreshResponse {
  access_token: string;
  refresh_token: string;
  user: User;
}

class AuthService {
  private readonly TOKEN_KEY = 'auth_token';
  private readonly REFRESH_TOKEN_KEY = 'refresh_token';
  private readonly USER_KEY = 'auth_user';
  private isRefreshing = false;
  private refreshPromise: Promise<void> | null = null;
  private currentUser: User | null = null;
  private isInitialized = false;

  constructor() {
    this.initialize();
  }

  private initialize() {
    try {
      const userStr = localStorage.getItem(this.USER_KEY);
      if (userStr) {
        this.currentUser = JSON.parse(userStr) as User;
      }
      // No llamar apiService aquí: evita dependencia circular (api.ts importa authService).
      // AuthContext configura el token en apiService al arrancar.
      this.isInitialized = true;
    } catch (error) {
      logger.error('Error al inicializar AuthService', error);
      this.clearAuth(true);
    }
  }

  private setUser(user: User) {
    this.currentUser = user;
    localStorage.setItem(this.USER_KEY, JSON.stringify(user));
  }

  private clearAuth(deferApiService = false) {
    invalidateCsrfToken();
    localStorage.removeItem(this.TOKEN_KEY);
    localStorage.removeItem(this.REFRESH_TOKEN_KEY);
    localStorage.removeItem(this.USER_KEY);
    this.currentUser = null;
    this.isInitialized = true;
    // Diferir removeAuthToken para evitar uso de apiService durante carga (dependencia circular)
    if (deferApiService) {
      setTimeout(() => { try { apiService.removeAuthToken(); } catch { /* api puede no estar listo */ } }, 0);
    } else {
      apiService.removeAuthToken();
    }
  }

  private buildRegisterPayload(payload: RegisterPayload) {
    const baseName =
      payload.name ??
      payload.companyName ??
      payload.company_name ??
      (payload.email.includes('@') ? payload.email.split('@')[0] : payload.email);

    const body: Record<string, unknown> = {
      email: payload.email,
      password: payload.password,
      name: baseName,
    };

    const company = payload.company_name ?? payload.companyName;
    if (company) {
      body.company_name = company;
    }

    if (payload.organizationId) {
      body.organizationId = payload.organizationId;
    }

    if (payload.role) {
      body.role = payload.role;
    }

    return body;
  }

  private persistSession(tokens: { access: string; refresh: string }, user: User) {
    invalidateCsrfToken();
    this.setToken(tokens.access);
    this.setRefreshToken(tokens.refresh);
    this.setUser(user);
    apiService.setAuthToken(tokens.access);
    this.isInitialized = true;
  }

  async login(email: string, password: string): Promise<AuthResponse> {
    logger.info('Iniciando login', { email });
    try {
      const response = await post<LoginResponse | BackendResponse<LoginResponse>>('/api/auth/login', {
        email,
        password,
      });

      // Soportar ambos formatos: directo o con wrapper {success, data}
      const raw = response as BackendResponse<LoginResponse> & LoginResponse;
      let loginData: LoginResponse;
      if (raw.access_token) {
        loginData = raw as LoginResponse;
      } else if (raw.data && (raw.data as LoginResponse).access_token) {
        loginData = raw.data as LoginResponse;
      } else {
        throw new Error((raw as BackendResponse<LoginResponse>).error || 'Error en la respuesta del servidor');
      }

      const { access_token, refresh_token, user } = loginData;
      if (!access_token || !refresh_token) {
        throw new Error('Tokens no recibidos del servidor');
      }

      this.persistSession({ access: access_token, refresh: refresh_token }, user);

      logger.info('Autenticacion establecida', {
        hasAccessToken: true,
        hasRefreshToken: true,
      });

      return {
        accessToken: access_token,
        refreshToken: refresh_token,
        user,
      };
    } catch (error) {
      logger.error('Error en login', error);
      this.clearAuth();
      throw error instanceof Error ? error : new Error('Error en login');
    }
  }

  async register(payload: RegisterPayload): Promise<AuthResponse> {
    logger.info('Iniciando registro de usuario', { email: payload.email });
    try {
      const requestBody = this.buildRegisterPayload(payload);
      const response = await post<BackendResponse<LoginResponse>>('/api/auth/register', requestBody);

      if (!response.success || !response.data) {
        throw new Error(response.error || 'Error en la respuesta del servidor');
      }

      const inner = response.data as BackendResponse<LoginResponse>;
      const loginData = inner.data ?? (response.data as unknown as LoginResponse);
      const { access_token, refresh_token, user } = loginData;
      if (!access_token || !refresh_token) {
        throw new Error('Tokens no recibidos del servidor');
      }

      this.persistSession({ access: access_token, refresh: refresh_token }, user);

      logger.info('Usuario registrado y autenticado correctamente');

      return {
        accessToken: access_token,
        refreshToken: refresh_token,
        user,
      };
    } catch (error) {
      logger.error('Error en registro', error);
      this.clearAuth();
      const ax = error as AxiosError<{ error?: string; message?: string }>;
      const serverMsg = ax.response?.data?.error || ax.response?.data?.message;
      throw new Error(serverMsg || (error instanceof Error ? error.message : 'Error en registro'));
    }
  }

  async logout(): Promise<void> {
    const hadToken = Boolean(this.getToken() || this.getRefreshToken());
    try {
      // Solo llamar al backend si tenemos sesión que invalidar; evita 401 en redirect por token expirado
      if (hadToken) {
        await post('/api/auth/logout');
      }
    } catch (error) {
      logger.warn('Error cerrando sesion en el backend', error);
    } finally {
      this.clearAuth();
      logger.info('Autenticacion limpiada');
    }
  }

  async refreshToken(): Promise<void> {
    if (this.isRefreshing && this.refreshPromise) {
      return this.refreshPromise;
    }

    this.isRefreshing = true;
    this.refreshPromise = (async () => {
      try {
        const refreshToken = this.getRefreshToken();
        if (!refreshToken) {
          logger.warn('No hay refresh token disponible');
          this.clearAuth();
          throw new Error('No hay refresh token');
        }

        const response = await post<BackendResponse<RefreshResponse>>('/api/auth/refresh-token', {
          refresh_token: refreshToken,
        });

        if (!response.success || !response.data) {
          throw new Error(response.error || 'Error al refrescar token');
        }

        const innerRefresh = response.data as BackendResponse<RefreshResponse>;
        const refreshData = innerRefresh.data ?? (response.data as unknown as RefreshResponse);
        const { access_token, refresh_token, user } = refreshData;
        if (!access_token || !refresh_token) {
          throw new Error('Tokens no recibidos al refrescar');
        }

        this.persistSession({ access: access_token, refresh: refresh_token }, user);
        this.currentUser = user;

        logger.info('Token refrescado correctamente');
      } catch (error) {
        logger.error('Error al refrescar token', error);
        this.clearAuth();
        throw error instanceof Error ? error : new Error('Error al refrescar token');
      } finally {
        this.isRefreshing = false;
        this.refreshPromise = null;
      }
    })();

    return this.refreshPromise;
  }

  async verifyToken(): Promise<{ success: boolean; message?: string }> {
    try {
      const token = this.getToken();
      if (!token) {
        return { success: false, message: 'No hay token disponible' };
      }

      const response = await post<BackendResponse<{ valid: boolean }>>('/api/auth/verify', {});

      if (response.success && (response.data as { valid?: boolean })?.valid) {
        return { success: true };
      }

      return { success: false, message: 'Token invalido' };
    } catch (error) {
      logger.error('Error verificando token', error);
      return { success: false, message: 'Error al verificar token' };
    }
  }

  getToken(): string | null {
    const token = localStorage.getItem(this.TOKEN_KEY);
    logger.debug('Obteniendo token', { hasToken: !!token });
    return token;
  }

  private setToken(token: string): void {
    if (!token) {
      logger.error('Intento de guardar token vacio');
      return;
    }
    localStorage.setItem(this.TOKEN_KEY, token);
  }

  getRefreshToken(): string | null {
    const token = localStorage.getItem(this.REFRESH_TOKEN_KEY);
    logger.debug('Obteniendo refresh token', { hasToken: !!token });
    return token;
  }

  private setRefreshToken(token: string): void {
    if (!token) {
      logger.error('Intento de guardar refresh token vacio');
      return;
    }
    localStorage.setItem(this.REFRESH_TOKEN_KEY, token);
  }

  getCurrentUser(): User | null {
    if (!this.currentUser) {
      const userStr = localStorage.getItem(this.USER_KEY);
      logger.debug('🔍 getCurrentUser - localStorage userStr:', userStr);
      if (userStr) {
        try {
          this.currentUser = JSON.parse(userStr) as User;
          logger.debug('✅ Usuario parseado de localStorage:', this.currentUser);
        } catch (error) {
          logger.error('❌ Error al parsear usuario almacenado:', error);
          this.clearAuth();
        }
      } else {
        logger.debug('No hay usuario en localStorage');
      }
    } else {
      logger.debug('✅ Usuario ya en memoria:', this.currentUser);
    }
    return this.currentUser;
  }

  isAuthenticated(): boolean {
    return Boolean(this.getToken() && this.getRefreshToken());
  }

  hasRole(role: UserRole): boolean {
    const user = this.getCurrentUser();
    return user?.role === role;
  }

  getInitializationStatus(): boolean {
    return this.isInitialized;
  }

  async switchRole(newRole: string): Promise<{ success: boolean; message: string; data?: unknown }> {
    try {
      logger.info('Solicitando cambio de rol temporal', { newRole });

      const response = await post<{ success: boolean; message: string; data?: unknown }>('/api/auth/switch-role', {
        role: newRole
      });

      if (response.success) {
        const currentUser = this.getCurrentUser();
        const data = response.data as { accessToken?: string; tempRole?: boolean; originalRole?: string } | undefined;
        const newToken = data?.accessToken;
        if (newToken) {
          this.setToken(newToken);
          apiService.setAuthToken(newToken);
        }
        if (currentUser) {
          const tempRole = data?.tempRole !== false;
          const updatedUser = {
            ...currentUser,
            role: newRole as UserRole,
            ...(tempRole
              ? { tempRole: true, originalRole: (data?.originalRole ?? currentUser.role) as UserRole }
              : { tempRole: false, originalRole: undefined })
          };

          this.setUser(updatedUser as User);
          logger.info('Rol actualizado en localStorage', { newRole, tempRole });
        }

        return response as { success: boolean; message: string; data?: unknown };
      } else {
        throw new Error((response as { message?: string }).message || 'Error al cambiar el rol');
      }
    } catch (error) {
      logger.error('Error cambiando rol temporalmente', error);
      throw error instanceof Error ? error : new Error('Error al cambiar el rol');
    }
  }

  async changePassword(currentPassword: string, newPassword: string): Promise<void> {
    try {
      logger.info('Solicitando cambio de contraseña');

      const response = await post<{ success: boolean; message: string }>('/api/auth/change-password', {
        currentPassword,
        newPassword
      });

      if (!response.success) {
        throw new Error(response.message || 'Error al cambiar la contraseña');
      }

      logger.info('Contraseña cambiada correctamente');
    } catch (error) {
      logger.error('Error cambiando contraseña', error);
      throw error instanceof Error ? error : new Error('Error al cambiar la contraseña');
    }
  }
}

export const authService = new AuthService();
