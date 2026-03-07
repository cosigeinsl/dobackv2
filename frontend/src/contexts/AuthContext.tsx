import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { apiService } from '../services/api';
import { authService } from '../services/auth';
import { AuthContextType, AuthState, RegisterPayload, User, UserRole } from '../types/auth';
import { logger } from '../utils/logger';

const initialState: AuthState = {
  user: null,
  isAuthenticated: false,
  isLoading: true,
  error: null,
  isInitialized: false,
};

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<AuthState>(initialState);
  const lastExplicitRefreshRef = useRef<number>(0);

  useEffect(() => {
    const initialize = async () => {
      try {
        // 🆕 Capturar token de Google OAuth si existe en la URL
        const urlParams = new URLSearchParams(window.location.search);
        const oauthToken = urlParams.get('token');

        if (oauthToken) {
          logger.info('🔐 Token de Google OAuth detectado en URL');

          // Guardar token en localStorage con la key correcta
          localStorage.setItem('auth_token', oauthToken);

          // ⚡ IMPORTANTE: También guardar como refresh_token (mismo token)
          // porque authService.isAuthenticated() requiere ambos
          localStorage.setItem('refresh_token', oauthToken);

          // Decodificar JWT para obtener datos del usuario
          try {
            const tokenParts = oauthToken.split('.');
            if (tokenParts.length === 3) {
              const payload = JSON.parse(atob(tokenParts[1]));

              // Guardar usuario en localStorage
              const oauthUser = {
                id: payload.id,
                email: payload.email,
                name: payload.name || payload.email,
                role: payload.role,
                organizationId: payload.organizationId,
              };

              localStorage.setItem('auth_user', JSON.stringify(oauthUser));
              logger.info('✅ Usuario de Google OAuth guardado', { email: oauthUser.email });
            }
          } catch (decodeError) {
            logger.warn('No se pudo decodificar el token, pero se guardó correctamente');
          }

          // Limpiar URL y redirigir
          const cleanUrl = window.location.origin + '/dashboard';
          logger.info('✅ Token y refresh_token guardados, redirigiendo a dashboard...');

          // Recargar completamente para que se re-inicialice todo
          window.location.replace(cleanUrl);
          return; // Detener la ejecución hasta que se recargue
        }

        const user = authService.getCurrentUser();
        const token = authService.getToken();
        const isAuthenticated = authService.isAuthenticated();
        const isInitialized = authService.getInitializationStatus();

        logger.info('🔍 Inicialización AuthContext:', {
          user,
          userRole: user?.role,
          hasToken: !!token,
          isAuthenticated,
          isInitialized
        });

        // Si ya tenemos un usuario válido en localStorage, usarlo inmediatamente
        if (user && user.role && token) {
          logger.info('✅ Usuario válido encontrado, inicializando con datos locales');

          // Configurar token en apiService
          apiService.setAuthToken(token);
          logger.info('🔑 Token configurado en apiService durante inicialización');

          // Si el usuario local no tiene viewMode/anonymize (formato antiguo), forzar refresh antes de inicializar
          const needsRefreshForViewMode = user.viewMode === undefined || user.anonymize === undefined;
          if (needsRefreshForViewMode) {
            try {
              const profileResponse = await apiService.post<User>('/api/auth/refresh-profile');
              if (profileResponse?.success && profileResponse?.data) {
                const userData = profileResponse.data as User;
                authService['currentUser'] = userData;
                localStorage.setItem('auth_user', JSON.stringify(userData));
                setState((prev) => ({
                  ...prev,
                  user: userData,
                  isAuthenticated: true,
                  isLoading: false,
                  isInitialized: true,
                }));
                logger.info('✅ Perfil actualizado desde backend (viewMode, anonymize, etc.)');
                return;
              }
            } catch (err) {
              logger.debug('Refresh perfil al arranque falló, usando usuario local', err);
            }
          }

          setState((prev) => ({
            ...prev,
            user,
            isAuthenticated: true,
            isLoading: false,
            isInitialized: true,
          }));

          // Refrescar perfil en segundo plano para tener datos actualizados (viewMode, anonymize, etc.)
          apiService.post('/api/auth/refresh-profile')
            .then(profileResponse => {
              if (profileResponse.success && profileResponse.data) {
                const userData = profileResponse.data as User;
                const now = Date.now();
                if (now - lastExplicitRefreshRef.current < 3000) {
                  return;
                }
                authService['currentUser'] = userData;
                localStorage.setItem('auth_user', JSON.stringify(userData));
                setState((prev) => ({ ...prev, user: userData }));
                logger.info('✅ Perfil actualizado desde backend (organizationId, viewMode, anonymize)');
              }
            })
            .catch(err => {
              logger.debug('Refresh perfil al arranque falló (token puede haber expirado)', err);
            });

          return; // Salir temprano con usuario local válido
        }

        // Si tenemos token pero no usuario, intentar obtenerlo del backend
        if (token && !user) {
          logger.info('🔄 Token presente pero no usuario, intentando obtener del backend');

          // Configurar token en apiService
          apiService.setAuthToken(token);

          // Intentar obtener perfil del backend
          apiService.post('/api/auth/refresh-profile')
            .then(profileResponse => {
              if (profileResponse.success && profileResponse.data) {
                const userData = profileResponse.data as User;
                logger.info('✅ Perfil obtenido del backend:', profileResponse.data);
                authService['currentUser'] = userData;
                localStorage.setItem('auth_user', JSON.stringify(userData));

                setState((prev) => ({
                  ...prev,
                  user: userData,
                  isAuthenticated: true,
                  isLoading: false,
                  isInitialized: true,
                }));
              } else {
                logger.warn('⚠️ Respuesta del perfil inválida');
                setState((prev) => ({
                  ...prev,
                  isAuthenticated: false,
                  isLoading: false,
                  isInitialized: true,
                }));
              }
            })
            .catch(error => {
              logger.warn('⚠️ Error obteniendo perfil:', error);
              setState((prev) => ({
                ...prev,
                isAuthenticated: false,
                isLoading: false,
                isInitialized: true,
              }));
            });
        } else {
          logger.info('ℹ️ No hay token o usuario disponible');
          setState((prev) => ({
            ...prev,
            isAuthenticated: false,
            isLoading: false,
            isInitialized: true,
          }));
        }

        // Si no hay usuario válido localmente, intentar obtenerlo del backend
        if (token) {
          apiService.setAuthToken(token);
          logger.info('🔑 Token configurado, intentando obtener perfil del backend');

          apiService.post('/api/auth/refresh-profile')
            .then(profileResponse => {
              if (profileResponse.success && profileResponse.data) {
                const userData = profileResponse.data as User;
                logger.info('✅ Perfil obtenido del backend:', profileResponse.data);
                authService['currentUser'] = userData;
                localStorage.setItem('auth_user', JSON.stringify(userData));

                setState((prev) => ({
                  ...prev,
                  user: userData,
                  isAuthenticated: true,
                  isLoading: false,
                  isInitialized: true,
                }));
              } else {
                logger.warn('⚠️ Respuesta del perfil inválida');
                setState((prev) => ({
                  ...prev,
                  isAuthenticated: false,
                  isLoading: false,
                  isInitialized: true,
                }));
              }
            })
            .catch(error => {
              logger.warn('⚠️ Error obteniendo perfil:', error);
              setState((prev) => ({
                ...prev,
                isAuthenticated: false,
                isLoading: false,
                isInitialized: true,
              }));
            });
        } else {
          logger.debug('No hay token disponible');
          setState((prev) => ({
            ...prev,
            isAuthenticated: false,
            isLoading: false,
            isInitialized: true,
          }));
        }

        setState((prev) => ({
          ...prev,
          user,
          isAuthenticated,
          isLoading: false,
          isInitialized,
        }));

        logger.info('Estado de autenticacion inicializado', {
          user,
          userRole: user?.role,
          isAuthenticated,
          isInitialized,
          hadOAuthToken: !!oauthToken,
          hasToken: !!token,
          localStorageUser: JSON.parse(localStorage.getItem('auth_user') || 'null')
        });
      } catch (error) {
        logger.error('Error al inicializar autenticacion', error);
        setState((prev) => ({
          ...prev,
          isLoading: false,
          isInitialized: true,
          error: 'Error al inicializar autenticacion',
        }));
      }
    };

    initialize();
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    try {
      setState((prev) => ({ ...prev, isLoading: true, error: null }));
      logger.info('Iniciando proceso de login', { email });

      await authService.login(email, password);

      // 🔄 Obtener perfil actualizado del backend para asegurar datos frescos
      try {
        const profileResponse = await apiService.get('/api/auth/profile');
        if (profileResponse.success && profileResponse.data) {
          // Actualizar usuario en localStorage y authService
          const updatedUser = profileResponse.data as User;
          authService['currentUser'] = updatedUser;
          localStorage.setItem('auth_user', JSON.stringify(updatedUser));
          logger.info('✅ Perfil de usuario actualizado desde backend:', updatedUser);
        }
      } catch (profileError) {
        logger.warn('⚠️ No se pudo obtener perfil actualizado, usando datos del login:', profileError);
      }

      const user = authService.getCurrentUser();
      const isAuthenticated = authService.isAuthenticated();

      logger.info('🔄 AuthContext: Actualizando estado después del login', {
        hasUser: !!user,
        userId: user?.id,
        organizationId: user?.organizationId,
        isAuthenticated,
        wasAuthenticated: state.isAuthenticated
      });

      setState((prev) => ({
        ...prev,
        user: user as User | null,
        isAuthenticated,
        isLoading: false,
        isInitialized: true,
      }));

      logger.info('Login exitoso', { userRole: user?.role, email: user?.email });

      // ✅ Forzar un pequeño delay para asegurar que el estado se propague
      setTimeout(() => {
        logger.info('✅ AuthContext: Estado actualizado después del login', {
          userId: user?.id,
          organizationId: user?.organizationId,
          isAuthenticated: authService.isAuthenticated()
        });
      }, 50);

    } catch (error) {
      logger.error('Error en login', error);
      setState((prev) => ({
        ...prev,
        isLoading: false,
        error: error instanceof Error ? error.message : 'Error en login',
      }));
      throw error;
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps -- state.isAuthenticated from setState; mount-stable
  }, []);

  const register = useCallback(async (payload: RegisterPayload) => {
    try {
      setState((prev) => ({ ...prev, isLoading: true, error: null }));
      await authService.register(payload);
      const user = authService.getCurrentUser();
      const isAuthenticated = authService.isAuthenticated();

      setState((prev) => ({
        ...prev,
        user,
        isAuthenticated,
        isLoading: false,
      }));

      logger.info('Registro completado correctamente');
    } catch (error) {
      logger.error('Error en registro', error);
      setState((prev) => ({
        ...prev,
        isLoading: false,
        error: error instanceof Error ? error.message : 'Error al registrar usuario',
      }));
      throw error;
    }
  }, []);

  const logout = useCallback(async () => {
    try {
      await authService.logout();
    } finally {
      setState((prev) => ({
        ...prev,
        user: null,
        isAuthenticated: false,
        isLoading: false,
      }));
    }
  }, []);

  const refreshToken = useCallback(async () => {
    try {
      await authService.refreshToken();
      const user = authService.getCurrentUser();
      const isAuthenticated = authService.isAuthenticated();
      setState((prev) => ({
        ...prev,
        user,
        isAuthenticated,
      }));
    } catch (error) {
      logger.error('Error al refrescar token', error);
      setState((prev) => ({
        ...prev,
        user: null,
        isAuthenticated: false,
        error: error instanceof Error ? error.message : 'Error al refrescar token',
      }));
    }
  }, []);

  /** Actualiza el usuario desde el backend (viewMode, anonymize, organizationId, etc.). Retorna el usuario actualizado. */
  const refreshProfile = useCallback(async (): Promise<User | null> => {
    lastExplicitRefreshRef.current = Date.now();
    try {
      const profileResponse = await apiService.post<User>('/api/auth/refresh-profile');
      if (profileResponse?.success && profileResponse?.data) {
        const userData = profileResponse.data as User;
        authService['currentUser'] = userData;
        localStorage.setItem('auth_user', JSON.stringify(userData));
        setState((prev) => ({
          ...prev,
          user: userData,
        }));
        logger.info('✅ Perfil actualizado (viewMode, anonymize, etc.)');
        return userData;
      }
      return null;
    } catch (err) {
      logger.warn('Error refrescando perfil', err);
      throw err;
    }
  }, []);

  const hasRole = useCallback((role: UserRole): boolean => authService.hasRole(role), []);
  const isAdmin = useCallback((): boolean => authService.hasRole(UserRole.ADMIN), []);

  const switchRole = useCallback(async (newRole: string) => {
    try {
      setState((prev) => ({ ...prev, isLoading: true }));
      logger.info('Cambiando rol temporalmente', { newRole });

      const response = await authService.switchRole(newRole);
      const updatedUser = authService.getCurrentUser();

      setState((prev) => ({
        ...prev,
        user: updatedUser as User | null,
        isLoading: false,
      }));

      logger.info('Rol cambiado exitosamente', { newRole });
      return response;
    } catch (error) {
      logger.error('Error cambiando rol', error);
      setState((prev) => ({
        ...prev,
        isLoading: false,
        error: error instanceof Error ? error.message : 'Error cambiando rol',
      }));
      throw error;
    }
  }, []);

  // eslint-disable-next-line react-hooks/exhaustive-deps -- state destructured; individual props in deps
  const value: AuthContextType = useMemo(() => ({
    ...state,
    login,
    register,
    logout,
    refreshToken,
    refreshProfile,
    hasRole,
    isAdmin,
    switchRole,
  // eslint-disable-next-line react-hooks/exhaustive-deps -- state spread; individual fields in deps
  }), [
    state.user,
    state.isAuthenticated,
    state.isLoading,
    state.error,
    state.isInitialized,
    login,
    register,
    logout,
    refreshToken,
    refreshProfile,
    hasRole,
    isAdmin,
    switchRole
  ]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth debe ser usado dentro de un AuthProvider');
  }
  return context;
};
