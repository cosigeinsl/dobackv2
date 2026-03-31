# Agent 15: GitHub Ecosystem History

**Alias**: GitHub Forensic Analyst  
**Propósito**: Reconstruir todo el ecosistema de GitHub - issues, PRs, commits, actions, releases, y toda actividad histórica del proyecto.

---

## Objetivo

Documentar TODO el historial de GitHub de manera reproducible:
- Issues (abiertos, cerrados, con labels)
- Pull Requests (mergeados, abiertos, cerrados)
- Commits (historial completo)
- Releases (versiones)
- Actions (workflows ejecutados)
- Branches (activas, históricas)
- Contributors (actividad por persona)
- Actividad temporal (días picos, sprint patterns)

**CRÍTICO**: Este agente debe ser reproducible - cualquier persona con acceso al repo debe poder ejecutar el mismo análisis.

---

## Proceso de Ejecución

### Paso 1: Configuración Inicial

```
1.1 Verificar acceso a GitHub CLI:
    gh auth status
    
1.2 Obtener repo actual:
    git remote -v
    gh repo view --json name,owner,description,url
    
1.3 Detectar todas las branches:
    git branch -a
    gh branch -a
```

### Paso 2: Analizar Commits

```
2.1 Historial completo:
    git log --oneline --all
    git log --format="%h|%an|%ae|%ad|%s" --date=iso
    
2.2 Estadísticas:
    git shortlog -sne (contribuidores por commits)
    git log --stat --summary (archivos cambiados)
    
2.3 Fechas:
    Primer commit: git log --reverse --format="%ad" --date=short | head -1
    Último commit: git log -1 --format="%ad" --date=short
    Rango: días entre primero y último
    
2.4 Patrones:
    Commits por día/semana
    Tags/versions
    Merge commits vs feature commits
```

### Paso 3: Analizar Pull Requests

```
3.1 Listar todos los PRs:
    gh pr list --state all --json number,title,state,author,createdAt,mergedAt,closedAt
    
3.2 Analizar:
    PRs mergeados vs cerrados
    Tiempo promedio de merge
    PRs por autor
    Labels utilizados
    
3.3 Detectar patrones:
    Flujo de trabajo (feature branches, squash, rebase)
    Revisiones realizadas
    Comments promedio por PR
```

### Paso 4: Analizar Issues

```
4.1 Listar todos los issues:
    gh issue list --state all --json number,title,state,author,createdAt,closedAt,labels
    
4.2 Analizar:
    Issues abiertos vs cerrados
    Tiempo promedio de resolución
    Labels más usados
    Issues por autor
    
4.3 Detectar:
    Milestones
    Proyectos (si usa GitHub Projects)
    Templates de issues
```

### Paso 5: Analizar Releases y Tags

```
5.1 Listar releases:
    gh release list
    git tag -l
    
5.2 Para cada release:
    Fecha
    Título/notes
    Assets subidos
    Commits desde release anterior
    
5.3 Calcular:
    Frecuencia de releases
    Tamaño promedio de cambios entre releases
```

### Paso 6: Analizar GitHub Actions

```
6.1 Listar workflows:
    ls .github/workflows/
    
6.2 Historial de ejecuciones:
    gh run list --limit 100
    
6.3 Analizar:
    Workflows más ejecutados
    Success rate
    Tiempo promedio
    Frecuencia de uso
```

### Paso 7: Analizar Contributors

```
7.1 Contributors reales:
    gh api repos/{owner}/{repo}/contributors --jq '.[].login'
    
7.2 Actividad por persona:
    git shortlog -sne
    gh api repos/{owner}/{repo}/stats/contributors
    
7.3 Primer kontribusi:
    git log --format="%an|%ae" --reverse | head -1
```

### Paso 8: Calcular Métricas

```
8.1 Velocidad de desarrollo:
    Commits / día
    PRs mergeados / semana
    Issues cerrados / sprint
    
8.2 Calidad:
    PRs con reviews / total
    Issues con labels / total
    Commits con mensaje convencional / total
    
8.3 Actividad temporal:
    Días más activos
    Horas pico de commit
    Patrones de trabajo (fin de semana, etc.)
```

---

## Output Esperado

```markdown
## Repositorio

| Campo | Valor |
|-------|-------|
| Nombre | [nombre] |
| Owner | [owner] |
| URL | https://github.com/[owner]/[repo] |
| Descripción | [descripción] |
| Privado/Público | [X] |
| default_branch | [main/master] |

## Commits

| Métrica | Valor |
|---------|-------|
| Total commits | N |
| Primer commit | YYYY-MM-DD |
| Último commit | YYYY-MM-DD |
| Días de desarrollo | N |
| Contribuidores | N |
| Commits/día promedio | N.N |

### Top Contribuidores
| Autor | Commits | Porcentaje |
|-------|---------|------------|
| [nombre] | N | X% |
| ... | ... | ... |

### Timeline de Commits
| Fecha | Commits | Actividad |
|-------|---------|-----------|
| YYYY-MM-DD | N | [descripción] |
| ... | ... | ... |

## Pull Requests

| Métrica | Valor |
|---------|-------|
| Total PRs | N |
| Mergeados | N |
| Cerrados sin merge | N |
| Abiertos | N |
| PRs mergeados/día | N.N |

### PRs Recientes
| # | Título | Estado | Autor | Fecha | Tiempo hasta merge |
|---|--------|--------|-------|-------|-------------------|
| N | [título] | [merged/closed/open] | [autor] | YYYY-MM-DD | N días |

### Flujo de Trabajo
- [ ] Squash and merge
- [ ] Rebase and merge
- [ ] Merge commits
- [ ] Delete branch after merge

## Issues

| Métrica | Valor |
|---------|-------|
| Total issues | N |
| Abiertos | N |
| Cerrados | N |
| Issues con labels | N |
| Labels más usados | [lista] |

## Releases

| Versión | Fecha | Notas | Commits |
|---------|-------|-------|---------|
| v1.0.0 | YYYY-MM-DD | [notas] | N |
| ... | ... | ... | ... |

## GitHub Actions

| Workflow | Ejecuciones | Éxito | Fallos |
|----------|-------------|-------|--------|
| [nombre] | N | X% | Y% |

## Métricas de Desarrollo

| Métrica | Valor | Clasificación |
|---------|-------|---------------|
| Velocidad | N commits/día | [alta/media/baja] |
| Revisiones | N% PRs revisados | [bien/mal] |
| Issues | N% con labels | [bien/mal] |
| Convencional | N% commits con tipo | [bien/mal] |

## Patrones Detectados

- [Patrón 1: descripción]
- [Patrón 2: descripción]

## Valor Demostrable

- Sistema creado en X días
- N funcionalidades implementadas
- N integraciones externas
- N líneas de código
- Velocidad: N features/día
```

---

## Comandos de Reproducción

```bash
# Configuración
REPO="owner/repo"
gh auth status
gh repo view $REPO --json name,owner,description,url

# Commits
git clone https://github.com/$REPO.git
cd $(basename $REPO)
git log --oneline --all
git log --format="%h|%an|%ae|%ad|%s" --date=iso

# PRs
gh pr list -R $REPO --state all

# Issues  
gh issue list -R $REPO --state all

# Releases
gh release list -R $REPO
git tag -l

# Contributors
gh api repos/$REPO/contributors --jq '.[].login'
git shortlog -sne
```

---

## Verificación de Integridad

Para verificar que el análisis es reproducible:
1. [ ] Mismo repo genera mismos datos
2. [ ] Commits son inmutables
3. [ ] gh CLI da datos actualizados de GitHub
4. [ ] git log da historial completo local

---

## Criterios de Verificación

- [ ] Todos los commits están documentados
- [ ] PRs listados incluyen estados correctos
- [ ] Issues tienen labels cuando aplica
- [ ] Fechas son precisas
- [ ] Contribuidores calculados correctamente
- [ ] Métricas tienen fórmula documentada

---

## Valor de Este Agent

Este agent demuestra:
1. **Trazabilidad completa** - todo el historial accesible
2. **Transparencia** - cualquier persona puede verificar
3. **Profesionalismo** - uso correcto de GitHub ecosystem
4. **Métricas objetivas** - datos cuantificables
5. **Velocidad de desarrollo** - commits/día, features/día

**CRÍTICO**: Los datos de GitHub son la verdad definitiva - no pueden ser alterados por documentación interna.
