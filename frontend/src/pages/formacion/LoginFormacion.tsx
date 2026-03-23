/**
 * 🚒 LoginFormacion - Página de login para la aplicación de formación
 * 
 * Login con branding específico para servicios de emergencias.
 * Reutiliza el sistema de autenticación existente (AuthContext).
 * 
 * @version 2.0
 * @date 2026-01-14
 * 
 * Mejoras implementadas:
 * - Validación de formulario en tiempo real
 * - Funcionalidad completa de "Recordar sesión"
 * - Mejores mensajes de error específicos
 * - Mejor accesibilidad (aria-labels, focus management)
 * - Protección visual contra spam
 * - Mejor responsive design
 * - Estados de carga mejorados
 */

import EmailIcon from '@mui/icons-material/Email';
import FireIcon from '@mui/icons-material/LocalFireDepartment';
import LockIcon from '@mui/icons-material/Lock';
import SchoolIcon from '@mui/icons-material/School';
import VisibilityIcon from '@mui/icons-material/Visibility';
import VisibilityOffIcon from '@mui/icons-material/VisibilityOff';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Checkbox from '@mui/material/Checkbox';
import CircularProgress from '@mui/material/CircularProgress';
import Container from '@mui/material/Container';
import FormControlLabel from '@mui/material/FormControlLabel';
import IconButton from '@mui/material/IconButton';
import InputAdornment from '@mui/material/InputAdornment';
import Paper from '@mui/material/Paper';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import React, { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { authService } from '../../services/auth';
import { logger } from '../../utils/logger';

// Constantes
const REMEMBERED_EMAIL_KEY = 'formacion_remembered_email';
const MIN_PASSWORD_LENGTH = 6;
const MAX_LOGIN_ATTEMPTS = 5;
const LOCKOUT_DURATION = 5 * 60 * 1000; // 5 minutos

// Función de validación de email
const validateEmail = (email: string): boolean => {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(email);
};

// Función para obtener intentos de login fallidos
const getFailedAttempts = (): { count: number; timestamp: number } => {
    const stored = localStorage.getItem('formacion_failed_attempts');
    if (!stored) return { count: 0, timestamp: 0 };
    try {
        return JSON.parse(stored);
    } catch {
        return { count: 0, timestamp: 0 };
    }
};

// Función para guardar intentos fallidos
const saveFailedAttempts = (count: number): void => {
    localStorage.setItem('formacion_failed_attempts', JSON.stringify({
        count,
        timestamp: Date.now()
    }));
};

// Función para limpiar intentos fallidos
const clearFailedAttempts = (): void => {
    localStorage.removeItem('formacion_failed_attempts');
};

interface FormacionLocationState {
    from?: { pathname?: string };
}

function getFormacionRedirectPath(state: unknown): string {
    if (state && typeof state === 'object' && 'from' in state) {
        const from = (state as FormacionLocationState).from;
        if (from && typeof from === 'object' && typeof from.pathname === 'string' && from.pathname.length > 0) {
            return from.pathname;
        }
    }
    return '/formacion/visor';
}

export const LoginFormacion: React.FC = () => {
    const { login, isAuthenticated, isLoading: authLoading, user } = useAuth();
    const navigate = useNavigate();
    const location = useLocation();
    const emailInputRef = useRef<HTMLInputElement>(null);
    const loginSuccessRef = useRef(false);

    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [rememberMe, setRememberMe] = useState(true);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    // Estados de validación
    const [emailError, setEmailError] = useState<string | null>(null);
    const [passwordError, setPasswordError] = useState<string | null>(null);
    const [isLocked, setIsLocked] = useState(false);
    const [lockoutTime, setLockoutTime] = useState<number | null>(null);

    // Cargar email recordado al montar
    useEffect(() => {
        const rememberedEmail = localStorage.getItem(REMEMBERED_EMAIL_KEY);
        if (rememberedEmail) {
            setEmail(rememberedEmail);
            setRememberMe(true);
            // Focus en el campo de contraseña si hay email recordado
            setTimeout(() => {
                const passwordInput = document.querySelector('input[type="password"]') as HTMLInputElement;
                if (passwordInput) passwordInput.focus();
            }, 100);
        } else {
            // Focus en el campo de email si no hay email recordado
            setTimeout(() => {
                emailInputRef.current?.focus();
            }, 100);
        }
    }, []);

    // Verificar bloqueo por intentos fallidos
    useEffect(() => {
        const attempts = getFailedAttempts();
        if (attempts.count >= MAX_LOGIN_ATTEMPTS) {
            const timeSinceLastAttempt = Date.now() - attempts.timestamp;
            if (timeSinceLastAttempt < LOCKOUT_DURATION) {
                const remainingTime = Math.ceil((LOCKOUT_DURATION - timeSinceLastAttempt) / 1000);
                setIsLocked(true);
                setLockoutTime(remainingTime);

                const interval = setInterval(() => {
                    const newRemaining = Math.ceil((LOCKOUT_DURATION - (Date.now() - attempts.timestamp)) / 1000);
                    if (newRemaining <= 0) {
                        clearInterval(interval);
                        setIsLocked(false);
                        setLockoutTime(null);
                        clearFailedAttempts();
                    } else {
                        setLockoutTime(newRemaining);
                    }
                }, 1000);

                return () => clearInterval(interval);
            }
            clearFailedAttempts();
            setIsLocked(false);
            setLockoutTime(null);
        }
        return undefined;
    }, []);

    // ✅ CORRECCIÓN: Redirigir cuando el usuario esté completamente cargado
    useEffect(() => {
        logger.info('🔄 LoginFormacion useEffect - Estado actual:', {
            isAuthenticated,
            hasUser: !!user,
            userId: user?.id,
            organizationId: user?.organizationId,
            hasLoginSuccessFlag: loginSuccessRef.current,
            authLoading
        });

        // Solo redirigir si está autenticado Y tiene organizationId
        if (isAuthenticated && user?.organizationId) {
            const from = getFormacionRedirectPath(location.state);
            logger.info('✅ Usuario autenticado y listo, redirigiendo', {
                organizationId: user.organizationId,
                userId: user.id,
                hasLoginSuccessFlag: loginSuccessRef.current,
                targetPath: from
            });

            if (loginSuccessRef.current) {
                loginSuccessRef.current = false;
            }

            const timeoutId = setTimeout(() => {
                logger.info('🚀 Ejecutando navegación a:', from);
                navigate(from, { replace: true });
            }, 300);

            return () => {
                clearTimeout(timeoutId);
                logger.info('🧹 Limpiando timeout de redirección');
            };
        }
        if (isAuthenticated && !user?.organizationId) {
            logger.info('⏳ Usuario autenticado pero sin organizationId, esperando...', {
                hasUser: !!user,
                userId: user?.id,
                userKeys: user ? Object.keys(user) : []
            });
        } else if (!isAuthenticated) {
            logger.info('ℹ️ Usuario no autenticado aún');
        }
        return undefined;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- user destructured; id/orgId sufficient
    }, [isAuthenticated, user?.organizationId, user?.id, navigate, location, authLoading]);

    // Validación en tiempo real del email
    const handleEmailChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const value = e.target.value.trim();
        setEmail(value);
        setError(null);

        if (value && !validateEmail(value)) {
            setEmailError('Por favor, introduce un email válido');
        } else {
            setEmailError(null);
        }
    };

    // Validación en tiempo real de la contraseña
    const handlePasswordChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const value = e.target.value;
        setPassword(value);
        setError(null);

        if (value && value.length < MIN_PASSWORD_LENGTH) {
            setPasswordError(`La contraseña debe tener al menos ${MIN_PASSWORD_LENGTH} caracteres`);
        } else {
            setPasswordError(null);
        }
    };

    // Manejar cambio de "Recordar sesión"
    const handleRememberMeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const checked = e.target.checked;
        setRememberMe(checked);

        if (!checked) {
            localStorage.removeItem(REMEMBERED_EMAIL_KEY);
        }
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError(null);
        setEmailError(null);
        setPasswordError(null);

        // Validaciones antes de enviar
        if (!email.trim()) {
            setEmailError('El email es requerido');
            emailInputRef.current?.focus();
            return;
        }

        if (!validateEmail(email.trim())) {
            setEmailError('Por favor, introduce un email válido');
            emailInputRef.current?.focus();
            return;
        }

        if (!password) {
            setPasswordError('La contraseña es requerida');
            return;
        }

        if (password.length < MIN_PASSWORD_LENGTH) {
            setPasswordError(`La contraseña debe tener al menos ${MIN_PASSWORD_LENGTH} caracteres`);
            return;
        }

        // Verificar bloqueo
        if (isLocked) {
            const minutes = Math.floor((lockoutTime || 0) / 60);
            const seconds = (lockoutTime || 0) % 60;
            setError(`Demasiados intentos fallidos. Intenta de nuevo en ${minutes}:${seconds.toString().padStart(2, '0')}`);
            return;
        }

        setLoading(true);

        try {
            logger.info('Iniciando login de formación', { email: email.trim() });
            await login(email.trim(), password);
            logger.info('Login exitoso, verificando usuario');

            // Guardar email si "Recordar sesión" está activado
            if (rememberMe) {
                localStorage.setItem(REMEMBERED_EMAIL_KEY, email.trim());
            } else {
                localStorage.removeItem(REMEMBERED_EMAIL_KEY);
            }

            // Limpiar intentos fallidos en caso de éxito
            clearFailedAttempts();

            // ✅ CORRECCIÓN: Obtener usuario directamente de authService después del login
            // Esto asegura que tenemos el usuario más reciente, incluso si el contexto no se ha actualizado
            const currentUser = authService.getCurrentUser();
            logger.info('Usuario obtenido de authService después del login', {
                hasUser: !!currentUser,
                userId: currentUser?.id,
                organizationId: currentUser?.organizationId,
                userKeys: currentUser ? Object.keys(currentUser) : []
            });

            // ✅ MEJORA: Si el usuario ya tiene organizationId, esperar a que se carguen los datos iniciales
            if (currentUser?.organizationId) {
                logger.info('✅ Usuario con organizationId disponible, esperando carga de datos iniciales');
                loginSuccessRef.current = true;

                // ✅ CORRECCIÓN: Esperar 2.5 segundos para que FiltersContext cargue los vehículos
                // Este tiempo es suficiente para que el useEffect de FiltersContext se ejecute y cargue los datos
                setTimeout(() => {
                    logger.info('🚀 Redirigiendo a visor después de esperar carga de datos', {
                        userId: currentUser.id,
                        organizationId: currentUser.organizationId
                    });
                    navigate('/formacion/visor', { replace: true });
                }, 2500); // 2.5 segundos para dar tiempo a FiltersContext
            } else {
                // Si no tiene organizationId aún, marcar flag y esperar al useEffect
                logger.info('⏳ Usuario sin organizationId aún, esperando actualización del contexto');
                loginSuccessRef.current = true;

                // Verificar periódicamente si el usuario se actualiza (máximo 3 segundos)
                let attempts = 0;
                const checkInterval = setInterval(() => {
                    attempts++;
                    const updatedUser = authService.getCurrentUser();
                    if (updatedUser?.organizationId) {
                        logger.info('✅ Usuario actualizado con organizationId, esperando datos');
                        clearInterval(checkInterval);
                        // Esperar también a que se carguen los datos
                        setTimeout(() => {
                            navigate('/formacion/visor', { replace: true });
                        }, 1500); // 1.5 segundos para que se carguen los vehículos
                    } else if (attempts >= 15) { // 15 intentos * 200ms = 3 segundos
                        logger.warn('⚠️ Timeout esperando organizationId, redirigiendo de todas formas');
                        clearInterval(checkInterval);
                        navigate('/formacion/visor', { replace: true });
                    }
                }, 200);
            }
        } catch (err: unknown) {
            logger.error('Error en login de formación', { error: err });

            // Incrementar contador de intentos fallidos
            const attempts = getFailedAttempts();
            const newCount = attempts.count + 1;
            saveFailedAttempts(newCount);

            // Mensajes de error más específicos
            let errorMessage = 'Error al iniciar sesión. Verifica tus credenciales.';

            const errMsg = err instanceof Error ? err.message : '';
            if (errMsg) {
                const lowerMessage = errMsg.toLowerCase();
                if (lowerMessage.includes('credenciales') || lowerMessage.includes('incorrect') || lowerMessage.includes('invalid')) {
                    errorMessage = 'Email o contraseña incorrectos. Por favor, verifica tus credenciales.';
                } else if (lowerMessage.includes('network') || lowerMessage.includes('fetch')) {
                    errorMessage = 'Error de conexión. Por favor, verifica tu conexión a internet.';
                } else if (lowerMessage.includes('timeout')) {
                    errorMessage = 'La solicitud tardó demasiado. Por favor, intenta de nuevo.';
                } else if (lowerMessage.includes('rate limit') || lowerMessage.includes('too many')) {
                    errorMessage = 'Demasiados intentos. Por favor, espera unos minutos antes de intentar de nuevo.';
                } else {
                    errorMessage = errMsg;
                }
            }

            // Mostrar advertencia si quedan pocos intentos
            if (newCount >= MAX_LOGIN_ATTEMPTS - 2) {
                errorMessage += ` (${MAX_LOGIN_ATTEMPTS - newCount} intentos restantes antes del bloqueo)`;
            }

            setError(errorMessage);

            // Si se alcanza el límite, activar bloqueo
            if (newCount >= MAX_LOGIN_ATTEMPTS) {
                setIsLocked(true);
                setLockoutTime(LOCKOUT_DURATION / 1000);
            }
        } finally {
            setLoading(false);
        }
    };

    if (authLoading) {
        return (
            <Box
                sx={{
                    minHeight: '100vh',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    background: 'linear-gradient(135deg, #1a1a2e 0%, #16213e 50%, #0f3460 100%)'
                }}
            >
                <CircularProgress sx={{ color: '#ff6b35' }} size={60} />
            </Box>
        );
    }

    return (
        <Box
            component="main"
            sx={{
                minHeight: '100vh',
                width: '100vw',
                background: 'linear-gradient(135deg, #ffedd5 0%, #ffd7b5 50%, #ffc89a 100%)',
                display: 'flex',
                alignItems: 'flex-start',
                justifyContent: 'center',
                position: 'relative',
                overflow: 'hidden',
                py: { xs: 2.5, sm: 3, md: 3.5 },
                px: { xs: 1, sm: 2 }
            }}
        >
            {/* Efectos de fondo */}
            <Box
                sx={{
                    position: 'absolute',
                    top: { xs: -50, sm: -100 },
                    right: { xs: -50, sm: -100 },
                    width: { xs: 200, sm: 400 },
                    height: { xs: 200, sm: 400 },
                    borderRadius: '50%',
                    background: 'radial-gradient(circle, rgba(255,107,53,0.15) 0%, transparent 70%)',
                    pointerEvents: 'none'
                }}
            />
            <Box
                sx={{
                    position: 'absolute',
                    bottom: { xs: -75, sm: -150 },
                    left: { xs: -75, sm: -150 },
                    width: { xs: 250, sm: 500 },
                    height: { xs: 250, sm: 500 },
                    borderRadius: '50%',
                    background: 'radial-gradient(circle, rgba(255,193,7,0.1) 0%, transparent 70%)',
                    pointerEvents: 'none'
                }}
            />

            <Container
                maxWidth={false}
                sx={{
                    width: '100%',
                    position: 'relative',
                    zIndex: 1,
                    px: { xs: 2, md: 4 },
                    py: { xs: 1.5, md: 2 },
                    maxWidth: { md: '1100px' },
                    height: '100%',
                    display: 'flex',
                    alignItems: 'flex-start'
                }}
            >
                <Box
                    sx={{
                        display: 'flex',
                        flexDirection: 'column',
                        width: '100%',
                        justifyContent: 'flex-start'
                    }}
                >
                    <Box
                        sx={{
                            display: 'grid',
                            gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' },
                            gap: { xs: 2.5, md: 3 },
                            alignItems: 'center'
                        }}
                    >
                        {/* Columna Informativa */}
                        <Box
                            sx={{
                                display: { xs: 'none', md: 'flex' },
                                flexDirection: 'column',
                                justifyContent: 'center',
                                alignItems: 'flex-start',
                                px: { md: 2 }
                            }}
                        >
                            <Box sx={{ color: '#1a1a2e', width: '100%' }}>
                                {/* Header con logo */}
                                <Box
                                    sx={{
                                        textAlign: 'center',
                                        mb: { xs: 2, sm: 2.5 }
                                    }}
                                    role="banner"
                                >
                                    <Box
                                        sx={{
                                            display: 'inline-flex',
                                            alignItems: 'center',
                                            justifyContent: 'center',
                                            width: { xs: 64, sm: 80 },
                                            height: { xs: 64, sm: 80 },
                                            borderRadius: '50%',
                                            background: 'linear-gradient(135deg, #ff6b35 0%, #f7931e 100%)',
                                            mb: 2,
                                            boxShadow: '0 8px 32px rgba(255, 107, 53, 0.3)',
                                            transition: 'transform 0.3s ease',
                                            '&:hover': {
                                                transform: 'scale(1.05)'
                                            }
                                        }}
                                        aria-label="Logo Doback Training"
                                    >
                                        <FireIcon sx={{ fontSize: { xs: 32, sm: 40 }, color: 'white' }} />
                                    </Box>
                                    <Typography
                                        variant="h4"
                                        component="h1"
                                        sx={{
                                            fontWeight: 700,
                                            color: '#1a1a2e',
                                            mb: 0.5,
                                            fontSize: { xs: '1.75rem', sm: '2.125rem' }
                                        }}
                                    >
                                        Doback Training
                                    </Typography>
                                    <Box
                                        sx={{
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'center',
                                            gap: 1,
                                            flexWrap: 'wrap'
                                        }}
                                    >
                                        <SchoolIcon sx={{ color: '#ff6b35', fontSize: { xs: 18, sm: 20 } }} />
                                        <Typography
                                            variant="subtitle1"
                                            sx={{
                                                color: '#666',
                                                fontWeight: 500,
                                                fontSize: { xs: '0.875rem', sm: '1rem' }
                                            }}
                                        >
                                            Plataforma de Formación
                                        </Typography>
                                    </Box>
                                    <Typography
                                        variant="body2"
                                        sx={{
                                            color: '#888',
                                            mt: 1,
                                            fontSize: { xs: '0.75rem', sm: '0.875rem' }
                                        }}
                                    >
                                        Analisis y reproduccion de jornadas operativas
                                    </Typography>
                                </Box>

                                {/* Caracteristicas */}
                                <Box
                                    sx={{
                                        px: { md: 1 },
                                        py: 1.5,
                                        borderRadius: 2,
                                        background: 'rgba(255, 107, 53, 0.08)',
                                        border: '1px solid rgba(255, 107, 53, 0.18)'
                                    }}
                                >
                                    <Typography
                                        variant="subtitle1"
                                        sx={{
                                            color: '#1a1a2e',
                                            fontWeight: 700,
                                            mb: 0.75,
                                            fontSize: '1rem',
                                            textAlign: 'center'
                                        }}
                                    >
                                        Caracteristicas Principales
                                    </Typography>
                                    {[
                                        { icon: '🚗', text: 'Visor: reproduce sesiones, rutas y eventos operativos con detalle.' },
                                        { icon: '📚', text: 'Casos: guarda, evalua y comparte escenarios de entrenamiento.' },
                                        { icon: '📊', text: 'Comparador: analiza dos sesiones y destaca mejoras clave.' }
                                    ].map((item, index) => (
                                        <Box
                                            key={index}
                                            sx={{
                                                display: 'flex',
                                                alignItems: 'flex-start',
                                                gap: 1,
                                                mb: 0.6,
                                                color: '#2d3748',
                                                background: 'rgba(255, 255, 255, 0.7)',
                                                borderRadius: 1.5,
                                                px: 1.5,
                                                py: 0.7
                                            }}
                                        >
                                            <Box component="span" sx={{ fontSize: '1.1rem', lineHeight: 1.2 }}>
                                                {item.icon}
                                            </Box>
                                            <Typography
                                                variant="body2"
                                                sx={{
                                                    fontSize: '0.85rem',
                                                    color: '#3b3b3b',
                                                    lineHeight: 1.35,
                                                    wordBreak: 'break-word'
                                                }}
                                            >
                                                {item.text}
                                            </Typography>
                                        </Box>
                                    ))}
                                </Box>
                            </Box>
                        </Box>

                        {/* Columna Login */}
                        <Box
                            sx={{
                                width: '100%',
                                display: 'flex',
                                flexDirection: 'column',
                                alignItems: 'center',
                                justifyContent: 'center'
                            }}
                        >
                            <Paper
                                elevation={24}
                                sx={{
                                    p: { xs: 2, sm: 2.5 },
                                    borderRadius: { xs: 3, sm: 4 },
                                    background: 'rgba(255, 255, 255, 0.72)',
                                    backdropFilter: 'blur(20px)',
                                    border: '1px solid rgba(255, 107, 53, 0.2)',
                                    width: '100%',
                                    maxWidth: { md: '560px' },
                                    mx: 'auto'
                                }}
                            >
                                {/* Header mobile */}
                                <Box
                                    sx={{
                                        textAlign: 'center',
                                        mb: { xs: 2, sm: 2.5 },
                                        display: { xs: 'block', md: 'none' }
                                    }}
                                    role="banner"
                                >
                                    <Box
                                        sx={{
                                            display: 'inline-flex',
                                            alignItems: 'center',
                                            justifyContent: 'center',
                                            width: { xs: 64, sm: 80 },
                                            height: { xs: 64, sm: 80 },
                                            borderRadius: '50%',
                                            background: 'linear-gradient(135deg, #ff6b35 0%, #f7931e 100%)',
                                            mb: 2,
                                            boxShadow: '0 8px 32px rgba(255, 107, 53, 0.3)'
                                        }}
                                        aria-label="Logo Doback Training"
                                    >
                                        <FireIcon sx={{ fontSize: { xs: 32, sm: 40 }, color: 'white' }} />
                                    </Box>
                                    <Typography
                                        variant="h4"
                                        component="h1"
                                        sx={{
                                            fontWeight: 700,
                                            color: '#1a1a2e',
                                            mb: 0.5,
                                            fontSize: { xs: '1.75rem', sm: '2.125rem' }
                                        }}
                                    >
                                        Doback Training
                                    </Typography>
                                    <Typography
                                        variant="body2"
                                        sx={{
                                            color: '#888',
                                            mt: 1,
                                            fontSize: { xs: '0.75rem', sm: '0.875rem' }
                                        }}
                                    >
                                        Analisis y reproduccion de jornadas operativas
                                    </Typography>
                                </Box>

                                {/* Formulario */}
                                <form onSubmit={handleSubmit} noValidate>
                                    {error && (
                                        <Alert
                                            severity="error"
                                            sx={{ mb: 3, borderRadius: 2 }}
                                            onClose={() => setError(null)}
                                            role="alert"
                                            aria-live="polite"
                                        >
                                            {error}
                                        </Alert>
                                    )}

                                    {isLocked && lockoutTime !== null && (
                                        <Alert
                                            severity="warning"
                                            sx={{ mb: 3, borderRadius: 2 }}
                                            role="alert"
                                            aria-live="polite"
                                        >
                                            <Typography variant="body2" sx={{ fontWeight: 600, mb: 0.5 }}>
                                                Cuenta temporalmente bloqueada
                                            </Typography>
                                            <Typography variant="body2">
                                                Demasiados intentos fallidos. Por favor, espera {Math.floor(lockoutTime / 60)}:{(lockoutTime % 60).toString().padStart(2, '0')} antes de intentar de nuevo.
                                            </Typography>
                                        </Alert>
                                    )}

                                    <TextField
                                        inputRef={emailInputRef}
                                        fullWidth
                                        label="Correo electronico"
                                        type="email"
                                        value={email}
                                        onChange={handleEmailChange}
                                        onBlur={() => {
                                            if (email && !validateEmail(email.trim())) {
                                                setEmailError('Por favor, introduce un email valido');
                                            }
                                        }}
                                        error={!!emailError}
                                        helperText={emailError}
                                        required
                                        disabled={loading || isLocked}
                                        autoComplete="email"
                                        autoFocus={!localStorage.getItem(REMEMBERED_EMAIL_KEY)}
                                        sx={{ mb: 1.5 }}
                                        InputProps={{
                                            startAdornment: (
                                                <InputAdornment position="start">
                                                    <EmailIcon sx={{ color: emailError ? 'error.main' : '#ff6b35' }} />
                                                </InputAdornment>
                                            )
                                        }}
                                        inputProps={{
                                            'aria-label': 'Correo electronico',
                                            'aria-required': 'true',
                                            'aria-invalid': !!emailError,
                                            'aria-describedby': emailError ? 'email-error' : undefined
                                        }}
                                    />

                                    <TextField
                                        fullWidth
                                        label="Contrasena"
                                        type={showPassword ? 'text' : 'password'}
                                        value={password}
                                        onChange={handlePasswordChange}
                                        error={!!passwordError}
                                        helperText={passwordError || (password && password.length < MIN_PASSWORD_LENGTH ? `${password.length}/${MIN_PASSWORD_LENGTH} caracteres` : undefined)}
                                        required
                                        disabled={loading || isLocked}
                                        autoComplete="current-password"
                                        autoFocus={!!localStorage.getItem(REMEMBERED_EMAIL_KEY)}
                                        sx={{ mb: 1.5 }}
                                        InputProps={{
                                            startAdornment: (
                                                <InputAdornment position="start">
                                                    <LockIcon sx={{ color: passwordError ? 'error.main' : '#ff6b35' }} />
                                                </InputAdornment>
                                            ),
                                            endAdornment: (
                                                <InputAdornment position="end">
                                                    <IconButton
                                                        onClick={() => setShowPassword(!showPassword)}
                                                        edge="end"
                                                        aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                                                        disabled={loading || isLocked}
                                                    >
                                                        {showPassword ? <VisibilityOffIcon /> : <VisibilityIcon />}
                                                    </IconButton>
                                                </InputAdornment>
                                            )
                                        }}
                                        inputProps={{
                                            'aria-label': 'Contrasena',
                                            'aria-required': 'true',
                                            'aria-invalid': !!passwordError,
                                            'aria-describedby': passwordError ? 'password-error' : undefined
                                        }}
                                    />

                                    <FormControlLabel
                                        control={
                                            <Checkbox
                                                checked={rememberMe}
                                                onChange={handleRememberMeChange}
                                                disabled={loading || isLocked}
                                                sx={{
                                                    color: '#ff6b35',
                                                    '&.Mui-checked': { color: '#ff6b35' }
                                                }}
                                                inputProps={{
                                                    'aria-label': 'Recordar sesion'
                                                }}
                                            />
                                        }
                                        label={
                                            <Typography variant="body2" color="text.secondary">
                                                Recordar mi email
                                            </Typography>
                                        }
                                        sx={{ mb: 1.5 }}
                                    />

                                    <Button
                                        type="submit"
                                        fullWidth
                                        variant="contained"
                                        size="large"
                                        disabled={loading || isLocked || !email.trim() || !password || !!emailError || !!passwordError}
                                        sx={{
                                            py: 1.5,
                                            borderRadius: 2,
                                            background: 'linear-gradient(135deg, #ff6b35 0%, #f7931e 100%)',
                                            fontWeight: 600,
                                            fontSize: '1rem',
                                            textTransform: 'none',
                                            boxShadow: '0 4px 20px rgba(255, 107, 53, 0.3)',
                                            '&:hover': {
                                                background: 'linear-gradient(135deg, #e55a2b 0%, #e8841a 100%)',
                                                boxShadow: '0 6px 24px rgba(255, 107, 53, 0.4)'
                                            },
                                            '&:disabled': {
                                                background: '#ccc',
                                                color: '#999'
                                            },
                                            transition: 'all 0.3s ease'
                                        }}
                                        aria-label="Acceder a Formacion"
                                    >
                                        {loading ? (
                                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                                                <CircularProgress size={20} sx={{ color: 'white' }} />
                                                <Typography variant="body2">Iniciando sesion...</Typography>
                                            </Box>
                                        ) : (
                                            'Acceder a Formacion'
                                        )}
                                    </Button>
                                </form>

                                {/* Footer */}
                                <Box
                                    sx={{
                                        mt: { xs: 1.5, sm: 2 },
                                        textAlign: 'center'
                                    }}
                                    role="contentinfo"
                                >
                                    <Typography
                                        variant="caption"
                                        color="text.secondary"
                                        sx={{
                                            fontSize: { xs: '0.7rem', sm: '0.75rem' }
                                        }}
                                    >
                                        Servicios de Emergencias · Formacion Profesional
                                    </Typography>
                                    <Typography
                                        variant="caption"
                                        sx={{
                                            display: 'block',
                                            mt: 0.5,
                                            color: '#aaa',
                                            fontSize: { xs: '0.65rem', sm: '0.7rem' }
                                        }}
                                    >
                                        Powered by DobackSoft
                                    </Typography>
                                </Box>
                            </Paper>

                            {/* Beneficios */}
                            <Box
                                sx={{
                                    mt: 1,
                                    px: { xs: 0, md: 1 },
                                    width: '100%',
                                    maxWidth: { md: '560px' }
                                }}
                            >
                                <Typography
                                    variant="subtitle1"
                                    sx={{
                                        color: '#ff6b35',
                                        fontWeight: 700,
                                        mb: 0.75,
                                        textAlign: 'center'
                                    }}
                                >
                                    Beneficios
                                </Typography>
                                {[
                                    { icon: '📈', text: 'Aprendizaje operativo guiado con ejemplos reales.' },
                                    { icon: '🧪', text: 'Analisis objetivo con comparativas y feedback.' }
                                ].map((item, index) => (
                                    <Box
                                        key={index}
                                        sx={{
                                            display: 'flex',
                                            alignItems: 'flex-start',
                                            gap: 1,
                                            mb: 0.5,
                                            color: '#2d3748',
                                            background: 'rgba(255, 255, 255, 0.7)',
                                            borderRadius: 1.5,
                                            px: 1.25,
                                            py: 0.55,
                                            border: '1px solid rgba(255, 107, 53, 0.12)'
                                        }}
                                    >
                                        <Box component="span" sx={{ fontSize: '1.1rem', lineHeight: 1.2 }}>
                                            {item.icon}
                                        </Box>
                                        <Typography
                                            variant="body2"
                                            sx={{
                                                fontSize: '0.82rem',
                                                color: '#3b3b3b',
                                                lineHeight: 1.35,
                                                wordBreak: 'break-word'
                                            }}
                                        >
                                            {item.text}
                                        </Typography>
                                    </Box>
                                ))}
                            </Box>
                        </Box>
                    </Box>
                </Box>
            </Container>
        </Box>
    );
};

export default LoginFormacion;
