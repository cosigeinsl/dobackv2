# Sistema de diseño — Módulo Training (DobackSoft V3)

**Última revisión:** 2026-03-04

Documento de referencia para el submódulo Training: instructor, admin, kiosk, visor. Usar en todas las páginas bajo `/training/*`.

---

## 1. Dominio e intención

**Dominio:** Formación de conductores, sesiones prácticas, rutas, exámenes, RFID, kiosks, subida manual.

**Color world:** Azul institucional (#0d47a1), blanco de aula, grises suaves (papel/documento), verde éxito, rojo error. Sensación profesional, densa, orientada a tareas.

**Signature:** Barra superior compacta con iconos de navegación, encabezados de tabla azul sólido, sin bordes redondeados. Densidad alta, touch-friendly (44px mínimos).

**Intención:** Calm, focused, professional. No decorativo. Jerarquía clara, superficies apenas distinguibles (interface-design: subtle layering).

---

## 2. Tokens (designTokens.ts)

| Categoría | Token | Valor | Uso |
|-----------|-------|-------|-----|
| **Superficie** | pageBg | #faf9f8 | Fondo de página |
| | tableRowBg | #ffffff | Filas de tabla |
| | headerBg | linear-gradient(135deg, #fff 0%, #f0f4f8 100%) | Header (opcional) |
| **Borde** | tableBorder | rgba(13,71,161,0.15) | Separación sutil |
| **Primario** | primary.main | #0d47a1 | Acciones, títulos, acentos |
| **Semántico** | success | #16a34a | Aptas, completadas |
| | error | #dc2626 | Errores, suspensas |
| | warning | #d97706 | Advertencias |
| **Tipografía** | fontFamily | Plus Jakarta Sans | Todo el módulo |
| **Espaciado** | base | 4px | Múltiplos: 4, 8, 12, 16, 24, 32 |
| **Profundidad** | Estrategia | borders-only | Bordes ligeros, sombras muy suaves |
| **Motion** | duration | 150ms | Micro-interacciones |
| | ease | ease-out | Transiciones |

---

## 3. Patrones obligatorios

### Header bar
- Altura: 40px
- Borde inferior: 1px solid rgba(13,71,161,0.2)
- Botones/iconos: min 44px (touch-friendly)

### Tablas
- Encabezado: fondo #0d47a1, texto blanco, uppercase, 0.75rem, padding 4px 8px
- Celdas: py 0.5, px 1
- Hover fila: rgba(13,71,161,0.04)

### PageHeader
- hideBack cuando el header superior ya tiene Volver
- Título: 0.85rem, fontWeight 600, color primary

### Estados
- Loading: CircularProgress color #0d47a1
- Empty: mensaje centrado, color primary
- Error: Alert con action Reintentar

---

## 4. Evitar

- Bordes redondeados (borderRadius: 0 en todo el módulo)
- Sombras dramáticas
- Múltiples acentos de color
- Espaciado ad-hoc (usar tokens)

---

## 5. Accesibilidad

- Contraste texto/fondo: mínimo 4.5:1 (primary #0d47a1 sobre blanco cumple)
- Focus visible: `training-layout.css` define outline 2px en `:focus-visible` para Button, IconButton, TextField
- Labels asociados a formularios
- Alt en imágenes si las hay
