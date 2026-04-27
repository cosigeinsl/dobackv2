// Deck Navigation System — Gentleman Kanagawa Theme

const toneColors = {
  blue: '#7fb4ca',
  green: '#b7cc85',
  yellow: '#dfbd76',
  red: '#cb7c94',
  purple: '#a3b5d6',
  magenta: '#ff8dd7',
  orange: '#deba87',
  cyan: '#7aa89f'
};

const slides = [
  // Module 0: Intro
  {
    module: 0,
    tone: "blue",
    kicker: "01 · QUIÉN SOY",
    title: "Antonio Hermoso",
    content: `
      <p style="--i: 0" class="slide-subtitle">Desarrollador full-stack · Arquitecto de software · Fundador de DobackSoft</p>
      <div class="tag-group" style="--i: 1">
        <span class="tag-label">Experiencia</span>
        <span class="chip">15+ años</span>
        <span class="chip">GDE</span>
        <span class="chip">Microsoft MVP</span>
      </div>
      <div class="tag-group" style="--i: 2">
        <span class="tag-label">Producto</span>
        <span class="chip">DobackSoft</span>
        <span class="chip">B2B SaaS</span>
        <span class="chip">Telemetría vehicular</span>
        <span class="chip">Flotas de emergencia</span>
      </div>
    `,
    svg: null
  },
  {
    module: 0,
    tone: "blue",
    kicker: "02 · EXPERTISE",
    title: "Arquitectura & Desarrollo",
    content: `
      <div class="tag-group" style="--i: 0">
        <span class="tag-label">Frontend</span>
        <span class="chip">Angular</span>
        <span class="chip">React</span>
        <span class="chip">Zustand</span>
        <span class="chip">Signals</span>
        <span class="chip">Redux</span>
      </div>
      <div class="tag-group" style="--i: 1">
        <span class="tag-label">Backend</span>
        <span class="chip">Node.js</span>
        <span class="chip">Express</span>
        <span class="chip">Prisma</span>
        <span class="chip">PostgreSQL</span>
      </div>
      <div class="tag-group" style="--i: 2">
        <span class="tag-label">Arquitectura</span>
        <span class="chip">Clean</span>
        <span class="chip">Hexagonal</span>
        <span class="chip">Screaming</span>
        <span class="chip">Atomic Design</span>
      </div>
      <div class="tag-group" style="--i: 3">
        <span class="tag-label">Testing</span>
        <span class="chip">Jest</span>
        <span class="chip">Playwright</span>
        <span class="chip">Vitest</span>
      </div>
    `,
    svg: null
  },
  // Module 1: Ecosystem
  {
    module: 1,
    tone: "green",
    kicker: "03 · ECOSISTEMA",
    title: "Mi Stack de AI",
    content: `
      <div class="tag-group" style="--i: 0">
        <span class="tag-label">IDE & Agentes</span>
        <span class="chip">OpenCode</span>
        <span class="chip">Claude Code</span>
      </div>
      <div class="tag-group" style="--i: 1">
        <span class="tag-label">Auditoría & Código</span>
        <span class="chip">Claude (Anthropic)</span>
        <span class="chip">Opus</span>
      </div>
      <div class="tag-group" style="--i: 2">
        <span class="tag-label">Prototipado</span>
        <span class="chip">ChatGPT</span>
        <span class="chip">GPT-4o</span>
      </div>
      <div class="tag-group" style="--i: 3">
        <span class="tag-label">Contexto amplio</span>
        <span class="chip">Gemini</span>
        <span class="chip">1M tokens</span>
      </div>
    `,
    svg: null
  },
  {
    module: 1,
    tone: "green",
    kicker: "04 · HERRAMIENTAS",
    title: "Integraciones IA",
    content: `
      <div class="tag-group" style="--i: 0">
        <span class="tag-label">Telemetría</span>
        <span class="chip">Webfleet</span>
        <span class="chip">TomTom SDK</span>
      </div>
      <div class="tag-group" style="--i: 1">
        <span class="tag-label">Generación de assets</span>
        <span class="chip">Firefly</span>
      </div>
      <div class="tag-group" style="--i: 2">
        <span class="tag-label">Framework de agentes</span>
        <span class="chip">Gentle-AI</span>
      </div>
      <div class="tag-group" style="--i: 3">
        <span class="tag-label">Knowledge base</span>
        <span class="chip">cosigein-core</span>
        <span class="chip">pgvector</span>
        <span class="chip">RAG</span>
      </div>
    `,
    svg: null
  },
  // Module 2: DobackSoft
  {
    module: 2,
    tone: "yellow",
    kicker: "05 · DOBACKSOFT",
    title: "El Producto",
    content: `
      <p style="--i: 0">Plataforma multi-tenant de análisis de estabilidad y telemetría vehicular.</p>
      <p style="--i: 1">Procesa datos CAN/GPS de vehículos de emergencia: bomberos, policía, ambulancias.</p>
      <div class="tag-group" style="--i: 2">
        <span class="tag-label">Módulos</span>
        <span class="chip">Panel</span>
        <span class="chip">Estabilidad</span>
        <span class="chip">Telemetría</span>
        <span class="chip">IA</span>
        <span class="chip">Geofences</span>
        <span class="chip">Reportes</span>
      </div>
    `,
    svg: null
  },
  {
    module: 2,
    tone: "yellow",
    kicker: "06 · ARQUITECTURA",
    title: "Tech Stack V3",
    content: `
      <div class="tag-group" style="--i: 0">
        <span class="tag-label">Backend</span>
        <span class="chip">Node.js</span>
        <span class="chip">Express</span>
        <span class="chip">Prisma</span>
        <span class="chip">PostgreSQL</span>
        <span class="chip">Redis</span>
      </div>
      <div class="tag-group" style="--i: 1">
        <span class="tag-label">Frontend</span>
        <span class="chip">React</span>
        <span class="chip">Zustand</span>
        <span class="chip">React Query</span>
        <span class="chip">TypeScript</span>
      </div>
      <div class="tag-group" style="--i: 2">
        <span class="tag-label">Infra</span>
        <span class="chip">Docker</span>
        <span class="chip">Valhalla</span>
        <span class="chip">PostGIS</span>
      </div>
      <div class="tag-group" style="--i: 3">
        <span class="tag-label">APIs</span>
        <span class="chip">REST</span>
        <span class="chip">WebSocket</span>
        <span class="chip">multi-tenant</span>
      </div>
    `,
    svg: null
  },
  // Module 3: Audit
  {
    module: 3,
    tone: "red",
    kicker: "07 · AUDITORÍA",
    title: "Forensic AI Audit",
    content: `
      <p style="--i: 0">Sistema de auditoría forense adversarial con 13 agentes especializados.</p>
      <p style="--i: 1">Cada dimensión evaluada por 2 jueces ciegos en paralelo.</p>
      <p style="--i: 2">Protocolo: re-judge iterativo hasta consenso o escalación.</p>
    `,
    svg: null
  },
  {
    module: 3,
    tone: "red",
    kicker: "08 · HALLAZGOS",
    title: "CRITICALs Encontrados",
    content: `
      <div class="finding critical" style="--i: 0">
        <span class="severity-dot"></span>
        <span class="finding-text">Dockerfile CMD — Apunta a app.js incorrecto</span>
      </div>
      <div class="finding critical" style="--i: 1">
        <span class="severity-dot"></span>
        <span class="finding-text">Dockerfile EXPOSE — Puerto 3000 vs 9998</span>
      </div>
      <div class="finding critical" style="--i: 2">
        <span class="severity-dot"></span>
        <span class="finding-text">uploadOps.ts — Rutas admin SIN autenticación</span>
      </div>
      <div class="finding warning" style="--i: 3">
        <span class="severity-dot"></span>
        <span class="finding-text">Controllers — Usan req.user?.organizationId en vez de req.orgId</span>
      </div>
    `,
    svg: null
  },
  // Module 4: Stats
  {
    module: 4,
    tone: "purple",
    kicker: "09 · NÚMEROS",
    title: "El Codebase",
    content: `
      <div class="stat-grid">
        <div class="stat" data-target="898"><span class="stat-num">0</span><span class="stat-label">Backend (.ts)</span></div>
        <div class="stat" data-target="768"><span class="stat-num">0</span><span class="stat-label">Frontend (.tsx)</span></div>
        <div class="stat" data-target="1666"><span class="stat-num">0</span><span class="stat-label">Total archivos</span></div>
        <div class="stat" data-target="170"><span class="stat-num">0</span><span class="stat-label">tipos any</span></div>
      </div>
    `,
    svg: null
  },
  {
    module: 4,
    tone: "purple",
    kicker: "10 · MULTI-TENANT",
    title: "Modelo de Seguridad",
    content: `
      <div class="finding critical" style="--i: 0">
        <span class="severity-dot" style="background:var(--purple);box-shadow:none;animation:none"></span>
        <span class="finding-text">Handlers usan SOLO <strong>req.orgId</strong> (no query/body)</span>
      </div>
      <div class="finding critical" style="--i: 1; border-color: var(--purple)">
        <span class="severity-dot" style="background:var(--purple);box-shadow:none;animation:none"></span>
        <span class="finding-text">Middleware <strong>requireOrg</strong> es el único que lee organizationId</span>
      </div>
      <div class="finding critical" style="--i: 2; border-color: var(--purple)">
        <span class="severity-dot" style="background:var(--purple);box-shadow:none;animation:none"></span>
        <span class="finding-text">Auth chain: <strong>authenticate → requireOrg</strong></span>
      </div>
      <div class="finding warning" style="--i: 3; border-color: var(--green)">
        <span class="severity-dot" style="background:var(--green);box-shadow:none;animation:none"></span>
        <span class="finding-text">ADMIN override · MANAGER solo ve su org</span>
      </div>
    `,
    svg: null
  },
  // Module 5: Next
  {
    module: 5,
    tone: "cyan",
    kicker: "11 · PRÓXIMOS PASOS",
    title: "Plan de Remediación",
    content: `
      <div class="timeline">
        <div class="timeline-item" style="--i: 0"><span class="timeline-marker">1</span><span class="timeline-text">Fix Dockerfile (CMD + EXPOSE)</span></div>
        <div class="timeline-item" style="--i: 1"><span class="timeline-marker">2</span><span class="timeline-text">Agregar auth a uploadOps.ts</span></div>
        <div class="timeline-item" style="--i: 2"><span class="timeline-marker">3</span><span class="timeline-text">Migrar controllers a req.orgId</span></div>
        <div class="timeline-item" style="--i: 3"><span class="timeline-marker">4</span><span class="timeline-text">Reducir tipos any progresivamente</span></div>
      </div>
    `,
    svg: null
  },
  {
    module: 5,
    tone: "cyan",
    kicker: "12 · CONTACTO",
    title: "¿Conversamos?",
    content: `
      <div class="contact-list">
        <a class="contact-item" href="mailto:antonio@dobacksoft.com" style="--i: 0"><span class="contact-icon">@</span>antonio@dobacksoft.com</a>
        <a class="contact-item" href="https://github.com/hermoso92" style="--i: 1"><span class="contact-icon">&lt;/&gt;</span>github.com/hermoso92</a>
      </div>
      <p class="deck-credit" style="--i: 2">Deck generado con AI · Gentleman Kanagawa Theme</p>
    `,
    svg: null
  }
];

// Module definitions
const modules = [
  { name: "Quién soy", first: 0 },
  { name: "Ecosistema AI", first: 2 },
  { name: "DobackSoft", first: 4 },
  { name: "Auditoría", first: 6 },
  { name: "Stats", first: 8 },
  { name: "Contacto", first: 10 }
];

const modeMap = {
  0: "NORMAL",
  1: "COMMAND",
  2: "INSERT",
  3: "VISUAL",
  4: "REPLACE",
  5: "TERMINAL"
};

let current = 0;
let focusMode = false;
let countersAnimated = false;

// ─── SVG Generators ───────────────────────────────────────────────

const svgGenerators = {
  // Slide 0 — Terminal card
  0: (tone) => {
    const c = toneColors[tone];
    return `
    <svg viewBox="0 0 400 280" xmlns="http://www.w3.org/2000/svg" font-family="monospace">
      <rect width="400" height="280" fill="#1c212c" rx="12"/>
      <rect x="30" y="24" width="340" height="232" rx="10" fill="#0d1117" stroke="${c}" stroke-width="1" stroke-opacity="0.4"/>
      <circle cx="54" cy="44" r="5" fill="#cb7c94"/>
      <circle cx="72" cy="44" r="5" fill="#dfbd76"/>
      <circle cx="90" cy="44" r="5" fill="#b7cc85"/>
      <text x="200" y="44" text-anchor="middle" font-size="10" fill="#8394A3" opacity="0.5">antonio@doback — zsh</text>
      <line x1="30" y1="58" x2="370" y2="58" stroke="${c}" stroke-opacity="0.1"/>
      <text x="46" y="82" font-size="12" fill="#8394A3">~</text>
      <text x="60" y="82" font-size="12" fill="${c}">❯</text>
      <text x="74" y="82" font-size="12" fill="#f3f6f9">whoami</text>
      <text x="46" y="102" font-size="12" fill="${c}">Antonio Hermoso — GDE · MVP</text>
      <text x="46" y="126" font-size="12" fill="#8394A3">~</text>
      <text x="60" y="126" font-size="12" fill="${c}">❯</text>
      <text x="74" y="126" font-size="12" fill="#f3f6f9">stack --list</text>
      <text x="46" y="146" font-size="12" fill="${c}">React · Node · PostgreSQL · TypeScript</text>
      <text x="46" y="170" font-size="12" fill="#8394A3">~</text>
      <text x="60" y="170" font-size="12" fill="${c}">❯</text>
      <text x="74" y="170" font-size="12" fill="#f3f6f9">dobacksoft --version</text>
      <text x="46" y="190" font-size="12" fill="${c}">v3.0.0 (multi-tenant SaaS)</text>
      <text x="46" y="214" font-size="12" fill="#8394A3">~</text>
      <text x="60" y="214" font-size="12" fill="${c}">❯</text>
      <rect x="74" y="204" width="7" height="13" fill="${c}" opacity="0.8">
        <animate attributeName="opacity" values="0.8;0;0.8" dur="1s" repeatCount="indefinite"/>
      </rect>
    </svg>`;
  },

  // Slide 1 — Radar chart
  1: (tone) => {
    const c = toneColors[tone];
    const cx = 200, cy = 135, R = 90;
    const labels = ['Frontend', 'Backend', 'Arch', 'Testing', 'DevOps', 'AI'];
    const levels = [0.88, 0.78, 0.92, 0.72, 0.68, 0.82];
    const pt = (i, r) => {
      const a = (Math.PI / 3) * i - Math.PI / 2;
      return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
    };
    const hex = (r) => labels.map((_, i) => pt(i, r)).map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ') + ' Z';
    const data = levels.map((l, i) => pt(i, R * l)).map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ') + ' Z';
    const axes = labels.map((_, i) => { const [x, y] = pt(i, R); return `<line x1="${cx}" y1="${cy}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" stroke="${c}" stroke-opacity="0.12"/>`; }).join('');
    const dots = levels.map((l, i) => { const [x, y] = pt(i, R * l); return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3.5" fill="${c}"/>`; }).join('');
    const lbls = labels.map((l, i) => { const [x, y] = pt(i, R + 18); return `<text x="${x.toFixed(1)}" y="${(y + 4).toFixed(1)}" text-anchor="middle" font-size="10" fill="#A1AABB" font-weight="500">${l}</text>`; }).join('');
    return `
    <svg viewBox="0 0 400 280" xmlns="http://www.w3.org/2000/svg" font-family="Space Grotesk, sans-serif">
      <defs>
        <linearGradient id="rg1" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="${c}" stop-opacity="0.2"/>
          <stop offset="100%" stop-color="${c}" stop-opacity="0.05"/>
        </linearGradient>
      </defs>
      <rect width="400" height="280" fill="#1c212c" rx="12"/>
      <path d="${hex(R)}" fill="none" stroke="${c}" stroke-opacity="0.1"/>
      <path d="${hex(R * 0.66)}" fill="none" stroke="${c}" stroke-opacity="0.07"/>
      <path d="${hex(R * 0.33)}" fill="none" stroke="${c}" stroke-opacity="0.04"/>
      ${axes}
      <path d="${data}" fill="url(#rg1)" stroke="${c}" stroke-width="2"/>
      ${dots}
      ${lbls}
    </svg>`;
  },

  // Slide 2 — Orbital diagram
  2: (tone) => {
    const c = toneColors[tone];
    const cx = 200, cy = 140;
    const sats = [
      { name: 'OpenCode', rx: 130, ry: 55, angle: 30, r: 20 },
      { name: 'Claude', rx: 155, ry: 65, angle: 120, r: 22 },
      { name: 'ChatGPT', rx: 130, ry: 55, angle: 210, r: 18 },
      { name: 'Gemini', rx: 155, ry: 65, angle: 310, r: 17 }
    ];
    const orbits = [75, 115, 155].map((r, i) =>
      `<ellipse cx="${cx}" cy="${cy}" rx="${r}" ry="${r * 0.43}" fill="none" stroke="${c}" stroke-opacity="${0.08 + i * 0.04}" stroke-dasharray="3 5"/>`
    ).join('');
    const satEls = sats.map(s => {
      const a = s.angle * Math.PI / 180;
      const x = cx + s.rx * Math.cos(a);
      const y = cy + s.ry * Math.sin(a);
      return `
        <circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${s.r}" fill="#232a36" stroke="${c}" stroke-width="1.5"/>
        <text x="${x.toFixed(1)}" y="${(y + 4).toFixed(1)}" text-anchor="middle" font-size="${s.r > 18 ? 9 : 8}" fill="${c}" font-weight="500">${s.name}</text>`;
    }).join('');
    return `
    <svg viewBox="0 0 400 280" xmlns="http://www.w3.org/2000/svg" font-family="Space Grotesk, sans-serif">
      <rect width="400" height="280" fill="#1c212c" rx="12"/>
      ${orbits}
      <circle cx="${cx}" cy="${cy}" r="30" fill="#232a36" stroke="${c}" stroke-width="2"/>
      <text x="${cx}" y="${cy + 1}" text-anchor="middle" font-size="10" font-weight="bold" fill="${c}" dominant-baseline="middle">AI</text>
      <g class="orbit-rotate">${satEls}</g>
    </svg>`;
  },

  // Slide 3 — Connected grid
  3: (tone) => {
    const c = toneColors[tone];
    const cards = [
      { abbr: 'WF', label: 'Webfleet', x: 60, y: 50 },
      { abbr: 'FF', label: 'Firefly', x: 230, y: 50 },
      { abbr: 'GA', label: 'Gentle-AI', x: 60, y: 160 },
      { abbr: 'CS', label: 'cosigein', x: 230, y: 160 }
    ];
    const w = 110, h = 80;
    const lines = [
      [60 + w, 50 + h / 2, 230, 50 + h / 2],
      [60 + w, 160 + h / 2, 230, 160 + h / 2],
      [60 + w / 2, 50 + h, 60 + w / 2, 160],
      [230 + w / 2, 50 + h, 230 + w / 2, 160]
    ];
    return `
    <svg viewBox="0 0 400 280" xmlns="http://www.w3.org/2000/svg" font-family="Space Grotesk, sans-serif">
      <rect width="400" height="280" fill="#1c212c" rx="12"/>
      ${lines.map(l => `<line x1="${l[0]}" y1="${l[1]}" x2="${l[2]}" y2="${l[3]}" stroke="${c}" stroke-opacity="0.15" stroke-dasharray="4 4"/>`).join('')}
      ${cards.map(cd => `
        <rect x="${cd.x}" y="${cd.y}" width="${w}" height="${h}" rx="10" fill="#232a36" stroke="${c}" stroke-width="1.5" stroke-opacity="0.5"/>
        <text x="${cd.x + w / 2}" y="${cd.y + 34}" text-anchor="middle" font-size="22" font-weight="bold" fill="${c}">${cd.abbr}</text>
        <text x="${cd.x + w / 2}" y="${cd.y + 56}" text-anchor="middle" font-size="11" fill="#8394A3">${cd.label}</text>
      `).join('')}
    </svg>`;
  },

  // Slide 4 — Architecture layers
  4: (tone) => {
    const c = toneColors[tone];
    const layers = [
      { label: 'React + TypeScript', y: 55, icon: '◻' },
      { label: 'Node.js + Express + Prisma', y: 125, icon: '⬡' },
      { label: 'PostgreSQL + Redis + PostGIS', y: 195, icon: '⬢' }
    ];
    return `
    <svg viewBox="0 0 400 280" xmlns="http://www.w3.org/2000/svg" font-family="Space Grotesk, sans-serif">
      <defs>
        <marker id="arr4" markerWidth="8" markerHeight="6" refX="8" refY="3" orient="auto">
          <path d="M0,0 L8,3 L0,6" fill="${c}" fill-opacity="0.5"/>
        </marker>
      </defs>
      <rect width="400" height="280" fill="#1c212c" rx="12"/>
      <!-- Vehicle icon -->
      <text x="200" y="32" text-anchor="middle" font-size="18" fill="${c}" opacity="0.4">🚒</text>
      ${layers.map(l => `
        <rect x="65" y="${l.y}" width="270" height="48" rx="8" fill="#232a36" stroke="${c}" stroke-width="1" stroke-opacity="0.4"/>
        <text x="200" y="${l.y + 30}" text-anchor="middle" font-size="12" fill="${c}" font-weight="500">${l.label}</text>
      `).join('')}
      <line x1="200" y1="103" x2="200" y2="125" stroke="${c}" stroke-opacity="0.3" marker-end="url(#arr4)"/>
      <line x1="200" y1="173" x2="200" y2="195" stroke="${c}" stroke-opacity="0.3" marker-end="url(#arr4)"/>
      <text x="200" y="268" text-anchor="middle" font-size="9" fill="#8394A3" opacity="0.5">multi-tenant · req.orgId</text>
    </svg>`;
  },

  // Slide 5 — Tech mosaic
  5: (tone) => {
    const c = toneColors[tone];
    const techs = [
      { abbr: 'TS', name: 'TypeScript', op: 1 },
      { abbr: 'PG', name: 'PostgreSQL', op: 0.85 },
      { abbr: 'RD', name: 'Redis', op: 0.7 },
      { abbr: 'DK', name: 'Docker', op: 0.9 },
      { abbr: 'RQ', name: 'React Query', op: 0.75 },
      { abbr: 'ZS', name: 'Zustand', op: 0.8 }
    ];
    const cols = 3, size = 78, gap = 14, ox = 72, oy = 42;
    return `
    <svg viewBox="0 0 400 280" xmlns="http://www.w3.org/2000/svg" font-family="Space Grotesk, sans-serif">
      <rect width="400" height="280" fill="#1c212c" rx="12"/>
      ${techs.map((t, i) => {
        const col = i % cols, row = Math.floor(i / cols);
        const x = ox + col * (size + gap), y = oy + row * (size + gap + 10);
        return `
          <rect x="${x}" y="${y}" width="${size}" height="${size}" rx="12" fill="${c}" fill-opacity="${t.op * 0.08}" stroke="${c}" stroke-opacity="${t.op * 0.3}" stroke-width="1"/>
          <text x="${x + size / 2}" y="${y + size / 2 - 2}" text-anchor="middle" font-size="20" font-weight="bold" fill="${c}" fill-opacity="${t.op}">${t.abbr}</text>
          <text x="${x + size / 2}" y="${y + size / 2 + 16}" text-anchor="middle" font-size="8" fill="#8394A3" fill-opacity="0.6">${t.name}</text>`;
      }).join('')}
    </svg>`;
  },

  // Slide 6 — Agent network
  6: (tone) => {
    const c = toneColors[tone];
    const cx = 200, cy = 140, R = 95;
    const dims = ['Security', 'Arch', 'Types', 'Docker', 'API', 'DB', 'Test', 'Multi-T'];
    const nodes = dims.map((name, i) => {
      const a = (Math.PI * 2 / 8) * i - Math.PI / 2;
      return { x: cx + R * Math.cos(a), y: cy + R * Math.sin(a), judge: i === 0 || i === 4, name };
    });
    return `
    <svg viewBox="0 0 400 280" xmlns="http://www.w3.org/2000/svg" font-family="Space Grotesk, sans-serif">
      <defs>
        <filter id="pg6"><feGaussianBlur stdDeviation="4" result="b"/><feFlood flood-color="#dfbd76" flood-opacity="0.35"/><feComposite in2="b" operator="in"/><feMerge><feMergeNode/><feMergeNode in="SourceGraphic"/></feMerge></filter>
      </defs>
      <rect width="400" height="280" fill="#1c212c" rx="12"/>
      ${nodes.map(n => `<line x1="${cx}" y1="${cy}" x2="${n.x.toFixed(1)}" y2="${n.y.toFixed(1)}" stroke="${c}" stroke-opacity="0.1"/>`).join('')}
      <circle cx="${cx}" cy="${cy}" r="28" fill="#232a36" stroke="${c}" stroke-width="2"/>
      <text x="${cx}" y="${cy + 1}" text-anchor="middle" font-size="11" font-weight="bold" fill="${c}" dominant-baseline="middle">AUDIT</text>
      ${nodes.map(n => {
        const r = n.judge ? 16 : 12;
        const col = n.judge ? '#dfbd76' : c;
        return `
        <circle cx="${n.x.toFixed(1)}" cy="${n.y.toFixed(1)}" r="${r}" fill="#232a36" stroke="${col}" stroke-width="${n.judge ? 2 : 1}" ${n.judge ? 'filter="url(#pg6)"' : ''}/>
        <text x="${n.x.toFixed(1)}" y="${n.y.toFixed(1)}" text-anchor="middle" font-size="${n.judge ? 7 : 6}" fill="${col}" dominant-baseline="middle" font-weight="500">${n.judge ? 'J' : ''}</text>
        <text x="${n.x.toFixed(1)}" y="${(n.y + r + 12).toFixed(1)}" text-anchor="middle" font-size="8" fill="#8394A3">${n.name}</text>`;
      }).join('')}
    </svg>`;
  },

  // Slide 7 — Severity bars
  7: (tone) => {
    const bars = [
      { label: 'Dockerfile CMD', w: 88, color: '#cb7c94', sev: 'CRITICAL' },
      { label: 'EXPOSE port', w: 82, color: '#cb7c94', sev: 'CRITICAL' },
      { label: 'uploadOps auth', w: 72, color: '#cb7c94', sev: 'CRITICAL' },
      { label: 'req.user?.orgId', w: 38, color: '#dfbd76', sev: 'WARNING' }
    ];
    return `
    <svg viewBox="0 0 400 280" xmlns="http://www.w3.org/2000/svg" font-family="Space Grotesk, sans-serif">
      <rect width="400" height="280" fill="#1c212c" rx="12"/>
      <text x="30" y="28" font-size="9" fill="#8394A3" text-transform="uppercase" letter-spacing="1">SEVERITY INDEX</text>
      ${bars.map((b, i) => {
        const y = 46 + i * 56;
        const bw = b.w * 2.8;
        return `
          <rect x="30" y="${y}" width="${bw}" height="30" rx="6" fill="${b.color}" fill-opacity="0.12" stroke="${b.color}" stroke-width="1" stroke-opacity="0.3"/>
          <text x="${bw + 42}" y="${y + 14}" font-size="11" fill="#A1AABB" font-weight="500">${b.label}</text>
          <text x="${bw + 42}" y="${y + 28}" font-size="9" fill="${b.color}" font-weight="600">${b.sev}</text>
          <text x="40" y="${y + 20}" font-size="10" font-weight="bold" fill="${b.color}">${b.w}%</text>`;
      }).join('')}
    </svg>`;
  },

  // Slide 8 — Treemap
  8: (tone) => {
    const c = toneColors[tone];
    const g = '#b7cc85';
    return `
    <svg viewBox="0 0 400 280" xmlns="http://www.w3.org/2000/svg" font-family="Space Grotesk, sans-serif">
      <rect width="400" height="280" fill="#1c212c" rx="12"/>
      <!-- Backend block -->
      <rect x="20" y="28" width="200" height="224" rx="8" fill="${c}" fill-opacity="0.06" stroke="${c}" stroke-width="1" stroke-opacity="0.3"/>
      <line x1="120" y1="28" x2="120" y2="252" stroke="${c}" stroke-opacity="0.05"/>
      <line x1="20" y1="140" x2="220" y2="140" stroke="${c}" stroke-opacity="0.05"/>
      <text x="120" y="128" text-anchor="middle" font-size="32" font-weight="bold" fill="${c}">898</text>
      <text x="120" y="155" text-anchor="middle" font-size="11" fill="#8394A3">Backend .ts</text>
      <text x="120" y="172" text-anchor="middle" font-size="9" fill="${c}" opacity="0.4">54%</text>
      <!-- Frontend block -->
      <rect x="228" y="28" width="152" height="224" rx="8" fill="${g}" fill-opacity="0.06" stroke="${g}" stroke-width="1" stroke-opacity="0.3"/>
      <line x1="304" y1="28" x2="304" y2="252" stroke="${g}" stroke-opacity="0.05"/>
      <line x1="228" y1="140" x2="380" y2="140" stroke="${g}" stroke-opacity="0.05"/>
      <text x="304" y="128" text-anchor="middle" font-size="32" font-weight="bold" fill="${g}">768</text>
      <text x="304" y="155" text-anchor="middle" font-size="11" fill="#8394A3">Frontend .tsx</text>
      <text x="304" y="172" text-anchor="middle" font-size="9" fill="${g}" opacity="0.4">46%</text>
    </svg>`;
  },

  // Slide 9 — Auth flow
  9: (tone) => {
    const c = toneColors[tone];
    const boxes = [
      { label: 'Request', x: 15, w: 72 },
      { label: 'authenticate', x: 105, w: 82 },
      { label: 'requireOrg', x: 210, w: 78 },
      { label: 'Handler', x: 312, w: 68 }
    ];
    return `
    <svg viewBox="0 0 400 280" xmlns="http://www.w3.org/2000/svg" font-family="Space Grotesk, sans-serif">
      <defs>
        <marker id="fa9" markerWidth="7" markerHeight="5" refX="7" refY="2.5" orient="auto">
          <path d="M0,0 L7,2.5 L0,5" fill="${c}" fill-opacity="0.5"/>
        </marker>
      </defs>
      <rect width="400" height="280" fill="#1c212c" rx="12"/>
      <text x="200" y="55" text-anchor="middle" font-size="9" fill="#8394A3" letter-spacing="1">AUTH CHAIN</text>
      ${boxes.map(b => `
        <rect x="${b.x}" y="80" width="${b.w}" height="38" rx="8" fill="#232a36" stroke="${c}" stroke-width="1" stroke-opacity="0.5"/>
        <text x="${b.x + b.w / 2}" y="103" text-anchor="middle" font-size="10" fill="${c}" font-weight="500">${b.label}</text>
      `).join('')}
      <line x1="87" y1="99" x2="105" y2="99" stroke="${c}" stroke-opacity="0.35" marker-end="url(#fa9)"/>
      <line x1="187" y1="99" x2="210" y2="99" stroke="${c}" stroke-opacity="0.35" marker-end="url(#fa9)"/>
      <line x1="288" y1="99" x2="312" y2="99" stroke="${c}" stroke-opacity="0.35" marker-end="url(#fa9)"/>
      <!-- ADMIN override -->
      <line x1="146" y1="118" x2="146" y2="168" stroke="${c}" stroke-opacity="0.2" stroke-dasharray="3 3"/>
      <rect x="100" y="168" width="92" height="32" rx="8" fill="#232a36" stroke="${c}" stroke-opacity="0.3" stroke-width="1" stroke-dasharray="3 3"/>
      <text x="146" y="188" text-anchor="middle" font-size="9" fill="#8394A3">ADMIN override</text>
      <!-- Labels -->
      <text x="200" y="240" text-anchor="middle" font-size="9" fill="#8394A3" opacity="0.5">MANAGER → solo su org · ADMIN → override vía middleware</text>
    </svg>`;
  },

  // Slide 10 — Checklist timeline
  10: (tone) => {
    const c = toneColors[tone];
    const steps = [
      { text: 'Fix Dockerfile', sub: 'CMD + EXPOSE' },
      { text: 'Auth uploadOps', sub: 'Rutas admin' },
      { text: 'Migrar req.orgId', sub: 'Controllers' },
      { text: 'Reducir any', sub: 'Progresivo' }
    ];
    return `
    <svg viewBox="0 0 400 280" xmlns="http://www.w3.org/2000/svg" font-family="Space Grotesk, sans-serif">
      <rect width="400" height="280" fill="#1c212c" rx="12"/>
      <line x1="60" y1="35" x2="60" y2="255" stroke="${c}" stroke-opacity="0.15" stroke-width="2"/>
      ${steps.map((s, i) => {
        const y = 55 + i * 52;
        return `
          <circle cx="60" cy="${y}" r="14" fill="#232a36" stroke="${c}" stroke-width="2"/>
          <text x="60" y="${y + 1}" text-anchor="middle" font-size="11" font-weight="bold" fill="${c}" dominant-baseline="middle">${i + 1}</text>
          <text x="88" y="${y - 2}" font-size="13" fill="#A1AABB" font-weight="500">${s.text}</text>
          <text x="88" y="${y + 14}" font-size="10" fill="#8394A3">${s.sub}</text>`;
      }).join('')}
    </svg>`;
  },

  // Slide 11 — Diamond pattern
  11: (tone) => {
    const c = toneColors[tone];
    const dots = [];
    for (let row = 0; row < 7; row++) {
      for (let col = 0; col < 8; col++) {
        const dist = Math.abs(3.5 - col) + Math.abs(3 - row);
        const op = Math.max(0.04, 0.2 - dist * 0.025);
        dots.push(`<circle cx="${100 + col * 28}" cy="${40 + row * 32}" r="${dist < 2 ? 3 : 2}" fill="${c}" fill-opacity="${op.toFixed(2)}"/>`);
      }
    }
    return `
    <svg viewBox="0 0 400 280" xmlns="http://www.w3.org/2000/svg" font-family="Space Grotesk, sans-serif">
      <defs>
        <filter id="dg11"><feGaussianBlur stdDeviation="8" result="b"/><feFlood flood-color="${c}" flood-opacity="0.2"/><feComposite in2="b" operator="in"/><feMerge><feMergeNode/><feMergeNode in="SourceGraphic"/></feMerge></filter>
      </defs>
      <rect width="400" height="280" fill="#1c212c" rx="12"/>
      ${dots.join('')}
      <text x="200" y="156" text-anchor="middle" font-size="52" fill="${c}" filter="url(#dg11)">&#9670;</text>
      <text x="200" y="245" text-anchor="middle" font-size="10" fill="#8394A3">antonio@dobacksoft.com · github.com/hermoso92</text>
    </svg>`;
  }
};

// ─── Render ───────────────────────────────────────────────────────

function renderSlides() {
  const viewport = document.getElementById('viewport');

  slides.forEach((slide, index) => {
    const article = document.createElement('article');
    article.className = 'slide';
    article.dataset.index = index;
    article.dataset.module = slide.module;
    article.dataset.tone = slide.tone;

    const svgFn = svgGenerators[index];
    const svg = slide.svg || (svgFn ? svgFn(slide.tone) : '');

    article.innerHTML = `
      <div class="slide-content">
        <span class="slide-kicker">${slide.kicker}</span>
        <h2>${slide.title}</h2>
        ${slide.content}
      </div>
      <figure class="slide-figure">
        ${svg}
      </figure>
    `;

    viewport.appendChild(article);
  });
}

// Render rail
function renderRail() {
  const rail = document.getElementById('rail');
  rail.innerHTML = '';

  modules.forEach((mod, modIndex) => {
    const modDiv = document.createElement('div');
    modDiv.className = 'rail-module';

    const btn = document.createElement('button');
    btn.className = 'rail-title';
    btn.dataset.module = modIndex;
    btn.textContent = `${modIndex + 1}. ${mod.name}`;

    const dotsDiv = document.createElement('div');
    dotsDiv.className = 'rail-dots';
    dotsDiv.id = `dots-${modIndex}`;

    slides.forEach((slide, slideIndex) => {
      if (slide.module === modIndex) {
        const dot = document.createElement('button');
        dot.className = 'rail-dot';
        dot.dataset.slide = slideIndex;
        dot.addEventListener('click', () => goTo(slideIndex));
        dotsDiv.appendChild(dot);
      }
    });

    btn.addEventListener('click', () => goTo(mod.first));

    modDiv.appendChild(btn);
    modDiv.appendChild(dotsDiv);
    rail.appendChild(modDiv);
  });
}

// ─── Counter animation ───────────────────────────────────────────

function animateCounters() {
  if (countersAnimated) return;
  countersAnimated = true;

  document.querySelectorAll('.stat-grid .stat').forEach(stat => {
    const target = parseInt(stat.dataset.target);
    const numEl = stat.querySelector('.stat-num');
    if (!numEl) return;
    const duration = 1400;
    const start = performance.now();
    function tick(now) {
      const elapsed = now - start;
      const progress = Math.min(elapsed / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      numEl.textContent = Math.round(eased * target).toLocaleString();
      if (progress < 1) requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  });
}

// ─── Go to slide ─────────────────────────────────────────────────

function goTo(index) {
  if (index < 0 || index >= slides.length) return;

  const old = current;
  const direction = index >= old ? 'forward' : 'back';
  current = index;

  // Update slides
  document.querySelectorAll('.slide').forEach((s, i) => {
    const isActive = i === current;
    s.classList.toggle('active', isActive);
    if (isActive) s.dataset.direction = direction;
  });

  // Progress bar
  const progressBar = document.getElementById('progress-bar');
  progressBar.style.width = `${((current + 1) / slides.length) * 100}%`;
  progressBar.style.background = toneColors[slides[current].tone];

  // Counter
  document.getElementById('counter').textContent =
    `${String(current + 1).padStart(2, '0')} / ${slides.length}`;

  // Badge
  const modIndex = slides[current].module;
  const badge = document.getElementById('mode-badge');
  badge.textContent = modeMap[modIndex];
  badge.style.borderColor = toneColors[slides[current].tone] + '40';
  badge.style.color = toneColors[slides[current].tone];

  // Rail
  document.getElementById('rail').style.setProperty('--rail-tone', `var(--${slides[current].tone})`);
  document.querySelectorAll('.rail-title').forEach((btn, i) => {
    btn.classList.toggle('active', i === modIndex);
  });
  document.querySelectorAll('.rail-dot').forEach((dot) => {
    dot.classList.toggle('active', parseInt(dot.dataset.slide) === current);
  });

  // Stats animation
  if (current === 8) animateCounters();

  // Reset counter animation when leaving stats slide
  if (old === 8 && current !== 8) {
    countersAnimated = false;
    document.querySelectorAll('.stat-grid .stat-num').forEach(el => { el.textContent = '0'; });
  }

  // Ambient
  if (window.setAmbientTone) window.setAmbientTone(slides[current].tone);

  // Persist
  try { localStorage.setItem("deck-slide", current); } catch (_) {}
}

// ─── Navigation ──────────────────────────────────────────────────

function next() { goTo(current + 1); }
function prev() { goTo(current - 1); }

function toggleFocus() {
  focusMode = !focusMode;
  document.body.classList.toggle('focus-mode', focusMode);
}

// Keyboard
document.addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
  switch(e.key) {
    case 'ArrowRight': case ' ': case 'PageDown': case 'j': case 'l':
      e.preventDefault(); next(); break;
    case 'ArrowLeft': case 'PageUp': case 'k': case 'h':
      e.preventDefault(); prev(); break;
    case 'Home': case 'g':
      e.preventDefault(); goTo(0); break;
    case 'End': case 'G':
      e.preventDefault(); goTo(slides.length - 1); break;
    case 'f': case 'F':
      e.preventDefault(); toggleFocus(); break;
  }
});

// Buttons
document.getElementById('prev-btn').addEventListener('click', prev);
document.getElementById('next-btn').addEventListener('click', next);
document.getElementById('focus-btn').addEventListener('click', toggleFocus);

// Touch swipe
let touchStartX = 0;
document.addEventListener('touchstart', (e) => { touchStartX = e.touches[0].clientX; }, { passive: true });
document.addEventListener('touchend', (e) => {
  const diff = touchStartX - e.changedTouches[0].clientX;
  if (Math.abs(diff) > 50) diff > 0 ? next() : prev();
});

// ─── Initialize ──────────────────────────────────────────────────

renderSlides();
renderRail();

const saved = Number(localStorage.getItem("deck-slide")) || 0;
goTo(Math.min(saved, slides.length - 1));

// ─── Ambient gradient background (throttled) ─────────────────────

(function initAmbient() {
  const canvas = document.getElementById('ambient-bg');
  if (!canvas || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const ctx = canvas.getContext('2d');
  let cur = { r: 127, g: 180, b: 202 };
  let target = { ...cur };

  const toneRGB = {
    blue: { r: 127, g: 180, b: 202 },
    green: { r: 183, g: 204, b: 133 },
    yellow: { r: 223, g: 189, b: 118 },
    red: { r: 203, g: 124, b: 148 },
    purple: { r: 163, g: 181, b: 214 },
    magenta: { r: 255, g: 141, b: 215 },
    orange: { r: 222, g: 186, b: 135 },
    cyan: { r: 122, g: 168, b: 159 }
  };

  function resize() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
  }
  resize();
  window.addEventListener('resize', resize);

  window.setAmbientTone = function(tone) {
    target = toneRGB[tone] || toneRGB.blue;
  };

  function lerp(a, b, t) { return a + (b - a) * t; }

  let lastFrame = 0;
  function draw(now) {
    requestAnimationFrame(draw);
    // Throttle to ~20fps
    if (now - lastFrame < 50) return;
    lastFrame = now;

    cur.r = lerp(cur.r, target.r, 0.04);
    cur.g = lerp(cur.g, target.g, 0.04);
    cur.b = lerp(cur.b, target.b, 0.04);

    const { r, g, b } = cur;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    const g1 = ctx.createRadialGradient(
      canvas.width * 0.8, canvas.height * 0.7, 0,
      canvas.width * 0.8, canvas.height * 0.7, canvas.width * 0.5
    );
    g1.addColorStop(0, `rgba(${r|0},${g|0},${b|0},0.15)`);
    g1.addColorStop(1, 'transparent');
    ctx.fillStyle = g1;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const g2 = ctx.createRadialGradient(
      canvas.width * 0.15, canvas.height * 0.2, 0,
      canvas.width * 0.15, canvas.height * 0.2, canvas.width * 0.4
    );
    g2.addColorStop(0, `rgba(${r|0},${g|0},${b|0},0.08)`);
    g2.addColorStop(1, 'transparent');
    ctx.fillStyle = g2;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  requestAnimationFrame(draw);
})();
