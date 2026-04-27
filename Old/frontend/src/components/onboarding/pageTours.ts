/**
 * Registro de tours por página para modo EVALUACION.
 * Cada ruta tiene sus propios pasos que explican filtros, ranking, mapa, etc.
 */

import type { DriveStep } from 'driver.js';

export const PAGE_TOURS: Record<string, DriveStep[]> = {
  '/dashboard': [
    {
      element: '[data-tour="filters-bar"]',
      popover: {
        title: 'Filtros',
        description: 'Selecciona vehículos, rango de fechas y presets para filtrar los datos del panel.',
        side: 'bottom',
        align: 'start',
      },
    },
    {
      element: '[data-tour="kpis-grid"]',
      popover: {
        title: 'KPIs',
        description: 'Indicadores clave: horas de conducción, km recorridos, incidencias y tiempo con rotativo.',
        side: 'bottom',
        align: 'start',
      },
    },
    {
      element: '[data-tour="export-button"]',
      popover: {
        title: 'Exportar PDF',
        description: 'Genera un reporte PDF con las opciones que elijas. Puedes incluir mapas, gráficas y narrativas.',
        side: 'left',
        align: 'start',
      },
    },
  ],
  '/dashboard/panel': [
    {
      element: '[data-tour="filters-bar"]',
      popover: {
        title: 'Filtros',
        description: 'Selecciona vehículos, rango de fechas y presets para filtrar los datos del panel.',
        side: 'bottom',
        align: 'start',
      },
    },
    {
      element: '[data-tour="kpis-grid"]',
      popover: {
        title: 'KPIs',
        description: 'Indicadores clave: horas de conducción, km recorridos, incidencias y tiempo con rotativo.',
        side: 'bottom',
        align: 'start',
      },
    },
    {
      element: '[data-tour="export-button"]',
      popover: {
        title: 'Exportar PDF',
        description: 'Genera un reporte PDF con las opciones que elijas.',
        side: 'left',
        align: 'start',
      },
    },
  ],
  '/dashboard/velocidad': [
    {
      element: '[data-tour="velocidad-filters"]',
      popover: {
        title: 'Filtros',
        description: 'Filtra por severidad, tipo de vía, rotativo y otros criterios para el análisis de excesos de velocidad.',
        side: 'bottom',
        align: 'start',
      },
    },
    {
      element: '[data-tour="velocidad-ranking"]',
      popover: {
        title: 'Ranking',
        description: 'Lista de excesos de velocidad ordenados. Haz clic en uno para centrar el mapa en esa ubicación.',
        side: 'left',
        align: 'start',
      },
    },
    {
      element: '[data-tour="velocidad-mapa"]',
      popover: {
        title: 'Mapa',
        description: 'Visualización de excesos de velocidad en el mapa. Los colores indican severidad (grave, moderada, leve).',
        side: 'top',
        align: 'start',
      },
    },
  ],
  '/dashboard/puntos-negros': [
    {
      element: '[data-tour="puntos-filters"]',
      popover: {
        title: 'Filtros',
        description: 'Filtra por severidad, frecuencia mínima, rotativo y tipo de evento para los puntos negros.',
        side: 'bottom',
        align: 'start',
      },
    },
    {
      element: '[data-tour="puntos-ranking"]',
      popover: {
        title: 'Ranking',
        description: 'Zonas con mayor concentración de eventos. Haz clic para ver detalles y centrar el mapa.',
        side: 'left',
        align: 'start',
      },
    },
    {
      element: '[data-tour="puntos-mapa"]',
      popover: {
        title: 'Mapa',
        description: 'Mapa de puntos negros con clusters. Los colores indican severidad de los eventos de inestabilidad.',
        side: 'top',
        align: 'start',
      },
    },
  ],
  '/dashboard/sesiones': [
    {
      element: '[data-tour="sesiones-filters"]',
      popover: {
        title: 'Filtros',
        description: 'Filtra sesiones por vehículo y fechas. Los filtros globales también aplican aquí.',
        side: 'bottom',
        align: 'start',
      },
    },
    {
      element: '[data-tour="sesiones-ranking"]',
      popover: {
        title: 'Lista de sesiones',
        description: 'Sesiones ordenadas por duración, distancia o eventos. Selecciona una para ver la ruta en el mapa.',
        side: 'left',
        align: 'start',
      },
    },
    {
      element: '[data-tour="sesiones-mapa"]',
      popover: {
        title: 'Mapa',
        description: 'Ruta y eventos de la sesión seleccionada. Muestra el recorrido GPS y puntos de interés.',
        side: 'top',
        align: 'start',
      },
    },
  ],
  '/formacion/visor-operativo': [
    {
      element: '[data-tour="formacion-filters"]',
      popover: {
        title: 'Filtros del Visor',
        description: 'Selecciona vehículo y fecha. Vista Básica/Avanzada alterna entre timeline simplificado y vista con HUD 3D, gráficas y narrativas.',
        side: 'bottom',
        align: 'start',
      },
    },
    {
      element: '[data-tour="formacion-timeline"]',
      popover: {
        title: 'Timeline y Mapa',
        description: 'Timeline del día, mapa con ruta GPS y eventos. En Vista Avanzada: HUD 3D (roll, pitch, yaw, velocidad, aceleración), gráficas de estabilidad y reporte narrativo del día.',
        side: 'top',
        align: 'start',
      },
    },
    {
      element: '[data-tour="formacion-hud3d"]',
      popover: {
        title: 'HUD 3D',
        description: 'Roll, pitch, yaw, velocidad y aceleración en tiempo real. Solo en Vista Avanzada con datos.',
        side: 'left',
        align: 'start',
      },
    },
    {
      element: '[data-tour="formacion-graficas"]',
      popover: {
        title: 'Gráficas de Estabilidad',
        description: 'Acordeón con gráficas avanzadas de estabilidad del día.',
        side: 'top',
        align: 'start',
      },
    },
    {
      element: '[data-tour="formacion-narrativas"]',
      popover: {
        title: 'Reporte Narrativo del Día',
        description: 'Análisis IA que describe salidas, intervenciones y eventos. Clic en segmento para navegar al timeline.',
        side: 'top',
        align: 'start',
      },
    },
    {
      element: '[data-tour="export-button"]',
      popover: {
        title: 'Exportar PDF',
        description: 'Genera un reporte PDF del visor.',
        side: 'left',
        align: 'start',
      },
    },
  ],
  '/formacion/visor': [
    {
      element: '[data-tour="formacion-filters"]',
      popover: {
        title: 'Filtros del Visor',
        description: 'Selecciona vehículo y fecha. Vista Básica/Avanzada alterna entre timeline simplificado y vista con HUD 3D, gráficas y narrativas. Añadir nuevo caso guarda la sesión como caso de estudio. Evaluar sesión abre la evaluación del conductor. PDF exporta el análisis completo.',
        side: 'bottom',
        align: 'start',
      },
    },
    {
      element: '[data-tour="formacion-timeline"]',
      popover: {
        title: 'Timeline y Mapa',
        description: 'Área principal: timeline del día con sesiones, mapa con ruta GPS y eventos. Reproduce la sesión con los controles de reproducción.',
        side: 'top',
        align: 'start',
      },
    },
    {
      element: '[data-tour="formacion-hud3d"]',
      popover: {
        title: 'HUD 3D — Visualización en tiempo real',
        description: 'Muestra roll (inclinación lateral), pitch (inclinación longitudinal), yaw (orientación), velocidad y aceleración del vehículo en el punto actual del timeline. Solo visible en Vista Avanzada con datos cargados.',
        side: 'left',
        align: 'start',
      },
    },
    {
      element: '[data-tour="formacion-graficas"]',
      popover: {
        title: 'Gráficas Avanzadas de Estabilidad',
        description: 'Acordeón con gráficas de estabilidad del día. Expándelo para ver la evolución de las métricas a lo largo de la sesión.',
        side: 'top',
        align: 'start',
      },
    },
    {
      element: '[data-tour="formacion-narrativas"]',
      popover: {
        title: 'Reporte Narrativo del Día',
        description: 'Análisis generado por IA que describe lo que ocurre en cada tramo: salidas, intervenciones, eventos relevantes. Haz clic en un segmento para navegar al punto correspondiente en el timeline.',
        side: 'top',
        align: 'start',
      },
    },
    {
      element: '[data-tour="formacion-exportar"]',
      popover: {
        title: 'Exportar Word',
        description: 'Genera un reporte Word del visor (solo ADMIN). Incluye mapa, métricas y narrativas.',
        side: 'left',
        align: 'start',
      },
    },
    {
      element: '[data-tour="export-button"]',
      popover: {
        title: 'Exportar PDF',
        description: 'Genera un reporte PDF del visor con mapa, métricas y análisis. Se adapta a la página actual.',
        side: 'left',
        align: 'start',
      },
    },
  ],
  '/formacion/casos': [
    {
      element: '[data-tour="casos-list"]',
      popover: {
        title: 'Casos de estudio',
        description: 'Lista de casos guardados. Selecciona uno para analizarlo o compararlo.',
        side: 'right',
        align: 'start',
      },
    },
  ],
  '/formacion/comparador': [
    {
      element: '[data-tour="comparador-select"]',
      popover: {
        title: 'Comparador',
        description: 'Selecciona dos sesiones para comparar rutas, eventos y métricas lado a lado.',
        side: 'bottom',
        align: 'start',
      },
    },
  ],
  '/formacion/subida-manual': [
    {
      element: '[data-tour="subida-form"]',
      popover: {
        title: 'Subida manual',
        description: 'Sube archivos de sesión manualmente. Extrae el ID del archivo para asociarlo al vehículo correcto.',
        side: 'bottom',
        align: 'start',
      },
    },
  ],
  '/formacion/conductores': [
    {
      element: '[data-tour="conductores-list"]',
      popover: {
        title: 'Conductores',
        description: 'Lista de conductores de la organización. Gestiona su información y sesiones asociadas.',
        side: 'right',
        align: 'start',
      },
    },
  ],
  '/formacion/evaluacion': [
    {
      element: '[data-tour="evaluacion-list"]',
      popover: {
        title: 'Evaluación',
        description: 'Sesiones pendientes de evaluación. Selecciona una para evaluar al conductor.',
        side: 'right',
        align: 'start',
      },
    },
  ],
  '/dashboard/visor-operativo': [
    {
      element: '[data-tour="formacion-filters"]',
      popover: {
        title: 'Filtros',
        description: 'Selecciona vehículo y fecha. Vista Básica/Avanzada para HUD 3D, gráficas y narrativas.',
        side: 'bottom',
        align: 'start',
      },
    },
    {
      element: '[data-tour="formacion-timeline"]',
      popover: {
        title: 'Timeline y Mapa',
        description: 'Reproduce la sesión y visualiza eventos. El mapa muestra la ruta GPS. En Vista Avanzada: HUD 3D (roll, pitch, yaw, velocidad, aceleración), gráficas y reporte narrativo.',
        side: 'top',
        align: 'start',
      },
    },
    {
      element: '[data-tour="formacion-hud3d"]',
      popover: {
        title: 'HUD 3D',
        description: 'Roll, pitch, yaw, velocidad y aceleración en tiempo real. Solo en Vista Avanzada con datos.',
        side: 'left',
        align: 'start',
      },
    },
    {
      element: '[data-tour="formacion-graficas"]',
      popover: {
        title: 'Gráficas de Estabilidad',
        description: 'Acordeón con gráficas avanzadas de estabilidad.',
        side: 'top',
        align: 'start',
      },
    },
    {
      element: '[data-tour="formacion-narrativas"]',
      popover: {
        title: 'Reporte Narrativo del Día',
        description: 'Análisis IA que describe salidas, intervenciones y eventos. Clic en segmento para navegar al timeline.',
        side: 'top',
        align: 'start',
      },
    },
    {
      element: '[data-tour="export-button"]',
      popover: {
        title: 'Exportar PDF',
        description: 'Genera un reporte PDF del visor.',
        side: 'left',
        align: 'start',
      },
    },
  ],
  '/dashboard/estados-tiempos': [
    {
      element: '[data-tour="filters-bar"]',
      popover: {
        title: 'Filtros',
        description: 'Filtra por vehículo y fechas para ver estados operacionales.',
        side: 'bottom',
        align: 'start',
      },
    },
    {
      element: '[data-tour="estados-content"]',
      popover: {
        title: 'Estados y Tiempos',
        description: 'Distribución de estados operacionales (claves 0-5), evolución temporal y tabla resumen.',
        side: 'top',
        align: 'start',
      },
    },
  ],
  '/dashboard/tendencias': [
    {
      element: '[data-tour="filters-bar"]',
      popover: {
        title: 'Filtros',
        description: 'Selecciona vehículo y rango de fechas.',
        side: 'bottom',
        align: 'start',
      },
    },
    {
      element: '[data-tour="tendencias-content"]',
      popover: {
        title: 'Tendencias KPIs',
        description: 'Gráficas de tendencias: tiempo operativo, km, eventos y claves a lo largo del tiempo.',
        side: 'top',
        align: 'start',
      },
    },
  ],
};

/** Rutas que tienen TV Wall definido (mapa fullscreen o KPIs) */
export const TV_WALL_PAGES: string[] = [
  '/dashboard',
  '/dashboard/panel',
  '/dashboard/estados-tiempos',
  '/dashboard/velocidad',
  '/dashboard/puntos-negros',
  '/dashboard/sesiones',
  '/dashboard/visor-operativo',
  '/dashboard/tendencias',
  '/formacion/visor',
  '/formacion/comparador',
];

export function getTourForPath(pathname: string): DriveStep[] | null {
  const normalized = pathname.replace(/\/$/, '').split('?')[0] || '/';
  return PAGE_TOURS[normalized] ?? null;
}

export function hasTVWallForPath(pathname: string): boolean {
  const normalized = pathname.replace(/\/$/, '') || '/';
  return TV_WALL_PAGES.includes(normalized);
}
