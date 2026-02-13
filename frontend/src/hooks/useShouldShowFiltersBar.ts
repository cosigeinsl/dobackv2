import { useLocation } from 'react-router-dom';

/**
 * Hook para determinar si la barra de filtros global debe mostrarse según la ruta actual.
 * 
 * La barra se muestra en la mayoría de páginas principales, pero se oculta en:
 * - Rutas de formación (tienen su propio layout)
 * - Visor standalone (tiene su propio layout)
 * - Páginas de administración específicas que no necesitan filtros
 */
export const useShouldShowFiltersBar = (): boolean => {
    const location = useLocation();
    const pathname = location.pathname;

    // Rutas donde NO mostrar la barra
    const hiddenRoutes = [
        '/formacion',           // Layout de formación tiene su propia navegación
        '/visor',               // Visor standalone
        '/login',                // Páginas de autenticación
        '/login-simple',
        '/login-visor',
        '/login-formacion',
        '/register',
        '/settings',             // Configuración no necesita filtros
        '/profile',              // Perfil no necesita filtros
        '/perfil',
    ];

    // Si la ruta empieza con /formacion, verificar si necesita la barra (visor, comparador, casos)
    if (pathname.startsWith('/formacion')) {
        // Permitir la barra en visor, comparador y casos (para botón PDF)
        if (pathname === '/formacion/visor' ||
            pathname === '/formacion/visor-operativo' ||
            pathname.startsWith('/formacion/visor-operativo') ||
            pathname === '/formacion/comparador' ||
            pathname === '/formacion/casos') {
            return true;
        }
        // Para subida-manual, evaluacion, conductores: ocultar la barra
        return false;
    }

    // Verificar si la ruta actual está en la lista de ocultas (después de verificar /formacion)
    const shouldHide = hiddenRoutes.some(route => pathname.startsWith(route));

    // Si la ruta es exactamente /visor, ocultar
    if (pathname === '/visor') {
        return false;
    }

    // Para todas las demás rutas, mostrar la barra
    return !shouldHide;
};
