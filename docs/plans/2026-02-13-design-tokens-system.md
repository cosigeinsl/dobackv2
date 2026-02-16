# Sistema de tokens de diseño - DobackSoft (StabilSafe V3)

**Fecha:** 2026-02-13  
**Estado:** Implementado (Fase 1)

## Resumen

Sistema de tokens de diseño unificados para garantizar consistencia visual en toda la aplicación: MUI, PDF, Tailwind y componentes.

## Ubicación

- **Tokens TypeScript:** `frontend/src/theme/designTokens.ts`
- **Tema MUI:** `frontend/src/theme.ts` (usa tokens)
- **Variables CSS:** `frontend/src/index.css` (`:root`)
- **Tema PDF:** `frontend/src/services/pdfExport/theme.ts` (usa colores alineados)

## Tokens disponibles

### Severidad (eventos)

| Token | Uso | Color |
|-------|-----|-------|
| `severityColors.grave` | Eventos críticos | #dc2626 |
| `severityColors.moderada` | Eventos moderados | #f59e0b |
| `severityColors.leve` | Eventos leves | #22c55e |

### Paleta semántica

- `palette.primary`, `palette.secondary`
- `palette.error`, `palette.warning`, `palette.success`, `palette.info`

### Espaciado (px)

- `spacing.xs` (4), `spacing.sm` (8), `spacing.md` (16), `spacing.lg` (24), `spacing.xl` (32)

### Sombras

- `shadows.card`, `shadows.cardHover`, `shadows.elevated`

### Radios

- `borderRadius.sm` (4), `borderRadius.md` (8), `borderRadius.lg` (12)

## Uso en componentes

```typescript
import { severityColors, shadows, borderRadius } from '../theme/designTokens';

// En estilos
backgroundColor: severityColors.grave.main
boxShadow: shadows.card
borderRadius: borderRadius.md
```

## Variables CSS (Tailwind / clases)

```css
var(--severity-grave)
var(--spacing-md)
var(--shadow-card)
var(--radius-md)
```

## Reglas

- No hardcodear colores de severidad; usar `severityColors`.
- Mantener `designTokens.ts` como fuente única; `theme.ts` e `index.css` lo referencian.
