/**
 * Sistema de diseño del módulo Training.
 * Unificado: designTokens + studentsListTokens. Estética bold/branded.
 */
export const designTokens = {
  /** Breakpoints (px) */
  breakpoints: {
    xs: 390,
    sm: 640,
    md: 768,
    lg: 1024,
    xl: 1440,
  },

  /** Paleta de colores */
  palette: {
    primary: {
      main: '#0d47a1',
      light: '#1565c0',
      dark: '#0a3d91',
    },
    secondary: {
      main: '#1976d2',
      light: '#42a5f5',
      dark: '#1565c0',
    },
    accent: '#00bcd4',
    neutral: {
      50: '#f0f4f8',
      100: '#e8eef5',
      200: '#dde4ec',
      300: '#cbd5e1',
      400: '#94a3b8',
      500: '#64748b',
      600: '#475569',
      700: '#334155',
    },
    success: '#16a34a',
    warning: '#d97706',
    error: '#dc2626',
    info: '#0284c7',
  },

  /** Tipografía - Plus Jakarta Sans */
  typography: {
    fontFamily: '"Plus Jakarta Sans", "Roboto", "Helvetica", "Arial", sans-serif',
    h1: { fontSize: '1.5rem', fontWeight: 600 },
    h2: { fontSize: '1.25rem', fontWeight: 600 },
    h3: { fontSize: '1.125rem', fontWeight: 600 },
    body: { fontSize: '0.9rem', fontWeight: 400 },
    bodyMedium: { fontSize: '0.9rem', fontWeight: 500 },
    caption: { fontSize: '0.8rem', fontWeight: 500 },
    captionLight: { fontSize: '0.8rem', fontWeight: 400 },
  },

  /** Espaciado (px) */
  spacing: {
    xs: 4,
    sm: 8,
    md: 12,
    lg: 16,
    xl: 24,
    xxl: 32,
  },

  /** Sombras */
  shadows: {
    sm: '0 2px 4px rgba(0,0,0,0.06), 0 1px 2px rgba(0,0,0,0.04)',
    md: '0 4px 12px rgba(0,0,0,0.08), 0 2px 4px rgba(0,0,0,0.04)',
    lg: '0 8px 24px rgba(0,0,0,0.12), 0 4px 8px rgba(0,0,0,0.06)',
  },

  /** Radios de borde - sin redondeo */
  borderRadius: {
    sm: 0,
    md: 0,
    lg: 0,
    pill: 0,
  },

  /** Transiciones y motion (frontend-design-system) */
  transition: '0.2s ease',
  duration: {
    fast: 150,
    normal: 200,
    slow: 300,
  },
  ease: {
    inOut: 'cubic-bezier(0.4, 0, 0.2, 1)',
    out: 'cubic-bezier(0, 0, 0.2, 1)',
    in: 'cubic-bezier(0.4, 0, 1, 1)',
  },

  /** Página y tabla (unificado con studentsListTokens) */
  pageBg: '#faf9f8',
  tableRowBg: '#ffffff',
  tableBorder: 'rgba(13,71,161,0.15)',

  /** Estilos derivados para componentes */
  header: {
    background: 'linear-gradient(135deg, #ffffff 0%, #f0f4f8 100%)',
    borderBottom: '1px solid rgba(13,71,161,0.12)',
    boxShadow: '0 2px 8px rgba(0,0,0,0.06)',
  },
  mainBg: {
    background: '#f0f4f8',
    minHeight: '100%',
  },
  sidebar: {
    width: 240,
    background: '#ffffff',
    borderRight: '1px solid rgba(0,0,0,0.08)',
    boxShadow: '1px 0 4px rgba(0,0,0,0.04)',
  },
  card: {
    border: '1px solid rgba(0,0,0,0.06)',
    boxShadow: '0 4px 12px rgba(0,0,0,0.08), 0 2px 4px rgba(0,0,0,0.04)',
    borderRadius: 0,
    transition: 'all 0.2s ease',
    '&:hover': {
      boxShadow: '0 8px 24px rgba(0,0,0,0.1), 0 4px 8px rgba(0,0,0,0.06)',
      transform: 'translateY(-2px)',
    },
  },
  contentCard: {
    border: '1px solid rgba(0,0,0,0.06)',
    boxShadow: '0 2px 8px rgba(0,0,0,0.06)',
    borderRadius: 0,
    transition: 'box-shadow 0.2s ease',
    '&:hover': {
      boxShadow: '0 4px 12px rgba(0,0,0,0.08)',
    },
  },
  paper: {
    border: '1px solid rgba(0,0,0,0.06)',
    boxShadow: '0 4px 12px rgba(0,0,0,0.06), 0 2px 4px rgba(0,0,0,0.04)',
    borderRadius: 0,
  },
  /** Encabezados tabla: fondo azul sólido + texto blanco, compacto */
  tableHeader: {
    background: '#0d47a1 !important',
    fontWeight: 700,
    fontSize: '0.75rem',
    textTransform: 'uppercase' as const,
    letterSpacing: '0.05em',
    color: '#ffffff !important',
    borderBottom: 'none !important',
    padding: '6px 8px',
    '& .MuiTableSortLabel-root': { color: '#ffffff !important' },
    '& .MuiTableSortLabel-icon': { color: 'rgba(255,255,255,0.9) !important' },
    '&.MuiTableCell-root': { color: '#ffffff !important' },
  },
  btnPrimary: {
    borderRadius: 0,
    boxShadow: '0 2px 8px rgba(13,71,161,0.35)',
    '&:hover': {
      boxShadow: '0 4px 12px rgba(13,71,161,0.45)',
      transform: 'translateY(-1px)',
    },
  },
} as const;
