// Deck Navigation System

const slides = [
  // Module 0: Intro
  {
    module: 0,
    tone: "blue",
    kicker: "01 · QUIÉN SOY",
    title: "Antonio Hermoso",
    content: `
      <div class="tag-group" style="--i: 0">
        <span class="tag-label">Rol</span>
        <span class="chip">Full-Stack Dev</span>
        <span class="chip">15+ años</span>
      </div>
      <div class="tag-group" style="--i: 1">
        <span class="tag-label">Reconocimiento</span>
        <span class="chip">GDE</span>
        <span class="chip">Microsoft MVP</span>
      </div>
      <div class="tag-group" style="--i: 2">
        <span class="tag-label">Empresa</span>
        <span class="chip">DobackSoft</span>
        <span class="chip">B2B Telemetría</span>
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
        <span class="tag-label">IDE</span>
        <span class="chip">OpenCode</span>
      </div>
      <div class="tag-group" style="--i: 1">
        <span class="tag-label">Auditoría</span>
        <span class="chip">Claude (Anthropic)</span>
      </div>
      <div class="tag-group" style="--i: 2">
        <span class="tag-label">Prototipado</span>
        <span class="chip">ChatGPT</span>
      </div>
      <div class="tag-group" style="--i: 3">
        <span class="tag-label">Contexto</span>
        <span class="chip">Gemini</span>
      </div>
    `,
    svg: null
  },
  {
    module: 1,
    tone: "green",
    kicker: "04 · ECOSISTEMA",
    title: "Herramientas IA",
    content: `
      <div class="tag-group" style="--i: 0">
        <span class="tag-label">Flota</span>
        <span class="chip">Webfleet</span>
      </div>
      <div class="tag-group" style="--i: 1">
        <span class="tag-label">Assets</span>
        <span class="chip">Firefly</span>
      </div>
      <div class="tag-group" style="--i: 2">
        <span class="tag-label">Agentes</span>
        <span class="chip">Gentle-AI</span>
      </div>
      <div class="tag-group" style="--i: 3">
        <span class="tag-label">Knowledge</span>
        <span class="chip">cosigein-core</span>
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
        <span class="chip">OSRM</span>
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
      <p style="--i: 1">Cada dimensión: 2 jueces ciegos en paralelo.</p>
      <p style="--i: 2">Protocolo: Re-judge hasta confirmar o escalar.</p>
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
        <div class="stat" data-target="898" style="--i: 0"><span class="stat-num">0</span><span class="stat-label">Backend files (.ts)</span></div>
        <div class="stat" data-target="768" style="--i: 1"><span class="stat-num">0</span><span class="stat-label">Frontend files (.tsx)</span></div>
        <div class="stat" data-target="1666" style="--i: 2"><span class="stat-num">0</span><span class="stat-label">Total archivos</span></div>
        <div class="stat" data-target="170" style="--i: 3"><span class="stat-num">0</span><span class="stat-label">tipos any</span></div>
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
      <p style="--i: 0">Handlers usan SOLO req.orgId (no query/body)</p>
      <p style="--i: 1">Middleware requireOrg es el único que lee organizationId</p>
      <p style="--i: 2">Auth chain: authenticate + requireOrg</p>
      <p style="--i: 3">ADMIN puede hacer override, MANAGER solo ve su org</p>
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
      <p class="deck-credit" style="--i: 2">Este deck fue generado con AI + stream-deck skill</p>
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

let current = 0;
let focusMode = false;

// ─── SVG Generators ───────────────────────────────────────────────

const svgGenerators = {
  // Slide 0 — Terminal card
  0: (tone) => {
    const c = toneColors[tone] || toneColors.blue;
    return `
    <svg viewBox="0 0 400 280" xmlns="http://www.w3.org/2000/svg" font-family="'Space Mono', monospace">
      <rect width="400" height="280" fill="#1c212c" rx="12"/>
      <rect x="30" y="30" width="340" height="220" rx="10" fill="#232a36" stroke="${c}" stroke-width="1.5"/>
      <circle cx="56" cy="52" r="6" fill="#cb7c94"/>
      <circle cx="76" cy="52" r="6" fill="#dfbd76"/>
      <circle cx="96" cy="52" r="6" fill="#b7cc85"/>
      <line x1="30" y1="68" x2="370" y2="68" stroke="${c}" stroke-opacity="0.2"/>
      <text x="50" y="100" font-size="13" fill="#8394A3">$ antonio@doback:~</text>
      <text x="50" y="125" font-size="13" fill="${c}">&gt; GDE · MVP · 15+ años</text>
      <text x="50" y="150" font-size="13" fill="#8394A3">$ stack --list</text>
      <text x="50" y="175" font-size="13" fill="${c}">&gt; React · Node · PostgreSQL</text>
      <text x="50" y="200" font-size="13" fill="#8394A3">$ dobacksoft --version</text>
      <text x="50" y="225" font-size="13" fill="${c}">&gt; v3.0.0 (multi-tenant)</text>
      <rect x="250" y="218" width="8" height="14" fill="${c}" opacity="0.8">
        <animate attributeName="opacity" values="0.8;0;0.8" dur="1.2s" repeatCount="indefinite"/>
      </rect>
    </svg>`;
  },

  // Slide 1 — Radar chart
  1: (tone) => {
    const c = toneColors[tone] || toneColors.blue;
    const cx = 200, cy = 130, R = 95;
    const labels = ['Frontend', 'Backend', 'Arch', 'Testing', 'DevOps', 'AI'];
    const levels = [0.85, 0.75, 0.90, 0.70, 0.65, 0.80];
    const hexPt = (i, r) => {
      const a = (Math.PI / 3) * i - Math.PI / 2;
      return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
    };
    const hexPath = (r) => labels.map((_, i) => hexPt(i, r)).map((p, i) => `${i === 0 ? 'M' : 'L'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ') + ' Z';
    const dataPath = levels.map((l, i) => hexPt(i, R * l)).map((p, i) => `${i === 0 ? 'M' : 'L'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ') + ' Z';
    const axes = labels.map((_, i) => { const [x, y] = hexPt(i, R); return `<line x1="${cx}" y1="${cy}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" stroke="${c}" stroke-opacity="0.15"/>`; }).join('');
    const lbls = labels.map((l, i) => { const [x, y] = hexPt(i, R + 18); return `<text x="${x.toFixed(1)}" y="${(y + 4).toFixed(1)}" text-anchor="middle" font-size="11" fill="#8394A3">${l}</text>`; }).join('');
    return `
    <svg viewBox="0 0 400 280" xmlns="http://www.w3.org/2000/svg" font-family="Space Grotesk, sans-serif">
      <defs>
        <filter id="radar-glow-1"><feGaussianBlur stdDeviation="4" result="b"/><feFlood flood-color="${c}" flood-opacity="0.3"/><feComposite in2="b" operator="in"/><feMerge><feMergeNode/><feMergeNode in="SourceGraphic"/></feMerge></filter>
      </defs>
      <rect width="400" height="280" fill="#1c212c" rx="12"/>
      <path d="${hexPath(R)}" fill="none" stroke="${c}" stroke-opacity="0.12"/>
      <path d="${hexPath(R * 0.5)}" fill="none" stroke="${c}" stroke-opacity="0.08"/>
      ${axes}
      <path d="${dataPath}" fill="${c}" fill-opacity="0.15" stroke="${c}" stroke-width="2" filter="url(#radar-glow-1)"/>
      ${levels.map((l, i) => { const [x, y] = hexPt(i, R * l); return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3.5" fill="${c}"/>`; }).join('')}
      ${lbls}
    </svg>`;
  },

  // Slide 2 — Orbital diagram
  2: (tone) => {
    const c = toneColors[tone] || toneColors.blue;
    const sats = [
      { name: 'OpenCode', rx: 120, ry: 50, angle: 0, r: 18 },
      { name: 'Claude', rx: 160, ry: 70, angle: 90, r: 20 },
      { name: 'ChatGPT', rx: 120, ry: 50, angle: 180, r: 16 },
      { name: 'Gemini', rx: 160, ry: 70, angle: 270, r: 15 }
    ];
    const cx = 200, cy = 140;
    const orbits = [80, 120, 160].map((r, i) =>
      `<ellipse cx="${cx}" cy="${cy}" rx="${r}" ry="${r * 0.45}" fill="none" stroke="${c}" stroke-opacity="${0.12 + i * 0.04}" stroke-dasharray="4 4"/>`
    ).join('');
    const satEls = sats.map(s => {
      const a = s.angle * Math.PI / 180;
      const x = cx + s.rx * Math.cos(a);
      const y = cy + s.ry * Math.sin(a);
      return `
        <circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${s.r}" fill="#232a36" stroke="${c}" stroke-width="1.5"/>
        <text x="${x.toFixed(1)}" y="${(y + 4).toFixed(1)}" text-anchor="middle" font-size="9" fill="${c}">${s.name}</text>`;
    }).join('');
    return `
    <svg viewBox="0 0 400 280" xmlns="http://www.w3.org/2000/svg" font-family="Space Grotesk, sans-serif">
      <rect width="400" height="280" fill="#1c212c" rx="12"/>
      ${orbits}
      <circle cx="${cx}" cy="${cy}" r="28" fill="#232a36" stroke="${c}" stroke-width="2"/>
      <text x="${cx}" y="${cy + 5}" text-anchor="middle" font-size="14" font-weight="bold" fill="${c}">AI</text>
      <g class="orbit-rotate">${satEls}</g>
    </svg>`;
  },

  // Slide 3 — Connected grid
  3: (tone) => {
    const c = toneColors[tone] || toneColors.blue;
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
      ${lines.map(l => `<line x1="${l[0]}" y1="${l[1]}" x2="${l[2]}" y2="${l[3]}" stroke="${c}" stroke-opacity="0.2" stroke-dasharray="4 3"/>`).join('')}
      ${cards.map(cd => `
        <rect x="${cd.x}" y="${cd.y}" width="${w}" height="${h}" rx="10" fill="#232a36" stroke="${c}" stroke-width="1.5"/>
        <text x="${cd.x + w / 2}" y="${cd.y + 35}" text-anchor="middle" font-size="22" font-weight="bold" fill="${c}">${cd.abbr}</text>
        <text x="${cd.x + w / 2}" y="${cd.y + 58}" text-anchor="middle" font-size="11" fill="#8394A3">${cd.label}</text>
      `).join('')}
    </svg>`;
  },

  // Slide 4 — Architecture layers
  4: (tone) => {
    const c = toneColors[tone] || toneColors.blue;
    const layers = [
      { label: 'React + TypeScript', y: 60 },
      { label: 'Node.js + Express + Prisma', y: 130 },
      { label: 'PostgreSQL + Redis', y: 200 }
    ];
    return `
    <svg viewBox="0 0 400 280" xmlns="http://www.w3.org/2000/svg" font-family="Space Grotesk, sans-serif">
      <defs>
        <marker id="arrow-4" markerWidth="8" markerHeight="6" refX="8" refY="3" orient="auto">
          <path d="M0,0 L8,3 L0,6" fill="${c}" fill-opacity="0.5"/>
        </marker>
      </defs>
      <rect width="400" height="280" fill="#1c212c" rx="12"/>
      <path d="M200 20 L215 10 L230 20 L230 35 Q220 42 200 42 Q180 42 170 35 L170 20 Z" fill="${c}" fill-opacity="0.15" stroke="${c}" stroke-width="1"/>
      ${layers.map(l => `
        <rect x="70" y="${l.y}" width="260" height="45" rx="8" fill="#232a36" stroke="${c}" stroke-width="1.5"/>
        <text x="200" y="${l.y + 28}" text-anchor="middle" font-size="13" fill="${c}">${l.label}</text>
      `).join('')}
      <line x1="200" y1="105" x2="200" y2="130" stroke="${c}" stroke-opacity="0.4" marker-end="url(#arrow-4)"/>
      <line x1="200" y1="175" x2="200" y2="200" stroke="${c}" stroke-opacity="0.4" marker-end="url(#arrow-4)"/>
    </svg>`;
  },

  // Slide 5 — Tech mosaic
  5: (tone) => {
    const c = toneColors[tone] || toneColors.blue;
    const techs = [
      { abbr: 'TS', op: 1 }, { abbr: 'PG', op: 0.85 }, { abbr: 'RD', op: 0.7 },
      { abbr: 'DK', op: 0.9 }, { abbr: 'RQ', op: 0.75 }, { abbr: 'ZS', op: 0.8 }
    ];
    const cols = 3, size = 80, gap = 16, ox = 68, oy = 50;
    return `
    <svg viewBox="0 0 400 280" xmlns="http://www.w3.org/2000/svg" font-family="Space Grotesk, sans-serif">
      <rect width="400" height="280" fill="#1c212c" rx="12"/>
      ${techs.map((t, i) => {
        const col = i % cols, row = Math.floor(i / cols);
        const x = ox + col * (size + gap), y = oy + row * (size + gap);
        return `
          <rect x="${x}" y="${y}" width="${size}" height="${size}" rx="10" fill="${c}" fill-opacity="${t.op * 0.12}" stroke="${c}" stroke-opacity="${t.op * 0.4}" stroke-width="1.5"/>
          <text x="${x + size / 2}" y="${y + size / 2 + 6}" text-anchor="middle" font-size="20" font-weight="bold" fill="${c}" fill-opacity="${t.op}">${t.abbr}</text>`;
      }).join('')}
    </svg>`;
  },

  // Slide 6 — Agent network
  6: (tone) => {
    const c = toneColors[tone] || toneColors.blue;
    const cx = 200, cy = 140, R = 90;
    const nodes = Array.from({ length: 8 }, (_, i) => {
      const a = (Math.PI * 2 / 8) * i - Math.PI / 2;
      return { x: cx + R * Math.cos(a), y: cy + R * Math.sin(a), judge: i === 1 || i === 5 };
    });
    return `
    <svg viewBox="0 0 400 280" xmlns="http://www.w3.org/2000/svg" font-family="Space Grotesk, sans-serif">
      <defs>
        <filter id="pulse-glow-6"><feGaussianBlur stdDeviation="6" result="b"/><feFlood flood-color="${c}" flood-opacity="0.4"/><feComposite in2="b" operator="in"/><feMerge><feMergeNode/><feMergeNode in="SourceGraphic"/></feMerge></filter>
      </defs>
      <rect width="400" height="280" fill="#1c212c" rx="12"/>
      ${nodes.map(n => `<line x1="${cx}" y1="${cy}" x2="${n.x.toFixed(1)}" y2="${n.y.toFixed(1)}" stroke="${c}" stroke-opacity="0.15"/>`).join('')}
      <circle cx="${cx}" cy="${cy}" r="30" fill="#232a36" stroke="${c}" stroke-width="2"/>
      <text x="${cx}" y="${cy + 5}" text-anchor="middle" font-size="12" font-weight="bold" fill="${c}">AUDIT</text>
      ${nodes.map(n => `
        <circle cx="${n.x.toFixed(1)}" cy="${n.y.toFixed(1)}" r="${n.judge ? 14 : 10}" fill="#232a36" stroke="${n.judge ? '#dfbd76' : c}" stroke-width="${n.judge ? 2 : 1.5}" ${n.judge ? 'filter="url(#pulse-glow-6)"' : ''}/>
        ${n.judge ? `<text x="${n.x.toFixed(1)}" y="${(n.y + 4).toFixed(1)}" text-anchor="middle" font-size="8" fill="#dfbd76">J</text>` : ''}
      `).join('')}
    </svg>`;
  },

  // Slide 7 — Severity bars
  7: (tone) => {
    const c = toneColors[tone] || toneColors.blue;
    const bars = [
      { label: 'CMD incorrecto', w: 90, color: '#cb7c94' },
      { label: 'EXPOSE 3000', w: 85, color: '#cb7c94' },
      { label: 'Sin auth', w: 75, color: '#cb7c94' },
      { label: 'req.user?.orgId', w: 40, color: '#dfbd76' }
    ];
    return `
    <svg viewBox="0 0 400 280" xmlns="http://www.w3.org/2000/svg" font-family="Space Grotesk, sans-serif">
      <rect width="400" height="280" fill="#1c212c" rx="12"/>
      ${bars.map((b, i) => {
        const y = 45 + i * 55;
        return `
          <rect x="30" y="${y}" width="${b.w * 2.5}" height="28" rx="6" fill="${b.color}" fill-opacity="0.2" stroke="${b.color}" stroke-width="1"/>
          <rect x="30" y="${y}" width="${b.w * 2.5}" height="28" rx="6" fill="${b.color}" fill-opacity="0.12"/>
          <text x="${b.w * 2.5 + 44}" y="${y + 19}" font-size="11" fill="#8394A3">${b.label}</text>
          <text x="40" y="${y + 19}" font-size="10" font-weight="bold" fill="${b.color}">${i < 3 ? 'CRITICAL' : 'WARNING'}</text>`;
      }).join('')}
    </svg>`;
  },

  // Slide 8 — Treemap
  8: (tone) => {
    const c = toneColors[tone] || toneColors.blue;
    return `
    <svg viewBox="0 0 400 280" xmlns="http://www.w3.org/2000/svg" font-family="Space Grotesk, sans-serif">
      <rect width="400" height="280" fill="#1c212c" rx="12"/>
      <rect x="20" y="30" width="196" height="220" rx="8" fill="${c}" fill-opacity="0.1" stroke="${c}" stroke-width="1.5"/>
      <line x1="20" y1="140" x2="216" y2="140" stroke="${c}" stroke-opacity="0.08"/>
      <line x1="118" y1="30" x2="118" y2="250" stroke="${c}" stroke-opacity="0.08"/>
      <text x="118" y="135" text-anchor="middle" font-size="28" font-weight="bold" fill="${c}">898</text>
      <text x="118" y="158" text-anchor="middle" font-size="12" fill="#8394A3">Backend</text>
      <rect x="224" y="30" width="156" height="220" rx="8" fill="#b7cc85" fill-opacity="0.1" stroke="#b7cc85" stroke-width="1.5"/>
      <line x1="224" y1="140" x2="380" y2="140" stroke="#b7cc85" stroke-opacity="0.08"/>
      <line x1="302" y1="30" x2="302" y2="250" stroke="#b7cc85" stroke-opacity="0.08"/>
      <text x="302" y="135" text-anchor="middle" font-size="28" font-weight="bold" fill="#b7cc85">768</text>
      <text x="302" y="158" text-anchor="middle" font-size="12" fill="#8394A3">Frontend</text>
    </svg>`;
  },

  // Slide 9 — Auth flow
  9: (tone) => {
    const c = toneColors[tone] || toneColors.blue;
    const boxes = [
      { label: 'Request', x: 20 },
      { label: 'authenticate', x: 115 },
      { label: 'requireOrg', x: 225 },
      { label: 'Handler', x: 320 }
    ];
    return `
    <svg viewBox="0 0 400 280" xmlns="http://www.w3.org/2000/svg" font-family="Space Grotesk, sans-serif">
      <defs>
        <marker id="fa-9" markerWidth="8" markerHeight="6" refX="8" refY="3" orient="auto">
          <path d="M0,0 L8,3 L0,6" fill="${c}" fill-opacity="0.5"/>
        </marker>
      </defs>
      <rect width="400" height="280" fill="#1c212c" rx="12"/>
      ${boxes.map(b => `
        <rect x="${b.x}" y="100" width="80" height="40" rx="8" fill="#232a36" stroke="${c}" stroke-width="1.5"/>
        <text x="${b.x + 40}" y="124" text-anchor="middle" font-size="10" fill="${c}">${b.label}</text>
      `).join('')}
      <line x1="100" y1="120" x2="115" y2="120" stroke="${c}" stroke-opacity="0.4" marker-end="url(#fa-9)"/>
      <line x1="195" y1="120" x2="225" y2="120" stroke="${c}" stroke-opacity="0.4" marker-end="url(#fa-9)"/>
      <line x1="305" y1="120" x2="320" y2="120" stroke="${c}" stroke-opacity="0.4" marker-end="url(#fa-9)"/>
      <line x1="155" y1="140" x2="155" y2="190" stroke="${c}" stroke-opacity="0.25" stroke-dasharray="4 3"/>
      <rect x="110" y="190" width="90" height="35" rx="8" fill="#232a36" stroke="${c}" stroke-opacity="0.4" stroke-width="1" stroke-dasharray="4 3"/>
      <text x="155" y="212" text-anchor="middle" font-size="10" fill="#8394A3">ADMIN override</text>
    </svg>`;
  },

  // Slide 10 — Checklist timeline
  10: (tone) => {
    const c = toneColors[tone] || toneColors.blue;
    const steps = ['Fix Dockerfile', 'Auth uploadOps', 'Migrar req.orgId', 'Reducir any'];
    return `
    <svg viewBox="0 0 400 280" xmlns="http://www.w3.org/2000/svg" font-family="Space Grotesk, sans-serif">
      <rect width="400" height="280" fill="#1c212c" rx="12"/>
      <line x1="60" y1="40" x2="60" y2="250" stroke="${c}" stroke-opacity="0.2" stroke-width="2"/>
      ${steps.map((s, i) => {
        const y = 60 + i * 50;
        return `
          <circle cx="60" cy="${y}" r="14" fill="#232a36" stroke="${c}" stroke-width="2"/>
          <text x="60" y="${y + 5}" text-anchor="middle" font-size="12" font-weight="bold" fill="${c}">${i + 1}</text>
          <text x="90" y="${y + 5}" font-size="13" fill="#8394A3">${s}</text>`;
      }).join('')}
    </svg>`;
  },

  // Slide 11 — Diamond pattern
  11: (tone) => {
    const c = toneColors[tone] || toneColors.blue;
    const dots = [];
    for (let row = 0; row < 6; row++) {
      for (let col = 0; col < 6; col++) {
        dots.push(`<circle cx="${120 + col * 32}" cy="${50 + row * 36}" r="2" fill="${c}" fill-opacity="0.15"/>`);
      }
    }
    return `
    <svg viewBox="0 0 400 280" xmlns="http://www.w3.org/2000/svg" font-family="Space Grotesk, sans-serif">
      <defs>
        <filter id="dia-glow-11"><feGaussianBlur stdDeviation="6" result="b"/><feFlood flood-color="${c}" flood-opacity="0.25"/><feComposite in2="b" operator="in"/><feMerge><feMergeNode/><feMergeNode in="SourceGraphic"/></feMerge></filter>
      </defs>
      <rect width="400" height="280" fill="#1c212c" rx="12"/>
      ${dots.join('')}
      <text x="200" y="155" text-anchor="middle" font-size="48" fill="${c}" filter="url(#dia-glow-11)">&#9670;</text>
      <text x="140" y="100" text-anchor="middle" font-size="18" fill="${c}" fill-opacity="0.3">@</text>
      <text x="260" y="100" text-anchor="middle" font-size="18" fill="${c}" fill-opacity="0.3">&lt;/&gt;</text>
      <text x="140" y="210" text-anchor="middle" font-size="18" fill="${c}" fill-opacity="0.3">&#9993;</text>
      <text x="260" y="210" text-anchor="middle" font-size="18" fill="${c}" fill-opacity="0.3">&#9733;</text>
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
    const svg = slide.svg || (svgFn ? svgFn(slide.tone, slide.title) : '');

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

    // Add dots for slides in this module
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
  document.querySelectorAll('.slide[data-index="8"] .stat').forEach(stat => {
    const target = parseInt(stat.dataset.target);
    const numEl = stat.querySelector('.stat-num');
    if (!numEl) return;
    const duration = 1200;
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

  // Track direction
  const old = current;
  const isFirst = old === index;
  const direction = isFirst ? 'forward' : (index > old ? 'forward' : 'back');
  current = index;

  // Update slides
  document.querySelectorAll('.slide').forEach((s, i) => {
    const isActive = i === current;
    s.classList.toggle('active', isActive);
    if (isActive) {
      s.dataset.direction = direction;
    }
  });

  // Update progress with tone color
  const progressBar = document.getElementById('progress-bar');
  const progress = ((current + 1) / slides.length) * 100;
  progressBar.style.width = `${progress}%`;
  progressBar.style.background = toneColors[slides[current].tone];

  // Update counter
  document.getElementById('counter').textContent =
    `${String(current + 1).padStart(2, '0')} / ${slides.length}`;

  // Update mode badge with tone tint
  const modIndex = slides[current].module;
  const badge = document.getElementById('mode-badge');
  badge.textContent = modeMap[modIndex];
  badge.style.borderColor = toneColors[slides[current].tone] + '40';
  badge.style.color = toneColors[slides[current].tone];

  // Update rail active states and tone
  document.getElementById('rail').style.setProperty('--rail-tone', `var(--${slides[current].tone})`);

  document.querySelectorAll('.rail-title').forEach((btn, i) => {
    btn.classList.toggle('active', i === modIndex);
  });

  document.querySelectorAll('.rail-dot').forEach((dot) => {
    const slideIndex = parseInt(dot.dataset.slide);
    dot.classList.toggle('active', slideIndex === current);
  });

  // Trigger counter animation on stats slide
  if (current === 8) {
    animateCounters();
  }

  // Update ambient background tone
  if (window.setAmbientTone) window.setAmbientTone(slides[current].tone);

  // Save to localStorage
  try { localStorage.setItem("deck-slide", current); } catch (_) {}
}

// ─── Navigation ──────────────────────────────────────────────────

function next() { goTo(current + 1); }
function prev() { goTo(current - 1); }

// Toggle focus mode
function toggleFocus() {
  focusMode = !focusMode;
  document.body.classList.toggle('focus-mode', focusMode);
}

// Keyboard navigation
document.addEventListener('keydown', (e) => {
  switch(e.key) {
    case 'ArrowRight':
    case ' ':
    case 'PageDown':
      e.preventDefault();
      next();
      break;
    case 'ArrowLeft':
    case 'PageUp':
      e.preventDefault();
      prev();
      break;
    case 'Home':
      e.preventDefault();
      goTo(0);
      break;
    case 'End':
      e.preventDefault();
      goTo(slides.length - 1);
      break;
    case 'f':
    case 'F':
      e.preventDefault();
      toggleFocus();
      break;
  }
});

// Button events
document.getElementById('prev-btn').addEventListener('click', prev);
document.getElementById('next-btn').addEventListener('click', next);
document.getElementById('focus-btn').addEventListener('click', toggleFocus);

// Touch swipe
let touchStartX = 0;
document.addEventListener('touchstart', (e) => {
  touchStartX = e.touches[0].clientX;
});
document.addEventListener('touchend', (e) => {
  const diff = touchStartX - e.changedTouches[0].clientX;
  if (Math.abs(diff) > 50) {
    diff > 0 ? next() : prev();
  }
});

// ─── Initialize ──────────────────────────────────────────────────

renderSlides();
renderRail();

// Restore saved position
const saved = Number(localStorage.getItem("deck-slide")) || 0;
goTo(Math.min(saved, slides.length - 1));

// ─── Ambient gradient background ─────────────────────────────────

(function initAmbient() {
  const canvas = document.getElementById('ambient-bg');
  if (!canvas || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const ctx = canvas.getContext('2d');
  let currentColor = { r: 127, g: 180, b: 202 }; // blue default
  let targetColor = { ...currentColor };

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

  // Expose setTone for goTo
  window.setAmbientTone = function(tone) {
    targetColor = toneRGB[tone] || toneRGB.blue;
  };

  function lerp(a, b, t) { return a + (b - a) * t; }

  function draw() {
    currentColor.r = lerp(currentColor.r, targetColor.r, 0.03);
    currentColor.g = lerp(currentColor.g, targetColor.g, 0.03);
    currentColor.b = lerp(currentColor.b, targetColor.b, 0.03);

    const { r, g, b } = currentColor;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Bottom-right gradient
    const g1 = ctx.createRadialGradient(
      canvas.width * 0.8, canvas.height * 0.7, 0,
      canvas.width * 0.8, canvas.height * 0.7, canvas.width * 0.5
    );
    g1.addColorStop(0, `rgba(${r|0},${g|0},${b|0},0.15)`);
    g1.addColorStop(1, 'transparent');
    ctx.fillStyle = g1;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Top-left gradient
    const g2 = ctx.createRadialGradient(
      canvas.width * 0.15, canvas.height * 0.2, 0,
      canvas.width * 0.15, canvas.height * 0.2, canvas.width * 0.4
    );
    g2.addColorStop(0, `rgba(${r|0},${g|0},${b|0},0.08)`);
    g2.addColorStop(1, 'transparent');
    ctx.fillStyle = g2;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    requestAnimationFrame(draw);
  }
  draw();
})();
