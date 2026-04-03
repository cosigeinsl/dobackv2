// ✅ Roles del sistema - UNIFICADOS (sincronizado con backend)
export enum UserRole {
  GLOBAL_ADMIN = 'GLOBAL_ADMIN', // Cross-org access, logged to AuditLog
  ADMIN = 'ADMIN',      // Acceso total dentro de su organización
  MANAGER = 'MANAGER',  // Admin de parque/organización específica
  OPERATOR = 'OPERATOR',// Usuario operativo (futuro)
  VIEWER = 'VIEWER',    // Solo lectura (futuro)
  USER = 'USER'         // Rol legacy - mantener compatibilidad
}

export type ViewMode =
  | 'STANDARD'
  | 'OPERATIVO'
  | 'EVALUACION'
  | 'ANALISTA'
  | 'OPERACIONES'
  | 'GEOFENCES'
  | 'GESTION'
  | 'COMPLETO';

export interface User {
  id: string;
  email: string;
  name: string;
  role: UserRole;  // ✅ Usar enum consistente
  organizationId: string | null;
  /** Nombre de la organización (p. ej. para menú full en org demo) */
  organizationName?: string | null;
  /** Indica si la organización tiene formación/ascensos habilitada */
  formacionHabilitada?: boolean;
  /** Modo de vista: controla qué módulos están visibles */
  viewMode?: ViewMode;
  /** Modo feria: oculta nombres reales de vehículos, parques y conductores */
  anonymize?: boolean;
  status: string;
  createdAt: string;
  updatedAt: string;
}

export interface AuthResponse {
  user: User;
  accessToken?: string;
  refreshToken?: string;
}

export interface LoginCredentials {
  email: string;
  password: string;
}

export interface RegisterPayload {
  email: string;
  password: string;
  name?: string;
  companyName?: string;
  company_name?: string;
  organizationId?: string | null;
  role?: UserRole;
}

export interface AuthState {
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  error: string | null;
  isInitialized: boolean;
}

export interface AuthContextType extends AuthState {
  login: (email: string, password: string) => Promise<void>;
  register: (payload: RegisterPayload) => Promise<void>;
  logout: () => Promise<void>;
  refreshToken: () => Promise<void>;
  /** Actualiza el usuario desde el backend (viewMode, anonymize, etc.). Usar tras guardar org settings. */
  refreshProfile: () => Promise<User | null>;
  hasRole: (role: UserRole) => boolean;
  isAdmin: () => boolean;
  switchRole: (newRole: string) => Promise<{ success: boolean; message: string; data?: unknown }>;
}

export interface BackendResponse<T> {
  success: boolean;
  data: T;
  error?: string;
  message?: string;
}

export interface LoginResponse {
  access_token?: string;
  refresh_token?: string;
  user: User;
}
