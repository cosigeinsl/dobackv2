export interface WorldNode {
  id: string;
  title: string;
  kind: 'code' | 'docs' | 'risk' | 'decision' | 'action';
  summary: string;
}

export interface ContradictionItem {
  title: string;
  severity: 'high' | 'medium' | 'low';
  detail: string;
  evidence: string;
}

export interface ActionItem {
  title: string;
  owner: string;
  outcome: string;
}

export interface AuditItem {
  step: string;
  source: string;
  note: string;
}

export const pillars = [
  'Local-first',
  'Open source',
  'Auditable',
  'World Reveal first',
];

export const worldNodes: WorldNode[] = [
  {
    id: '01',
    title: 'Vision',
    kind: 'docs',
    summary: 'La propuesta quiere convertir proyectos complejos en mundos entendibles.',
  },
  {
    id: '02',
    title: 'Codebase',
    kind: 'code',
    summary: 'DobackSoft aporta backend, frontend, training y reglas de producto reales.',
  },
  {
    id: '03',
    title: 'Contradictions',
    kind: 'risk',
    summary: 'La vision es potente, pero el mensaje actual mezcla producto, demo y futuro.',
  },
  {
    id: '04',
    title: 'Hero 7x7',
    kind: 'decision',
    summary: 'Debe abrir la puerta del universo, no cargar todo el valor del MVP.',
  },
  {
    id: '05',
    title: 'World Map',
    kind: 'action',
    summary: 'La primera salida visible debe ser mapa, historia, contradicciones y acciones.',
  },
  {
    id: '06',
    title: 'Audit Trail',
    kind: 'action',
    summary: 'Cada afirmacion importante necesita fuentes y pasos trazables.',
  },
];

export const contradictions: ContradictionItem[] = [
  {
    title: 'Vision enorme, puerta publica difusa',
    severity: 'high',
    detail:
      'La idea central es ambiciosa, pero todavia no tenia una primera experiencia publica nitida y explicable en segundos.',
    evidence: 'Auditoria del chat fundacional y documentos de formacion.',
  },
  {
    title: '3D potente, pero no primer valor',
    severity: 'medium',
    detail:
      'Las experiencias de simulacion son memorables y utiles como identidad, pero no deben desplazar la traduccion del proyecto a mundo.',
    evidence: 'TrainingFireRescueSimulatorPage + RolloverSimulationPage + roadmap futuro.',
  },
  {
    title: 'Lenguaje interno demasiado visible',
    severity: 'medium',
    detail:
      'Terminos como agentes, MCP, orquestacion y comparacion iterativa son validos por dentro, pero no pueden liderar la primera capa publica.',
    evidence: 'Analisis estrategico y principios editoriales.',
  },
];

export const actions: ActionItem[] = [
  {
    title: 'Construir World Reveal MVP',
    owner: 'Producto + Frontend',
    outcome: 'Entrada clara con mapa del mundo, historia ejecutiva y action stack.',
  },
  {
    title: 'Conector inicial a DobackSoft',
    owner: 'Arquitectura',
    outcome: 'Primer caso real con fuentes, contradicciones y trazabilidad.',
  },
  {
    title: 'Definir Founder Mode',
    owner: 'Narrativa + Producto',
    outcome: 'Programa cerrado con valor real y lenguaje sin humo.',
  },
];

export const auditTrail: AuditItem[] = [
  {
    step: 'Read',
    source: 'docs/VISION_FORMACION_VEHICULOS_EMERGENCIA.md',
    note: 'Base mas solida de vision funcional encontrada en el repo.',
  },
  {
    step: 'Inspect',
    source: 'frontend/src/pages/training/TrainingFireRescueSimulatorPage.tsx',
    note: 'Prueba de que el proyecto ya sabe construir experiencias tacticas con identidad.',
  },
  {
    step: 'Inspect',
    source: 'frontend/src/pages/training/RolloverSimulationPage.tsx',
    note: 'Prueba de lenguaje visual y telemetrico reutilizable para la entrada publica.',
  },
  {
    step: 'Audit',
    source: 'Artificial World Masterplan',
    note: 'Fuente principal de la vision, el heroe 7x7 y la ambicion del producto.',
  },
];

