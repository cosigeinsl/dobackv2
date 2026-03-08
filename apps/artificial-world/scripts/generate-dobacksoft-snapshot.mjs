import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const appRoot = resolve(__dirname, '..');
const repoRoot = resolve(appRoot, '..', '..');
const outputPath = resolve(appRoot, 'src', 'generated', 'dobacksoftSnapshot.ts');
const rootPackageJsonPath = resolve(repoRoot, 'package.json');
const promptPath = 'docs/00-INICIO/PROMPT_AGENTE_CURSOR.md';
const visionPath = 'docs/VISION_FORMACION_VEHICULOS_EMERGENCIA.md';
const roadmapPath = 'docs/ROADMAP-FUNCIONALIDADES-FUTURAS.md';
const backendPackagePath = 'backend/package.json';
const frontendPackagePath = 'frontend/package.json';
const appPackagePath = 'apps/artificial-world/package.json';
const referenceProfilePath = 'apps/artificial-world/reference-profile.auditable-product-spine-v1.json';
const referenceRepoPath = 'apps/artificial-world/reference-repo.okradze-vite-react.json';
const databaseConfigPath = 'backend/src/config/database.ts';
const mapRoutesPath = 'backend/src/routes/mapRoutes.ts';
const dbAuditScriptPath = 'scripts/ejecutar-auditoria-bbdd.ps1';
const fireSimulatorPath = 'frontend/src/pages/training/TrainingFireRescueSimulatorPage.tsx';
const rolloverPath = 'frontend/src/pages/training/RolloverSimulationPage.tsx';

const sourceDefinitions = [
  {
    path: 'docs/VISION_FORMACION_VEHICULOS_EMERGENCIA.md',
    role: 'vision',
    note: 'Base funcional mas coherente localizada en el repo.',
  },
  {
    path: 'docs/CALIDAD/CORRECCIONES-AUDITORIA-2026-03-08.md',
    role: 'audit',
    note: 'Evidencia de correcciones recientes y disciplina de verificacion.',
  },
  {
    path: 'frontend/src/pages/training/TrainingFireRescueSimulatorPage.tsx',
    role: 'ui',
    note: 'Experiencia tactica ya implementada con lenguaje visual propio.',
  },
  {
    path: 'frontend/src/pages/training/RolloverSimulationPage.tsx',
    role: 'ui',
    note: 'Visualizacion telemetrica y narrativa reutilizable para la capa publica.',
  },
  {
    path: 'docs/ROADMAP-FUNCIONALIDADES-FUTURAS.md',
    role: 'roadmap',
    note: 'Confirma que lo 3D es diferenciador, pero no primer valor de producto.',
  },
  {
    path: mapRoutesPath,
    role: 'technical',
    note: 'Ruta backend protegida que refleja seguridad, generacion de mapas y manejo de errores.',
  },
  {
    path: databaseConfigPath,
    role: 'technical',
    note: 'Capa de conexion y health check que muestra la base operativa del backend.',
  },
  {
    path: dbAuditScriptPath,
    role: 'ops',
    note: 'Automatizacion real de auditoria BBDD conectada con disciplina operativa del repo.',
  },
];

const domainDefinitions = [
  {
    id: 'backend',
    title: 'Backend',
    path: 'backend/src',
    kind: 'code',
    note: 'Servicios, rutas, middleware y logica de negocio.',
  },
  {
    id: 'frontend',
    title: 'Frontend',
    path: 'frontend/src',
    kind: 'code',
    note: 'Paginas, componentes y experiencia principal del producto.',
  },
  {
    id: 'docs',
    title: 'Docs',
    path: 'docs',
    kind: 'docs',
    note: 'Vision, SSOT, auditorias y guias operativas.',
  },
  {
    id: 'scripts',
    title: 'Scripts',
    path: 'scripts',
    kind: 'action',
    note: 'Automatizacion, analisis, testing y utilidades de soporte.',
  },
  {
    id: 'training',
    title: 'Training',
    path: 'frontend/src/pages/training',
    kind: 'decision',
    note: 'Experiencias visuales y simuladores reutilizables para la entrada publica.',
  },
];

const subprojectDefinitions = [
  {
    id: 'root',
    title: 'Root workspace',
    path: 'package.json',
    purpose: 'Guardrails, tooling transversal y scripts de orquestacion.',
  },
  {
    id: 'backend',
    title: 'Backend app',
    path: backendPackagePath,
    purpose: 'API, procesamiento, auth, Prisma y servicios de dominio.',
  },
  {
    id: 'frontend',
    title: 'Frontend app',
    path: frontendPackagePath,
    purpose: 'Experiencia principal de usuario, dashboards y modulos visuales.',
  },
  {
    id: 'artificial-world',
    title: 'Artificial World app',
    path: appPackagePath,
    purpose: 'Spin-off inicial para World Reveal y capa de traduccion.',
  },
];

function summarizeFile(relativePath) {
  const content = readRepoFile(relativePath);
  const lines = content.split(/\r?\n/);
  const firstHeading = lines.find((line) => line.trim().startsWith('#')) ?? lines.find((line) => line.trim().length > 0) ?? '';
  const extension = extname(relativePath).toLowerCase();
  const excerpt = lines
    .map((line) => line.trim())
    .filter(Boolean)
    .slice(0, 3)
    .join(' ')
    .slice(0, 220);
  const forensicExcerpt = lines
    .map((line) => line.trim())
    .filter(Boolean)
    .slice(0, 8)
    .join('\n')
    .slice(0, 900);

  const contentType = extension === '.md'
    ? 'markdown'
    : extension === '.ts' || extension === '.tsx' || extension === '.js' || extension === '.jsx'
      ? 'code'
      : 'other';

  const fragmentSeeds = relativePath.includes('VISION_FORMACION_VEHICULOS_EMERGENCIA')
    ? ['Principios de Diseño', 'P0 - CRÍTICAS', 'No funcionalidades decorativas']
    : relativePath.includes('CORRECCIONES-AUDITORIA')
      ? ['Verificación realizada', 'Refactor TrainingFireRescueSimulatorPage', 'Build y compilación']
      : relativePath.includes('ROADMAP-FUNCIONALIDADES-FUTURAS')
        ? ['P2.1: Simulador 3D de Conducción', 'Marketing potente', 'Impacto:** 🟢 Bajo']
        : relativePath.includes('mapRoutes.ts')
          ? ['router.get(\'/static-image\'', 'authenticate, requireOrg', 'logger.error(\'Mapa estatico: buffer invalido o vacio\'']
          : relativePath.includes('database.ts')
            ? ['connectionString: config.database.url', 'Database connection verified', 'Database health check failed']
            : relativePath.includes('ejecutar-auditoria-bbdd.ps1')
              ? ['audit:bbdd-completa', 'audit:schema-consistency', 'AUDITORIA-BBDD-PRE-PRODUCCION-2026-02-10.md']
        : relativePath.includes('TrainingFireRescueSimulatorPage')
          ? ['Minijuego profesional de intervención y estabilidad', 'Teatro de operaciones', 'Métricas dinámicas']
          : relativePath.includes('RolloverSimulationPage')
            ? ['Simulación dinámica de vuelco', 'Telemetría Doback', 'Evolución temporal']
            : [];

  const forensicFragments = fragmentSeeds
    .map((seed) => buildFragment(lines, seed))
    .filter(Boolean);

  return {
    path: relativePath,
    lines: lines.length,
    firstHeading,
    excerpt,
    forensicExcerpt,
    forensicFragments,
    contentType,
  };
}

function buildFragment(lines, seed) {
  const index = lines.findIndex((line) => line.includes(seed));
  if (index === -1) {
    return null;
  }

  const snippet = lines
    .slice(Math.max(0, index - 1), Math.min(lines.length, index + 5))
    .map((line) => line.trim())
    .filter(Boolean)
    .join('\n')
    .slice(0, 500);

  return {
    label: seed,
    snippet,
  };
}

function readRepoFile(relativePath) {
  return readFileSync(resolve(repoRoot, relativePath), 'utf8');
}

function collectDirectoryStats(relativePath) {
  const absolutePath = resolve(repoRoot, relativePath);
  const stack = [absolutePath];
  let fileCount = 0;
  const extensionCounts = new Map();

  while (stack.length > 0) {
    const current = stack.pop();
    if (!current) continue;

    for (const entry of readdirSync(current, { withFileTypes: true })) {
      const nextPath = join(current, entry.name);

      if (entry.isDirectory()) {
        if (entry.name === 'node_modules' || entry.name === 'dist' || entry.name === '.git') {
          continue;
        }
        stack.push(nextPath);
        continue;
      }

      if (!entry.isFile()) {
        continue;
      }

      fileCount += 1;
      const ext = extname(entry.name) || 'no-ext';
      extensionCounts.set(ext, (extensionCounts.get(ext) ?? 0) + 1);
    }
  }

  const topExtensions = [...extensionCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([ext, count]) => `${ext}:${count}`);

  return {
    fileCount,
    topExtensions,
  };
}

function readRootPackageSummary() {
  const parsed = JSON.parse(readFileSync(rootPackageJsonPath, 'utf8'));
  return {
    name: parsed.name ?? 'unknown',
    hasWorkspaces: Boolean(parsed.workspaces),
    scriptCount: Object.keys(parsed.scripts ?? {}).length,
    dependencyCount: Object.keys(parsed.dependencies ?? {}).length,
    devDependencyCount: Object.keys(parsed.devDependencies ?? {}).length,
  };
}

function readPackageSummary(relativePath, purpose) {
  const parsed = JSON.parse(readRepoFile(relativePath));
  const scripts = Object.keys(parsed.scripts ?? {});

  return {
    path: relativePath,
    purpose,
    name: parsed.name ?? 'unknown',
    private: Boolean(parsed.private),
    type: parsed.type ?? 'commonjs',
    license: parsed.license ?? 'unspecified',
    scriptCount: scripts.length,
    dependencyCount: Object.keys(parsed.dependencies ?? {}).length,
    devDependencyCount: Object.keys(parsed.devDependencies ?? {}).length,
    sampleScripts: scripts.slice(0, 5),
  };
}

function fileExists(relativePath) {
  try {
    readRepoFile(relativePath);
    return true;
  } catch {
    return false;
  }
}

function buildDerivedSignals({ domains, packageSummary }) {
  const docsDomain = domains.find((domain) => domain.id === 'docs');
  const scriptsDomain = domains.find((domain) => domain.id === 'scripts');
  const trainingDomain = domains.find((domain) => domain.id === 'training');

  const signals = [];

  if (docsDomain && docsDomain.fileCount > 1000) {
    signals.push({
      title: 'Complejidad documental alta',
      kind: 'risk',
      detail: `El repositorio contiene ${docsDomain.fileCount} archivos en docs. La capa de traduccion no es opcional si se quiere comprension rapida.`,
      evidence: `${docsDomain.path} · ${docsDomain.topExtensions.join(', ')}`,
    });
  }

  if (scriptsDomain && packageSummary.scriptCount > 15) {
    signals.push({
      title: 'Sistema operativo con mucha automatizacion periferica',
      kind: 'opportunity',
      detail: `Hay ${scriptsDomain.fileCount} scripts inspeccionados y ${packageSummary.scriptCount} scripts raiz. World Reveal puede convertir esa periferia en una vista entendible.`,
      evidence: `${scriptsDomain.path} · raiz package.json`,
    });
  }

  if (trainingDomain && trainingDomain.fileCount > 10) {
    signals.push({
      title: 'Existe ya una semilla visual reutilizable',
      kind: 'strength',
      detail: `Training aporta ${trainingDomain.fileCount} archivos y varias piezas de simulacion listas para inspirar la puerta publica.`,
      evidence: trainingDomain.path,
    });
  }

  return signals;
}

function buildDerivedContradictions({ packageSummary, subprojects }) {
  const promptText = readRepoFile(promptPath);
  const visionText = readRepoFile(visionPath);
  const roadmapText = readRepoFile(roadmapPath);
  const fireSimulatorExists = fileExists(fireSimulatorPath);
  const rolloverExists = fileExists(rolloverPath);

  const contradictions = [];

  if (
    promptText.includes('proyecto hermano "Artificial World"') &&
    promptText.includes('módulo DobackSoft demo')
  ) {
    contradictions.push({
      title: 'Artificial World nacio como proyecto hermano demo',
      severity: 'high',
      detail:
        'La referencia historica lo coloca como proyecto hermano con demo Fire Simulator, no como producto ya definido. Necesita SSOT propio y forma publica clara.',
      evidence: promptPath,
    });
  }

  if (
    visionText.includes('No funcionalidades decorativas') &&
    visionText.includes('Datos reales')
  ) {
    contradictions.push({
      title: 'La vision exige utilidad real desde la primera capa',
      severity: 'medium',
      detail:
        'La base funcional del repo ya deja claro que lo decorativo no basta. La puerta publica debe desembocar en mapa, historia y accion real.',
      evidence: visionPath,
    });
  }

  if (
    roadmapText.includes('P2.1: Simulador 3D de Conducción') &&
    roadmapText.includes('Marketing potente') &&
    roadmapText.includes('Impacto:** 🟢 Bajo')
  ) {
    contradictions.push({
      title: 'Lo 3D es diferenciador, pero no primer valor del roadmap',
      severity: 'medium',
      detail:
        'El propio roadmap marca el simulador 3D como potente para marketing, pero tardio y costoso para el valor inicial. Eso obliga a separar puerta visual y nucleo del MVP.',
      evidence: roadmapPath,
    });
  }

  if (!packageSummary.hasWorkspaces && subprojects.length >= 3) {
    contradictions.push({
      title: 'Multiples apps sin workspaces declarados',
      severity: 'medium',
      detail:
        'El repo ya funciona como sistema multi-app, pero la raiz no declara workspaces. La complejidad estructural crece mas rapido que su contrato de organizacion.',
      evidence: 'package.json raiz + package.json de backend/frontend/apps/artificial-world',
    });
  }

  if (fireSimulatorExists && rolloverExists && roadmapText.includes('P2.1: Simulador 3D de Conducción')) {
    contradictions.push({
      title: 'La realidad visual del training ya adelanta parte del futuro',
      severity: 'low',
      detail:
        'Aunque el roadmap empuja el simulador 3D a una fase tardia, el repo ya contiene piezas visuales y telemetricas que reducen la distancia entre vision y producto.',
      evidence: `${fireSimulatorPath} + ${rolloverPath}`,
    });
  }

  return contradictions;
}

function buildSubprojectSignals(subprojects) {
  const backendProject = subprojects.find((project) => project.id === 'backend');
  const frontendProject = subprojects.find((project) => project.id === 'frontend');
  const artificialWorldProject = subprojects.find((project) => project.id === 'artificial-world');

  const signals = [];

  if (backendProject && backendProject.scriptCount > 40) {
    signals.push({
      title: 'Backend con superficie operativa muy amplia',
      kind: 'risk',
      detail: `El backend expone ${backendProject.scriptCount} scripts y ${backendProject.dependencyCount} dependencias. Hace falta una traduccion de capas para no expertos.`,
      evidence: backendProject.path,
    });
  }

  if (frontendProject && frontendProject.dependencyCount > 70) {
    signals.push({
      title: 'Frontend con stack de interfaz muy rico',
      kind: 'opportunity',
      detail: `El frontend ya tiene ${frontendProject.dependencyCount} dependencias y una base visual fuerte para convertir estructura tecnica en experiencia comprensible.`,
      evidence: frontendProject.path,
    });
  }

  if (artificialWorldProject && artificialWorldProject.dependencyCount < 5) {
    signals.push({
      title: 'Artificial World sigue ligero y enfocado',
      kind: 'strength',
      detail: 'El nuevo workspace mantiene una base minima, lo que ayuda a iterar rapido sin cargar complejidad innecesaria en la fase inicial.',
      evidence: artificialWorldProject.path,
    });
  }

  return signals;
}

function buildSurfaceComparisons({ subprojects, packageSummary }) {
  const rootProject = subprojects.find((project) => project.id === 'root');
  const backendProject = subprojects.find((project) => project.id === 'backend');
  const frontendProject = subprojects.find((project) => project.id === 'frontend');
  const artificialWorldProject = subprojects.find((project) => project.id === 'artificial-world');

  const comparisons = [];

  if (backendProject && frontendProject) {
    comparisons.push({
      id: 'backend-frontend',
      left: backendProject.title,
      right: frontendProject.title,
      kind: 'bridge',
      title: 'Operacion backend frente a riqueza de interfaz',
      detail:
        `El backend concentra ${backendProject.scriptCount} scripts y ${backendProject.dependencyCount} dependencias; el frontend concentra ${frontendProject.dependencyCount} dependencias y la mayor parte de la experiencia visible.`,
      recommendation:
        'La siguiente comparacion seria debe unir rutas, servicios y procesos del backend con pantallas y decisiones del frontend.',
      evidence: `${backendProject.path} + ${frontendProject.path}`,
    });
  }

  if (frontendProject && artificialWorldProject) {
    comparisons.push({
      id: 'frontend-artificial-world',
      left: frontendProject.title,
      right: artificialWorldProject.title,
      kind: 'alignment',
      title: 'Compresion de complejidad en la capa traductora',
      detail:
        `El frontend principal opera con ${frontendProject.dependencyCount} dependencias, mientras Artificial World se mantiene en ${artificialWorldProject.dependencyCount}. Eso confirma que la capa nueva esta actuando como traductor ligero, no como clon del producto.`,
      recommendation:
        'Mantener Artificial World ligero y usarlo para explicar el sistema, no para duplicar la aplicacion principal.',
      evidence: `${frontendProject.path} + ${artificialWorldProject.path}`,
    });
  }

  if (rootProject && subprojects.length >= 4) {
    comparisons.push({
      id: 'root-multiapp',
      left: rootProject.title,
      right: 'Multi-app reality',
      kind: packageSummary.hasWorkspaces ? 'alignment' : 'gap',
      title: packageSummary.hasWorkspaces
        ? 'La raiz ya refleja la realidad multi-app'
        : 'La raiz no declara todavia la realidad multi-app',
      detail: packageSummary.hasWorkspaces
        ? `La raiz ya declara workspaces y acompasa una estructura con ${subprojects.length} superficies operativas.`
        : `La raiz coordina ${subprojects.length} superficies operativas, pero no declara workspaces. La realidad del sistema crece mas rapido que su contrato estructural.`,
      recommendation: packageSummary.hasWorkspaces
        ? 'Usar esta base para una futura comparacion inter-repo sin perder trazabilidad en la organizacion.'
        : 'Cerrar este hueco estructural antes de escalar a comparaciones entre repositorios externos.',
      evidence: 'package.json raiz + subproyectos detectados',
    });
  }

  return comparisons;
}

function buildReferenceComparisons({ packageSummary, subprojects, domains }) {
  const docsDomain = domains.find((domain) => domain.id === 'docs');
  const trainingDomain = domains.find((domain) => domain.id === 'training');
  const artificialWorldProject = subprojects.find((project) => project.id === 'artificial-world');
  const referenceProfile = JSON.parse(readRepoFile(referenceProfilePath));
  const criteria = referenceProfile.criteria;

  const comparisons = [];

  comparisons.push({
    id: 'reference-structure-contract',
    title: 'Contrato estructural del sistema',
    kind: packageSummary.hasWorkspaces ? 'alignment' : 'gap',
    actual: packageSummary.hasWorkspaces
      ? 'La raiz declara workspaces para una realidad multi-app.'
      : 'La raiz todavia no declara workspaces pese a operar varias superficies.',
    target: criteria.structureContract.target,
    recommendation: packageSummary.hasWorkspaces
      ? criteria.structureContract.alignmentRecommendation
      : criteria.structureContract.gapRecommendation,
    evidence: 'package.json raiz',
  });

  if (artificialWorldProject) {
    comparisons.push({
      id: 'reference-translator-lightness',
      title: 'Ligereza de la capa traductora',
      kind: artificialWorldProject.dependencyCount <= criteria.translatorLightness.maxDependencies ? 'alignment' : 'gap',
      actual: `Artificial World opera con ${artificialWorldProject.dependencyCount} dependencias y ${artificialWorldProject.scriptCount} scripts.`,
      target: criteria.translatorLightness.target,
      recommendation: artificialWorldProject.dependencyCount <= criteria.translatorLightness.maxDependencies
        ? criteria.translatorLightness.alignmentRecommendation
        : criteria.translatorLightness.gapRecommendation,
      evidence: artificialWorldProject.path,
    });
  }

  if (docsDomain) {
    comparisons.push({
      id: 'reference-source-mass',
      title: 'Masa documental suficiente para traduccion',
      kind: docsDomain.fileCount > criteria.sourceMass.minimumDocsFiles ? 'alignment' : 'bridge',
      actual: `DobackSoft expone ${docsDomain.fileCount} archivos en docs para alimentar lectura y contraste.`,
      target: criteria.sourceMass.target,
      recommendation: docsDomain.fileCount > criteria.sourceMass.minimumDocsFiles
        ? criteria.sourceMass.alignmentRecommendation
        : criteria.sourceMass.bridgeRecommendation,
      evidence: docsDomain.path,
    });
  }

  if (trainingDomain) {
    comparisons.push({
      id: 'reference-visual-door',
      title: 'Puerta visual reutilizable',
      kind: trainingDomain.fileCount > criteria.visualDoor.minimumTrainingFiles ? 'alignment' : 'bridge',
      actual: `La superficie training aporta ${trainingDomain.fileCount} archivos reutilizables como puerta visual.`,
      target: criteria.visualDoor.target,
      recommendation: trainingDomain.fileCount > criteria.visualDoor.minimumTrainingFiles
        ? criteria.visualDoor.alignmentRecommendation
        : criteria.visualDoor.bridgeRecommendation,
      evidence: trainingDomain.path,
    });
  }

  return {
    referenceProfile: {
      id: referenceProfile.id,
      title: referenceProfile.title,
      thesis: referenceProfile.thesis,
    },
    comparisons,
  };
}

function buildReferenceRepoComparisonEntries({ referenceRepo, subprojects, domains }) {
  const frontendProject = subprojects.find((project) => project.id === 'frontend');
  const docsDomain = domains.find((domain) => domain.id === 'docs');
  const trainingDomain = domains.find((domain) => domain.id === 'training');

  const comparisons = [];

  if (frontendProject) {
    comparisons.push({
      referenceRepoId: referenceRepo.id,
      id: 'repo-frontend-richness',
      title: 'Frontend principal frente a starter moderno',
      kind: frontendProject.dependencyCount > referenceRepo.packageSummary.dependencyCount ? 'bridge' : 'alignment',
      actual: `DobackSoft frontend usa ${frontendProject.dependencyCount} dependencias frente a ${referenceRepo.packageSummary.dependencyCount} en ${referenceRepo.title}.`,
      target: 'El repo de referencia representa una base frontend ligera, moderna y fuertemente estandarizada.',
      recommendation: frontendProject.dependencyCount > referenceRepo.packageSummary.dependencyCount
        ? 'Usar Artificial World para traducir por que DobackSoft necesita mas capas que un starter, sin perder legibilidad.'
        : 'Mantener una complejidad visual contenida y comparable con referencias ligeras.',
      evidence: `${frontendProject.path} + ${referenceRepo.provenance.packageJson}`,
    });
  }

  comparisons.push({
    referenceRepoId: referenceRepo.id,
    id: 'repo-quality-tooling',
    title: 'Herramientas de calidad frente a referencia publica',
    kind: 'alignment',
    actual: `La referencia publica declara lint, tests, coverage, git hooks, commitlint y GitHub Actions como stack base.`,
    target: 'La comparacion real debe usar referencias que explican su disciplina operativa de forma publica y trazable.',
    recommendation: 'DobackSoft ya debe compararse tambien por guardrails, no solo por volumen de codigo o interfaces.',
    evidence: `${referenceRepo.provenance.readme} + ${referenceRepo.provenance.packageJson}`,
  });

  if (docsDomain) {
    comparisons.push({
      referenceRepoId: referenceRepo.id,
      id: 'repo-doc-mass-vs-starter',
      title: 'Sistema documentado frente a starter documentado',
      kind: docsDomain.fileCount > referenceRepo.signals.featureCount ? 'bridge' : 'alignment',
      actual: `DobackSoft expone ${docsDomain.fileCount} archivos documentales, mientras la referencia organiza ${referenceRepo.signals.featureCount} rasgos publicos clave.`,
      target: 'Una referencia ligera sirve para mostrar contraste entre sistema operativo complejo y starter entendible.',
      recommendation: docsDomain.fileCount > referenceRepo.signals.featureCount
        ? 'Usar el contraste para explicar por que DobackSoft necesita traduccion y no solo documentacion dispersa.'
        : 'Mantener el relato documental comprimido y comparable.',
      evidence: `${docsDomain.path} + ${referenceRepo.provenance.readme}`,
    });
  }

  if (trainingDomain) {
    comparisons.push({
      referenceRepoId: referenceRepo.id,
      id: 'repo-visual-door-vs-starter',
      title: 'Puerta visual propia frente a starter sin capa narrativa',
      kind: trainingDomain.fileCount > 10 ? 'alignment' : 'bridge',
      actual: `DobackSoft ya tiene ${trainingDomain.fileCount} archivos en training, mientras la referencia publica prioriza estructura y tooling sobre entrada narrativa.`,
      target: 'Artificial World debe poder comparar no solo stacks, sino tambien la distancia entre un starter y un sistema con puerta visual propia.',
      recommendation: trainingDomain.fileCount > 10
        ? 'Explotar esta ventaja narrativa sin perder la disciplina de un starter bien curado.'
        : 'Construir una puerta visual propia antes de exagerar la diferenciacion narrativa.',
      evidence: `${trainingDomain.path} + ${referenceRepo.provenance.readme}`,
    });
  }

  return comparisons;
}

function readReferenceRepos() {
  return readdirSync(appRoot)
    .filter((fileName) => fileName.startsWith('reference-repo.') && fileName.endsWith('.json'))
    .map((fileName) => JSON.parse(readFileSync(resolve(appRoot, fileName), 'utf8')))
    .sort((a, b) => a.title.localeCompare(b.title));
}

const sources = sourceDefinitions.map((source) => ({
  ...source,
  ...summarizeFile(source.path),
}));

const domains = domainDefinitions.map((domain) => ({
  ...domain,
  ...collectDirectoryStats(domain.path),
}));

const packageSummary = readRootPackageSummary();
const subprojects = subprojectDefinitions.map((project) => ({
  id: project.id,
  title: project.title,
  ...readPackageSummary(project.path, project.purpose),
}));
const derivedSignals = [
  ...buildDerivedSignals({ domains, packageSummary }),
  ...buildSubprojectSignals(subprojects),
];
const derivedContradictions = buildDerivedContradictions({ packageSummary, subprojects });
const surfaceComparisons = buildSurfaceComparisons({ subprojects, packageSummary });
const { referenceProfile, comparisons: referenceComparisons } = buildReferenceComparisons({
  packageSummary,
  subprojects,
  domains,
});
const referenceRepos = readReferenceRepos();
const referenceRepoComparisons = referenceRepos.flatMap((referenceRepo) =>
  buildReferenceRepoComparisonEntries({
    referenceRepo,
    subprojects,
    domains,
  }),
);

const snapshot = {
  id: 'dobacksoft',
  name: 'DobackSoft',
  status: 'Real system / first emblematic case',
  thesis:
    'Sistema complejo, documentado y operativo que sirve como primera prueba real para Artificial World.',
  generatedAt: new Date().toISOString(),
  repoRoot,
  sourceCount: sources.length,
  packageSummary,
  subprojects,
  sources,
  domains,
  derivedSignals,
  derivedContradictions,
  surfaceComparisons,
  referenceProfile,
  referenceComparisons,
  referenceRepos,
  referenceRepoComparisons,
};

mkdirSync(dirname(outputPath), { recursive: true });

writeFileSync(
  outputPath,
  `export const dobacksoftSnapshot = ${JSON.stringify(snapshot, null, 2)} as const;\n`,
  'utf8',
);

console.log(`Snapshot generated: ${outputPath}`);
